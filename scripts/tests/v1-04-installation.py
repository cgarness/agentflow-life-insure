"""Item 04. Disposable, network-isolated comparisons. No hosted connection parameter."""
from collections import Counter
import argparse
import concurrent.futures
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import time

ROOT = Path("supabase/migrations")
OPS = Path("supabase/ops")
SEED = Path("supabase/seed_reference/bootstrap_reference_data.sql")
FIXTURE = Path("scripts/tests/v1-04-fixtures.sql")
PG = "supabase/postgres:17.6.1.063"
AUTH = "supabase/gotrue:v2.177.0"
# Exclude one-time provider and pilot data *before* opening any SQL file for execution.
EXCLUDED = {
    "20261008024220": "historic signed number events",
    "20261008033044": "historic SMS recovery",
    "20261008035004": "agency-specific SMS activation",
    "20261019005810": "reserved pilot organizations",
    "20261019013824": "agency-specific profile activation",
}
REPAIR = OPS / "reporting-accuracy/pending/20261004062328_reviewed_missing_policy_sales.sql"
AUDIT_HASH = "13522faf8ede8f2facb0525c2943cb956e448d7df2ff015836a9b4b19c037b7b"
INPUT_HASH = "6f91d79516d1347a0f195d204e036ce49fec69c76e6ce46759e028d56d19bea0"
# The other ancillary files are historical evidence, never part of the install.
ARCHIVAL = [OPS / "reporting-accuracy/pending/20261004062851_reviewed_legacy_policy_links.sql",
            ROOT / "pending/20261025120100_google_sheets_push_maintenance_schedule.sql",
            ROOT / "pending/20261121040203_enable_phone_number_setup.sql"]
# Reproduce the existing protection on a fresh, isolated stack. No new policies or live repair.
PROTECT = """
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_debug_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.app_config, public.webhook_debug_log FROM PUBLIC, anon, authenticated;
"""
EXPECTED_JOBS = {
    "inbound-notify-sweep": "*/2 * * * *",
    "inbound-route-attempt-sweep": "*/2 * * * *",
    "platform-admin-notify-every-minute": "* * * * *",
    "uv-profile-sync-every-minute": "* * * * *",
}
EXTRA = ["20261109062059_reports_initiated_attempts_and_required_premium.sql",
         "policy_commission_fidelity_alias.sql", "carrier_resource_links.sql"]
REPORT_WINDOW = {"20261105120020", "20261105120032", "20261105120043"}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def docker(*args, env=None, data=None, timeout=120, check=True):
    result = subprocess.run(["docker", *args], capture_output=True, text=True, input=data,
                            env=env, timeout=timeout, check=False)
    if check:
        require(not result.returncode, "Docker " + args[0] + " failed")
    return result


def audit_schema():
    # Immutable source, stop before the first business-data repair statement.
    sql = b"".join(REPAIR.read_bytes().splitlines(keepends=True)[6:12])
    require(hashlib.sha256(sql).hexdigest() == AUDIT_HASH, "Audit schema fragment changed")
    return sql.decode()


def inventory():
    files = sorted(ROOT.glob("*.sql"))
    inputs = files + [ROOT / "pending" / name for name in EXTRA] + ARCHIVAL + [
        REPAIR, OPS / "reports_v3_disable.sql", OPS / "reports_cleanup_enable.sql",
        SEED, Path("scripts/fingerprint.sql"), Path("scripts/fingerprint_rollup.sql"),
        Path("supabase/tests/invitation_management_access.sql")]
    entries = []
    for path in inputs:
        require(path.is_file() and not path.is_symlink(), "Bad input: " + str(path))
        data = path.read_bytes()
        blob = hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
        entries.append(f"{path} {blob}\n")
    require(hashlib.sha256("".join(sorted(entries)).encode()).hexdigest() == INPUT_HASH,
            "Input drift: review the inventory for this snapshot")
    audit_schema()
    return files


def ordered_steps(files):
    for path in files:
        v = path.name.split("_", 1)[0]
        if v in EXCLUDED:
            yield "exclude", path
            continue
        if v == "20261224051000":
            yield "reference", SEED
            yield "checkpoint", None
        if v in REPORT_WINDOW:
            yield "operator", OPS / "reports_v3_disable.sql"
        if v == "20261019015242":
            yield "inert-predecessor", path
        elif v == "20261105120016":
            yield "concurrent-index", path
        else:
            yield "migration", path
        if v == "20260806000000":
            yield "protect-and-create-empty-audit", None
        if v == "20261105120044":
            yield "operator", OPS / "reports_v3_disable.sql"
            yield "ancillary", ROOT / "pending" / EXTRA[0]
            yield "operator", OPS / "reports_cleanup_enable.sql"
            for name in EXTRA[1:]:
                yield "ancillary", ROOT / "pending" / name
    yield "verify", None


def plan():
    steps = list(ordered_steps(inventory()))
    applied = [path for action, path in steps if action in ("migration","inert-predecessor","concurrent-index")]
    excluded = {p.name[:14] for a,p in steps if a == "exclude"}
    require(excluded == set(EXCLUDED) and len(applied) == len(set(applied)) == 158
            and not any(p.name[:14] in excluded for p in applied), "Invalid portable manifest")
    require([a for a,_ in steps].count("checkpoint") == 1 and
            [a for a,_ in steps].count("ancillary") == 3, "Incomplete rebuild plan")
    return steps


def describe(steps):
    print("Offline inventory: 163 top-level inputs, 158 installed, 5 excluded, 3 ancillary schema inputs.")
    for n,(action,path) in enumerate(steps,1):
        note = str(path or "")
        if action == "exclude":
            note += " -- " + EXCLUDED[path.name[:14]]
        if action == "protect-and-create-empty-audit":
            note = "PROTECT + verified schema fragment only, lines 7-12 of " + str(REPAIR)
        if action == "checkpoint":
            note = "Verify protections and paused jobs. Synthetic fixture only for the upgrade path."
        if action == "verify":
            note = "Verify access, data, triggers and disabled jobs before any service activation."
        print(f"{n:03} {action:32} {note}")


class Stack:
    def __init__(self, label):
        self.label = label
        self.net = "af04-" + label + "-" + secrets.token_hex(6)
        self.db = self.net + "-db"
        self.auth = self.net + "-auth"
        self.created = []
        self.excluded = set()
        self.applied = 0
        self.env = dict(os.environ)
        pw = secrets.token_hex(32)
        self.env.update(PGPASSWORD=pw, POSTGRES_PASSWORD=pw, GOTRUE_JWT_SECRET=secrets.token_hex(32),
                        GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:" + pw + "@" + self.db + "/postgres")

    def log(self, *msg):
        print(" ".join(map(str, (self.label, *msg))), flush=True)

    def start(self, name, *args):
        cid = docker("run", "-d", "--network", self.net, "--name", name, "--pull=never",
                     "--label", "agentflow-test=04", *args, env=self.env).stdout.strip()
        self.created.append(cid)
        cfg = json.loads(docker("inspect", "-f", "{{json .NetworkSettings.Networks}}", cid).stdout)
        require(list(cfg) == [self.net], "Unexpected network")

    def query(self, stmt, name="check", *, admin=False, atomic=False, flags=(), wait=False):
        args = ["exec", "-i", "-e", "PGPASSWORD", "-e", "PGOPTIONS=-c agentflow.synthetic_channels=on",
                self.db, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose",
                "-U", "supabase_admin" if admin else "postgres", "-d", "postgres"]
        if wait:
            # The image starts a bootstrap socket server before it accepts TCP.
            args.extend(["-h", "127.0.0.1"])
        if atomic:
            args.append("-1")
        r = docker(*args, *flags, "-f", "-", data=stmt, env=self.env, check=False)
        if wait:
            return r.returncode == 0 and r.stdout.strip() == "1"
        if r.returncode:
            # Keep data, statements, connection details and error contexts out of public logs.
            line = re.search(r"psql:<stdin>:(\d+): ERROR:\s+([0-9A-Z]{5}):\s+([^\n]+)", r.stderr)
            detail = "psql status " + str(r.returncode)
            if line:
                reason = re.sub(r"[^a-zA-Z0-9_., ()-]", "", line[3])
                reason = re.sub(r"[A-Za-z0-9_-]{32,}", "[redacted]", reason)
                detail = "line " + line[1] + " state " + line[2] + " " + reason[:120]
            raise RuntimeError(self.label + " " + name + " " + detail)
        return r.stdout.strip()

    def prepare(self):
        self.start(self.db, "-e", "POSTGRES_PASSWORD", PG, "postgres", "-D", "/etc/postgresql",
                   "-c", "cron.launch_active_jobs=off")
        for _ in range(90):
            if self.query("SELECT 1 WHERE current_setting('cron.launch_active_jobs')='off' "
                          "AND inet_server_addr()='127.0.0.1'::inet;", admin=True, wait=True):
                break
            time.sleep(1)
        else:
            raise RuntimeError("Postgres startup")
        self.query(r"""
\getenv pw PGPASSWORD
ALTER ROLE postgres PASSWORD :'pw';
ALTER ROLE supabase_auth_admin PASSWORD :'pw';
ALTER ROLE authenticator PASSWORD :'pw';
""", "test roles", admin=True)
        for _ in range(30):
            if self.query("SELECT 1 WHERE current_setting('cron.launch_active_jobs')='off' "
                          "AND current_setting('is_superuser')='off';", wait=True):
                break
            time.sleep(1)
        else:
            raise RuntimeError("Installer and disabled scheduler did not become ready")
        require(self.query("select current_setting('cron.launch_active_jobs'), current_user, "
                           "current_setting('is_superuser'),current_setting('server_version_num');")
                == "off|postgres|off|170006", "Unexpected installer, image or cron state")
        self.start(self.auth, "-e", "GOTRUE_DB_DATABASE_URL", "-e", "GOTRUE_JWT_SECRET",
                   "-e", "GOTRUE_DB_DRIVER=postgres", "-e", "GOTRUE_SITE_URL=http://127.0.0.1:8089",
                   "-e", "API_EXTERNAL_URL=http://127.0.0.1:54340/auth/v1",
                   "-e", "GOTRUE_API_HOST=0.0.0.0", "-e", "PORT=9999",
                   "-e", "GOTRUE_JWT_ADMIN_ROLES=service_role", "-e", "GOTRUE_JWT_AUD=authenticated",
                   "-e", "GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated", AUTH)
        for _ in range(60):
            if self.query("SELECT 1 WHERE to_regclass('auth.sessions') IS NOT NULL;", admin=True, wait=True):
                if docker("exec", self.auth, "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:9999/health",
                          check=False).returncode == 0:
                    break
            time.sleep(1)
        else:
            raise RuntimeError("Local Auth readiness")
        docker("stop", "-t", "3", self.auth)
        # Same schema-only Storage fixture as e2e/automations-local/upgrade.sh.
        self.query("""
CREATE TABLE IF NOT EXISTS storage.buckets(id text PRIMARY KEY, name text NOT NULL, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE IF NOT EXISTS storage.objects(id uuid PRIMARY KEY, name text NOT NULL,
    bucket_id text NOT NULL, owner uuid);
ALTER TABLE storage.objects OWNER TO postgres;
ALTER TABLE storage.buckets OWNER TO postgres;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
""", "empty storage fixture", admin=True)
        self.log("READY empty application database; non-superuser installer; scheduler off; internal network")

    def apply(self, path):
        sql = path.read_text()
        self.query(sql, path.name, atomic=not bool(re.search(r"^BEGIN;\s*$", sql, re.M | re.I)))

    def clock(self):
        return datetime.fromisoformat(self.query("SELECT clock_timestamp();"))

    def verify_capture(self, path):
        # Verify the exact dynamic body against the immutable template. The only
        # parameter is %L, the original database clock, sampled inside migrate().
        meta = json.loads(self.query("""
        SELECT json_build_object('body',p.prosrc,'definition',pg_get_functiondef(p.oid),
          'stamp', public.contact_history_capture_info()->>'captureStartedAt',
          'literal',quote_literal((public.contact_history_capture_info()->>'captureStartedAt')::timestamptz),
          'owner',p.proowner::regrole::text,'definer',p.prosecdef)
        FROM pg_proc p WHERE p.oid='public.contact_history_capture_info()'::regprocedure;
        """, "capture time readback"))
        template = path.read_text().split("$body$")[1]
        require(template.count("%L") == 1 and template.replace("%L",meta["literal"]) == meta["body"]
                and meta["definition"].count(meta["literal"]) == 1
                and meta["owner"] == "postgres" and meta["definer"] is False
                and self.before <= datetime.fromisoformat(meta["stamp"]) <= self.after,
                "Unverified capture timestamp or changed function body")
        raw = meta["definition"].encode()
        canonical = meta["definition"].replace(meta["literal"], "<installation>").encode()
        self.log("PASS capture timestamp inside migration window, exact body, owner and invoker")
        return hashlib.md5(raw).hexdigest(), hashlib.md5(canonical).hexdigest()

    def verify_protection(self):
        result = self.query("""
          WITH target AS (
            SELECT c.oid, c.relrowsecurity, c.relforcerowsecurity, n.nspname, c.relname
            FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
            WHERE (n.nspname='public' AND c.relname IN ('app_config','webhook_debug_log'))
               OR (n.nspname='private' AND c.relname='reporting_sale_repair_events')
          )
          SELECT count(*) = 3 AND bool_and(
            relrowsecurity AND NOT relforcerowsecurity
            AND NOT EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=t.oid)
            AND NOT EXISTS (
              SELECT FROM unnest(ARRAY['anon','authenticated']) AS r(role_name)
              WHERE has_table_privilege(r.role_name::name,t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
                 OR has_any_column_privilege(r.role_name::name,t.oid,'SELECT,INSERT,UPDATE,REFERENCES'))
            AND CASE WHEN nspname='public' THEN
              has_table_privilege('service_role',t.oid,'SELECT')
              AND has_table_privilege('service_role',t.oid,'INSERT')
            ELSE NOT has_table_privilege('service_role',t.oid,'SELECT,INSERT,UPDATE,DELETE') END
          ) FROM target t;
          SELECT count(*)=0 FROM private.reporting_sale_repair_events;
          SELECT count(*)=2 FROM pg_constraint WHERE conrelid='private.reporting_sale_repair_events'::regclass
            AND contype IN ('p','u');
        """, "three protected tables")
        require(result.splitlines() == ["t","t","t"], "Protection or audit schema mismatch")
        self.log("PASS protected configuration and debug tables, empty protected audit with two constraints")

    def check_services(self, pause=False):
        require(self.query("SHOW cron.launch_active_jobs;") == "off", "Unexpected scheduler")
        names = self.query("SELECT jobname,schedule FROM cron.job ORDER BY jobname;")
        require(names.splitlines() == sorted(f"{k}|{v}" for k,v in EXPECTED_JOBS.items()),
                "Unreviewed job inventory")
        if pause:
            self.query("SELECT cron.alter_job(jobid,active:=false) FROM cron.job WHERE active;",
                       "pause local jobs", atomic=True)
        require(self.query("""
          SELECT NOT EXISTS (SELECT FROM cron.job WHERE active)
             AND NOT EXISTS (SELECT FROM cron.job_run_details)
             AND EXISTS (SELECT FROM pg_trigger WHERE tgrelid='private.phone_number_purchase_operations'::regclass
                         AND tgname='enqueue_phone_number_setup' AND tgenabled='D')
             AND EXISTS (SELECT FROM private.twilio_provisioning_gate WHERE singleton AND NOT enabled)
             AND NOT EXISTS (SELECT FROM private.uv_profile_sources);
        """, "service gates") == "t", "Unexpected job or provider activation")
        self.log("PASS 4 named schedules inactive, no job execution, phone and provisioning gates off")

    def install(self, action, path):
        if action == "exclude":
            self.excluded.add(path.name[:14])
            self.log("SKIP",path.name[:14],EXCLUDED[path.name[:14]])
            return
        if action == "protect-and-create-empty-audit":
            self.query(PROTECT + audit_schema(), "protected schema", atomic=True)
            self.verify_protection()
            return
        if action in ("operator","ancillary","reference"):
            self.apply(path)
            return
        require(action in ("migration","inert-predecessor","concurrent-index")
                and path.name[:14] not in EXCLUDED, "Unknown or excluded operation")
        if action == "inert-predecessor":
            # Match the prior metadata checked by the next file. The old command
            # is replaced before commit. Never execute it or the activation file.
            activation = ROOT / "20261019013824_uv_agency_profile_activation.sql"
            command = activation.read_text().split("$job$")[1]
            require(hashlib.md5(command.encode()).hexdigest() == "00cc7e5adf58d661d709c2df08a07196",
                    "Schedule changed")
            require(self.query("SHOW cron.launch_active_jobs;") == "off", "Scheduler must be off")
            self.query("SELECT cron.schedule('uv-profile-sync-every-minute','* * * * *',$job$"
                       + command + "$job$);\n" + path.read_text() +
                       "\nSELECT cron.alter_job(jobid,active:=false) FROM cron.job "
                       "WHERE jobname='uv-profile-sync-every-minute';", path.name, atomic=True)
        elif action == "concurrent-index":
            self.query("SET lock_timeout='2s';\n" + path.read_text(), path.name)
            require(self.query("select indisready and indisvalid from pg_index where indexrelid="
                               "'public.report_v3_calls_org_campaign_lead'::regclass;") == "t", "Concurrent index")
        elif path.name.startswith("20261003192907_"):
            self.capture_path = path
            self.before = self.clock()
            self.apply(path)
            self.after = self.clock()
        else:
            self.apply(path)
        self.applied += 1

    def fixture(self, seed):
        data = self.query(FIXTURE.read_text(), "fixture seed=" + str(seed),
                          flags=("-v", "isolated=1", "-v", "seed=" + str(seed)))
        require(re.fullmatch("[0-9a-f]{64}", data), "Malformed fixture result")
        self.log("PASS two-agency fixture", "created" if seed else "preserved",
                 "including owner, message, sale, policy, STOP and role visibility")
        return data

    def snapshot(self):
        require(self.query("select private.report_v3_basis_flags()->>'contract_version',"
                           "exists(select from pg_trigger where tgname='wins_require_new_policy_sale_premium'),"
                           "current_setting('cron.launch_active_jobs'), (select count(*) from cron.job_run_details);")
                == "3.4.0|t|off|0", "Reports contract or schedule execution")
        area = self.query("select area_code,state from public.area_code_mapping order by 1,2;")
        pairs = re.findall(r"\('(\d{3})', '([A-Za-z ]+)'\)", SEED.read_text())
        require(len(pairs) == 324 and area.splitlines() == sorted(a+"|"+b for a,b in pairs),
                "Area-code lookup mismatch")
        jobs = self.query("select jobname,schedule,active,md5(command) from cron.job order by 1,2,3,4;")
        require(self.query("select count(*) from public.sms_dispatches;") == "0", "Unexpected SMS work")
        self.log("PASS 324 reference pairs; Reports 3.4; SMS work 0; inert schedule count", len(jobs.splitlines()))
        self.verify_protection()
        self.check_services()
        rows = self.query(Path("scripts/fingerprint.sql").read_text(), "catalog rows")
        rollup = self.query(Path("scripts/fingerprint_rollup.sql").read_text(), "catalog summary")
        require({"policy","rls","trigger","function","grants","colacl","index","constraint"}
                <= {l.split("|")[0] for l in rollup.splitlines()}, "Missing catalog categories")
        # Separately identify any differing structural rows. No definitions or stored data in logs.
        spec = Path("scripts/fingerprint.sql").read_text().split("select kind||")[0]
        keys = self.query(spec + "select json_build_array(kind,identity,detail) from fp order by kind,identity,detail;",
                          "catalog diagnostics")
        raw, canonical = self.verify_capture(self.capture_path)
        target = "function|public.contact_history_capture_info()|" + raw
        require(rows.count(target) == 1, "Missing or duplicated capture row")
        canonical_rows = rows.replace(target, "function|public.contact_history_capture_info()|" + canonical)
        canonical_sql = Path("scripts/fingerprint_rollup.sql").read_text().replace(
            "md5(pg_get_functiondef(p.oid))",
            "CASE WHEN p.oid='public.contact_history_capture_info()'::regprocedure "
            "THEN '" + canonical + "' ELSE md5(pg_get_functiondef(p.oid)) END")
        require(canonical_sql != Path("scripts/fingerprint_rollup.sql").read_text(), "Rollup template changed")
        canonical_rollup = self.query(canonical_sql, "timestamp comparison")
        flags = self.query("""
          SELECT n.nspname,c.relname,t.tgname,t.tgenabled
          FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE NOT t.tgisinternal AND (n.nspname IN ('public','private') OR
             (n.nspname='auth' AND c.relname='users')) ORDER BY 1,2,3,4;
        """, "trigger states")
        # Names of local extensions and publication members help identify image defaults.
        if self.label == "clean":
            for row in keys.splitlines():
                kind, identity, _ = json.loads(row)
                if kind in {"extension","publication"}:
                    self.log("MEMBER",kind,identity)
            for row in canonical_rollup.splitlines():
                if row.startswith("function|"):
                    self.log("CANONICAL",row)
            self.log("TRIGGER_FLAGS",hashlib.sha256(flags.encode()).hexdigest())
        # Compare synthetic grants by role/privilege as well as literal ACL order.
        # Keep the provider reference outside this job. Emit only hashes from the local image.
        signatures = self.query("""
WITH inventory AS (
 SELECT 'grants' as kind, n.nspname||'.'||c.relname AS id, c.relacl::text AS raw,
 coalesce(c.relacl, acldefault('r',c.relowner)) as permissions
 FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
 WHERE n.nspname IN ('public','private') AND c.relkind IN ('r','v','m')
 UNION ALL
 SELECT 'defacl',d.defaclrole::regrole::text||'|'||coalesce(d.defaclnamespace::regnamespace::text,'GLOBAL')
 ||'|'||d.defaclobjtype::text,d.defaclacl::text,d.defaclacl FROM pg_default_acl d
 ), fingerprints AS (
 SELECT kind,id,coalesce(raw,'-') AS source,
 coalesce((SELECT string_agg(grantor::regrole::text||'|'||grantee::regrole::text||'|'||
 privilege_type||'|'||is_grantable::text,',' ORDER BY grantor::regrole::text,grantee::regrole::text,privilege_type,is_grantable)
 FROM aclexplode(permissions)),'-') AS normalized
 FROM inventory
 UNION ALL
 SELECT 'schedule',jobname,schedule,active::text FROM cron.job
 )
 SELECT kind,
 left(encode(sha256(convert_to(kind||'|'||id,'UTF8')),'hex'),24) AS key_hash,
 left(encode(sha256(convert_to(source,'UTF8')),'hex'),24) AS source_hash,
 left(encode(sha256(convert_to(normalized,'UTF8')),'hex'),24) AS normalized_hash
 FROM fingerprints ORDER BY kind,id;
""", "privilege and schedule comparison")
        if self.label == "clean":
            for value in signatures.splitlines():
                require(re.fullmatch(r"(grants|defacl|schedule)(?:\|[0-9a-f]{24}){3}",value),
                        "Unexpected comparison output")
                self.log("METADATA",value)
        return rows, rollup, jobs, area, Counter(keys.splitlines()), canonical_rows, canonical_rollup, flags, signatures

    def exercise(self, steps):
        docker("network", "create", "--internal", self.net)
        try:
            require(docker("network", "inspect", "-f", "{{.Internal}}", self.net).stdout.strip() == "true",
                    "Expected internal network")
            self.prepare()
            for action, path in steps:
                if action == "checkpoint":
                    require(self.excluded == set(EXCLUDED) and self.applied == 146, "Earlier coverage")
                    self.verify_protection()
                    self.check_services(pause=True)
                    require(self.query("SELECT NOT EXISTS (SELECT FROM public.organizations) "
                                       "AND NOT EXISTS (SELECT FROM auth.users);") == "t",
                            "Unexpected agency or user before fixtures")
                    self.log("PASS empty starting point, no pilot organizations or user accounts")
                    if self.label == "upgrade":
                        old = self.fixture(1)
                elif action == "verify":
                    require(self.applied == 158, "Incomplete final sequence")
                    self.verify_protection()
                    self.check_services()
                else:
                    self.install(action, path)
            if self.label == "upgrade":
                require(old == self.fixture(0), "Full-row data changed in the 12-table upgrade sample")
                self.log("PASS unchanged full-row digest across 12 populated tables after 12 upgrades")
            else:
                old = self.fixture(1)
            self.apply(Path("supabase/tests/invitation_management_access.sql"))
            require(old == self.fixture(0), "Invitation rollback changed fixture data")
            self.log("PASS invitation management regression and rollback")
            return self.snapshot()
        finally:
            for cid in reversed(self.created):
                docker("rm", "-fv", cid, check=False)
            docker("network", "rm", self.net)
            self.log("Removed isolated containers and network")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument("--print-plan", action="store_true", help="verify and print the ordered inputs offline")
    modes.add_argument("--rehearse", action="store_true", help="isolated GitHub job only")
    options = parser.parse_args()
    steps = plan()
    if options.print_plan:
        describe(steps)
        return
    require(os.environ.get("GITHUB_REF") == "refs/heads/test/v1-04-install-58c39713"
            and os.environ.get("GITHUB_ACTIONS") == "true"
            and not any(os.getenv(k) for k in ("PGHOST","DATABASE_URL","DOCKER_HOST","DOCKER_CONTEXT")),
            "Dedicated GitHub test runner required")
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        tasks = [pool.submit(Stack(label).exercise, steps) for label in ("clean", "upgrade")]
        concurrent.futures.wait(tasks)
        errors = [str(t.exception()) for t in tasks if t.exception()]
        require(not errors, " / ".join(errors))
        clean, upgrade = [t.result() for t in tasks]
    differences = []
    for key, a, b in zip(("catalog rows", "catalog rollup", "schedules", "reference data"), clean, upgrade):
        if a != b:
            differences.append(key)
    for row in clean[1].splitlines():
        print("CATALOG", row)
    for label, a, b in (("clean", clean, upgrade), ("upgrade", upgrade, clean)):
        for row in sorted(set(a[1].splitlines()) - set(b[1].splitlines())):
            print("ROLLUP", label, row)
        changes = a[4] - b[4]
        print("STRUCTURE", label, sum(changes.values()), "different objects")
        for row in sorted(changes)[:40]:
            kind, identity, detail = json.loads(row)
            # Catalog identity, never ACL text or a function body.
            key = re.sub(r"[^A-Za-z0-9_ .(),|:-]", "?", identity or "")[:165]
            print("DIFF", label, kind, key, hashlib.sha256(str(detail).encode()).hexdigest()[:16])
        for row in sorted(set(a[2].splitlines()) - set(b[2].splitlines())):
            print("SCHEDULE DIFF", label, hashlib.sha256(row.encode()).hexdigest()[:16])
        for row in changes:
            kind, identity, _ = json.loads(row)
            require((kind,identity) == ("function","public.contact_history_capture_info()"),
                    "Unexpected structural difference")
        require(sum(changes.values()) <= 1, "Multiple structural differences")
    print("RAW comparisons with differences:", differences)
    require(clean[2:4] == upgrade[2:4], "Schedule or reference mismatch")
    require(clean[5:] == upgrade[5:], "Catalog, permissions or enabled-trigger drift after clock comparison")
    print("PASS exact object rows, rollups and trigger states after verifying installation time")
    print("PASS isolated procedure: 158 portable files + 3 ancillary inputs + protected schema; catalogs, schedules and reference data agree")
    print("PASS ordered rebuild: five exclusions, both databases removed, operator activation remains separate.")


if __name__ == "__main__":
    main()
