"""Offline item 05: disposable COPY archives and separately recovered Storage objects."""
import base64
import hashlib
import hmac
import json
import os
import re
import runpy
import secrets
import sys
import tempfile
import time
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
install = runpy.run_path(str(HERE / "v1-04-installation.py"))
require, docker = install["require"], install["docker"]
REF = "refs/heads/test/v1-05-recovery-1d7f1b10"
BASE = "1d7f1b10e31e747109bbbe4f1cad44fda368fb6b"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def local_key(role, secret):
    # Independent ephemeral credentials for each synthetic Storage instance.
    def encode(raw):
        return base64.urlsafe_b64encode(raw).rstrip(b"=")
    header = encode(b'{"alg":"HS256","typ":"JWT"}')
    claims = {"iss": "supabase-demo", "role": role, "exp": int(time.time())+3600}
    body = header + b"." + encode(json.dumps(claims).encode())
    mac = hmac.digest(secret.encode(), body, "sha256")
    return (body + b"." + encode(mac)).decode()


class Lab(install["Stack"]):
    def __init__(self, label):
        super().__init__(label)
        self.net = "af05-" + label + "-" + secrets.token_hex(6)
        self.db, self.auth = self.net + "-db", self.net + "-auth"
        self.storage, self.rest = self.net + "-storage", self.net + "-rest"
        pw = self.env["PGPASSWORD"]
        key = self.env["GOTRUE_JWT_SECRET"]
        self.env.update(
            GOTRUE_DB_DATABASE_URL=f"postgres://supabase_auth_admin:{pw}@{self.db}/postgres",
            DATABASE_URL=f"postgres://supabase_storage_admin:{pw}@{self.db}/postgres",
            PGRST_DB_URI=f"postgres://authenticator:{pw}@{self.db}/postgres",
            PGRST_JWT_SECRET=key, AUTH_JWT_SECRET=key, AF05_SECRET=key,
            ANON_KEY=local_key("anon", key), SERVICE_KEY=local_key("service_role", key),
            AF05_STORAGE=f"http://{self.storage}:5000")
        self.temporary_grant = False

    def start(self, name, *args):
        require(name.startswith(self.net + "-"), "Unexpected container name")
        cid = docker("run", "-d", "--pull=never", "--network", self.net, "--name", name,
                     "--label", "agentflow-test=05", *args, env=self.env).stdout.strip()
        self.created.append(cid)
        info = json.loads(docker("inspect", cid).stdout)[0]
        require(list(info["NetworkSettings"]["Networks"]) == [self.net] and
                not info["HostConfig"]["PortBindings"] and not info["HostConfig"]["Binds"],
                "Unexpected network or host mount")

    def prepare(self):
        # Use the reviewed image/role sequence, booting native Storage instead
        # of the schema-only stub used for the separate installation test.
        self.start(self.db, "-e", "POSTGRES_PASSWORD", install["PG"], "postgres",
                   "-D", "/etc/postgresql", "-c", "cron.launch_active_jobs=off")
        for _ in range(90):
            if self.query("SELECT 1 WHERE current_setting('cron.launch_active_jobs')='off' "
                          "AND inet_server_addr()='127.0.0.1'::inet;", admin=True, wait=True):
                break
            time.sleep(1)
        else:
            raise RuntimeError("Postgres startup")
        require(self.query("SELECT to_regclass('public.organizations') IS NULL "
                           "AND to_regclass('storage.objects') IS NULL AND inet_client_addr() IS NULL "
                           "AND current_setting('server_version_num')='170006';", admin=True) == "t",
                "Expected a fresh isolated Postgres 17.6 database")
        self.log("LOCAL Postgres via unix socket, 127.0.0.1 readiness, internal network only")
        self.query(r"""
\getenv pw PGPASSWORD
ALTER ROLE postgres PASSWORD :'pw';
ALTER ROLE supabase_auth_admin PASSWORD :'pw';
ALTER ROLE supabase_storage_admin PASSWORD :'pw';
ALTER ROLE authenticator PASSWORD :'pw';
""", "temporary local roles", admin=True)
        require(self.query("SHOW is_superuser;") == "off", "Unexpected installer")
        self.start(self.auth, "-e", "GOTRUE_DB_DATABASE_URL", "-e", "GOTRUE_JWT_SECRET",
                   "-e", "GOTRUE_DB_DRIVER=postgres", "-e", "GOTRUE_SITE_URL=http://127.0.0.1:8089",
                   "-e", "API_EXTERNAL_URL=http://127.0.0.1:54340/auth/v1",
                   "-e", "GOTRUE_API_HOST=0.0.0.0", "-e", "PORT=9999",
                   "-e", "GOTRUE_JWT_ADMIN_ROLES=service_role", "-e", "GOTRUE_JWT_AUD=authenticated",
                   "-e", "GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated", install["AUTH"])
        for _ in range(60):
            if self.query("SELECT 1 WHERE to_regclass('auth.sessions') IS NOT NULL;", admin=True, wait=True):
                if not docker("exec", self.auth, "wget", "-q", "-O", "/dev/null",
                              "http://127.0.0.1:9999/health", check=False).returncode:
                    break
            time.sleep(1)
        else:
            raise RuntimeError("Auth startup")
        docker("stop", "-t", "3", self.auth)
        self.start(self.rest, "-e", "PGRST_DB_URI", "-e", "PGRST_JWT_SECRET",
                   "-e", "PGRST_DB_ANON_ROLE=anon", "-e", "PGRST_DB_SCHEMAS=public",
                   "postgrest/postgrest:v13.0.4")
        self.start(self.storage, "-e", "ANON_KEY", "-e", "SERVICE_KEY", "-e", "AUTH_JWT_SECRET",
                   "-e", "DATABASE_URL", "-e", f"POSTGREST_URL=http://{self.rest}:3000",
                   "-e", "STORAGE_BACKEND=file", "-e", "FILE_STORAGE_BACKEND_PATH=/var/lib/storage",
                   "-e", "GLOBAL_S3_BUCKET=af05", "-e", "REGION=local", "-e", "TENANT_ID=af05",
                   "-e", "FILE_SIZE_LIMIT=52428800", "-e", "ENABLE_IMAGE_TRANSFORMATION=false",
                   "-e", "PORT=5000", "supabase/storage-api:v1.44.11")
        for _ in range(90):
            if self.query("SELECT 1 WHERE EXISTS (SELECT FROM information_schema.columns "
                          "WHERE table_schema='storage' AND table_name='objects' "
                          "AND column_name='version');", admin=True, wait=True):
                if not docker("exec", self.storage, "node", "-e",
                              "fetch('http://127.0.0.1:5000/status').then(r=>process.exit(r.ok?0:1))",
                              check=False).returncode:
                    break
            time.sleep(1)
        else:
            raise RuntimeError("Storage startup")
        if self.query("SELECT pg_has_role('postgres','supabase_storage_admin','USAGE');", admin=True) != "t":
            require(self.query("SELECT pg_has_role('postgres','supabase_storage_admin','MEMBER');",
                               admin=True) == "f", "Unexpected local role membership")
            self.query("GRANT supabase_storage_admin TO postgres WITH INHERIT TRUE;", admin=True)
            self.temporary_grant = True

    def build(self, steps):
        self.prepare()
        for action, path in steps:
            if action == "checkpoint":
                require(self.excluded == set(install["EXCLUDED"]) and self.applied == 146, "Earlier coverage")
                self.check_services(pause=True)
            elif action == "verify":
                require(self.applied == 158, "Incomplete application setup")
                self.verify_protection()
                self.check_services()
                self.verify_capture(self.capture_path)
            else:
                self.install(action, path)
        if self.temporary_grant:
            self.query("REVOKE supabase_storage_admin FROM postgres;", admin=True)
        require(self.query("SELECT NOT EXISTS(SELECT FROM auth.users) AND NOT EXISTS "
                           "(SELECT FROM public.organizations) AND NOT EXISTS (SELECT FROM storage.objects) "
                           "AND (SELECT count(*) FROM storage.buckets)=7; NOTIFY pgrst, 'reload schema';",
                           admin=True) == "t", "Expected empty target with seven buckets")
        self.log("PASS 158 portable inputs, five exclusions, native Storage, no existing agencies")

    def stage(self, name, events=None):
        args = ("-v", "stage=" + name, "-v", "isolated=1")
        if events is not None:
            args += ("-v", "events=" + json.dumps(events, separators=(",", ":")))
        return self.query((HERE/"v1-05-fixtures.sql").read_text(), "case " + name, flags=args)

    def media(self, phase, directory):
        mode = "rw" if phase == "seed" else "ro"
        result = docker("run", "--rm", "--pull=never", "--network", self.net, "--user", f"{os.getuid()}:{os.getgid()}",
                        "-v", f"{HERE}/v1-05-storage.mjs:/run-test.mjs:ro", "-v", f"{directory}:/data:{mode}",
                        "-e", "AF05_STORAGE", "-e", "AF05_SECRET", "-e", "AF05_ISOLATED=1",
                        "-e", "AF05_DIR=/data", "af05-media:local", "node", "/run-test.mjs", phase,
                        env=self.env, check=False, timeout=240)
        for line in (result.stdout + result.stderr).splitlines():
            if re.fullmatch(r"(?:Storage check failed|AF05|PASS|FAIL|CHECK|ERROR|Error:)[ a-zA-Z0-9_,.:()=%+/-]{1,155}", line):
                self.log(re.sub(r"[A-Za-z0-9_-]{30,}", "[redacted]", line))
        require(result.returncode == 0, "Storage phase failed: " + phase)
        self.log("PASS Storage", phase)

    def quiet(self):
        self.check_services()
        require(self.query("""
          SELECT NOT EXISTS(SELECT FROM public.sms_dispatches)
             AND NOT EXISTS(SELECT FROM public.sms_confirmation_jobs)
             AND NOT EXISTS(SELECT FROM private.phone_number_purchase_operations)
             AND NOT EXISTS(SELECT FROM private.twilio_provisioning_operations)
             AND NOT EXISTS(SELECT FROM net.http_request_queue)
             AND NOT EXISTS(SELECT FROM net._http_response);
        """, "offline receipts", admin=True) == "t", "Queued or attempted provider work")
        self.log("PASS no scheduled executions, queued HTTP, SMS dispatches, purchases or provisioning")


@contextmanager
def stack(label, steps):
    lab = Lab(label)
    docker("network", "create", "--internal", lab.net)
    try:
        require(docker("network", "inspect", "-f", "{{.Internal}}", lab.net).stdout.strip() == "true",
                "Network is not internal")
        lab.build(steps)
        yield lab
    finally:
        for cid in reversed(lab.created):
            docker("rm", "-fv", cid, check=False)
        docker("network", "rm", lab.net)
        require(all(docker("inspect", cid, check=False).returncode for cid in lab.created), "Cleanup failed")
        lab.log("PASS removed disposable containers, volumes and internal network")


# A scoped data-only archive. Storage metadata is rebuilt by the object's
# upload, and the recovery lab creates fresh sessions. No reusable login
# sessions, service configuration, vault, jobs or credential tables.
TABLES = (
    "auth.users", "public.organizations", "public.profiles",
    "private.communications_agreement_acceptances", "public.leads", "public.messages",
    "public.clients", "public.wins", "private.policy_identities", "private.policy_sale_receipts",
    "public.sms_suppression_events", "public.sms_suppressions", "public.dnc_list",
    "public.contact_notes", "public.calls", "public.voicemails",
    "public.agency_groups", "public.agency_group_members", "public.agency_group_resources",
)
ARCHIVE = "rows.json"
EVENTS = "events.json"
OBJECTS = "af05-manifest.json"


def store(path, payload):
    path.write_text(json.dumps(payload, sort_keys=True, separators=(",", ":")))
    return digest(path.read_bytes())


def checked(path, expected):
    raw = path.read_bytes()
    require(digest(raw) == expected, "Changed recovery artifact")
    return json.loads(raw)


def export(lab, folder):
    # One consistent transaction, using PostgreSQL COPY for all record parsing.
    # Base64 retains every byte including embedded tabs, quotes and newlines.
    require(lab.query("SELECT count(*)=2 AND bool_and(email like 'af04-%@example.invalid' "
                      "AND coalesce(encrypted_password,'')='') FROM auth.users;", admin=True) == "t",
            "Only non-login test users are permitted")
    args = ["exec", "-i", "-e", "PGPASSWORD", lab.db, "psql", "-XqAt", "-v",
            "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "postgres"]
    sep = "AF05_" + secrets.token_hex(24)
    stmt = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL TIME ZONE 'UTC';\n"
    for t in TABLES:
        stmt += f"COPY (SELECT * FROM {t}) TO STDOUT;\n\\echo {sep}\n"
    data = docker(*args, data=stmt + "COMMIT;\n", env=lab.env)
    outputs = data.stdout.split(sep + "\n")
    require(len(outputs) == len(TABLES)+1 and outputs[-1] == "", "Incomplete COPY stream")
    rows = {t:base64.b64encode(raw.encode()).decode() for t,raw in zip(TABLES, outputs)}
    require(all(rows[t] for t in TABLES if t != "public.dnc_list"), "Expected sample rows in each table")
    return store(folder/ARCHIVE, rows)


def compare(lab, folder, checksum, restore=False):
    rows = checked(folder/ARCHIVE, checksum)
    require(set(rows) == set(TABLES), "Table manifest mismatch")
    if restore:
        require(lab.label == "target" and lab.query(
            "SELECT " + " AND ".join(f"NOT EXISTS(SELECT FROM {t})" for t in TABLES)
            + " AND NOT EXISTS(SELECT FROM auth.sessions) AND inet_client_addr() IS NULL "
              "AND current_setting('cron.launch_active_jobs')='off';", admin=True) == "t",
            "Refusing a populated or unverified target")
    sql = ["BEGIN;", "SET LOCAL TIME ZONE 'UTC';"]
    # Read the exact same archive into typed staging tables on both sides.
    # The source is frozen. The target is a new and isolated test cluster.
    for i, t in enumerate(TABLES):
        raw = base64.b64decode(rows[t], validate=True).decode()
        require((not raw or raw.endswith("\n")) and "\\." not in raw.splitlines(), "Unsafe COPY framing")
        sql += [f"CREATE TEMP TABLE af{i} ON COMMIT DROP AS SELECT * FROM {t} WITH NO DATA;",
                f"COPY af{i} FROM STDIN;\n{raw}\\."]
    if restore:
        # Normal bulk-recovery semantics in this one transaction avoid duplicate
        # business actions, including signup, cross-linked calls and sale writers.
        sql.append("SET LOCAL session_replication_role = replica;")
        for i, t in enumerate(TABLES):
            sql.append(f"""
DO $import$ DECLARE cols text; BEGIN
  SELECT string_agg(quote_ident(attname),',' ORDER BY attnum) INTO cols
  FROM pg_attribute WHERE attrelid='{t}'::regclass AND attnum>0 AND NOT attisdropped AND attgenerated='';
  EXECUTE format('INSERT INTO {t} (%s) OVERRIDING SYSTEM VALUE SELECT %s FROM af{i}',cols,cols);
END $import$;""")
        sql.append("SET LOCAL session_replication_role = origin;")
    for i, t in enumerate(TABLES):
        sql.append(f"""
DO $diff$ BEGIN
 IF EXISTS ((SELECT to_jsonb(a) FROM af{i} a EXCEPT ALL SELECT to_jsonb(b) FROM {t} b)
    UNION ALL (SELECT to_jsonb(b) FROM {t} b EXCEPT ALL SELECT to_jsonb(a) FROM af{i} a))
 THEN RAISE EXCEPTION 'Row mismatch on {t}'; END IF;
END $diff$;
SELECT count(*) FROM af{i};""")
    sql += ["COMMIT;"]
    counts = lab.query("\n".join(sql), "read and compare COPY archive", admin=True).splitlines()
    require(len(counts) == len(TABLES) and all(c.isdigit() for c in counts), "Missing row evidence")
    lab.log("PASS checksum, typed COPY and bidirectional full-row comparison:",
            len(TABLES), "tables,", sum(map(int,counts)), "rows, zero differences")


def renew(lab):
    require(lab.label == "target", "Session target")
    lab.query("""
BEGIN;
INSERT INTO private.workflow_engine_config DEFAULT VALUES ON CONFLICT (id) DO NOTHING;
UPDATE private.automation_session_cutover SET visibility_cutover_at=installed_at WHERE visibility_cutover_at IS NULL;
INSERT INTO auth.sessions(id,user_id,created_at)
SELECT ('04000000-12ab-4abc-8def-'||lpad((120+n)::text,12,'0'))::uuid,
       ('04000000-12ab-4abc-8def-'||lpad((10+n)::text,12,'0'))::uuid, clock_timestamp()
FROM generate_series(1,2) n;
COMMIT;""", "local sessions only")
    require(lab.query("SELECT count(*)=2 AND bool_and(right(id::text,3) IN ('121','122')) FROM auth.sessions;")
            == "t", "Unexpected session")
    lab.log("PASS new session IDs, independent signing key, no source sessions")


def stable_state(lab, second_agency=False):
    # Only shared membership may change for agency two. Include the organization
    # and user themselves even though those rows have no organization_id.
    where = ""
    if second_agency:
        where = """ WHERE to_jsonb(a)->>'organization_id'='04000000-12ab-4abc-8def-000000000002'
            OR to_jsonb(a)->>'id' IN ('04000000-12ab-4abc-8def-000000000002',
                                      '04000000-12ab-4abc-8def-000000000012')"""
    return lab.query("\n".join(
        f"SELECT encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(a) ORDER BY to_jsonb(a))::text,'[]'),"
        f"'UTF8')),'hex') FROM {t} a{where};" for t in TABLES
        if not second_agency or t != "public.agency_group_members"), "state comparison", admin=True)


def later_receipts():
    # These synthetic receipt feeds are independent of the database snapshot.
    # No provider SDK, dispatcher or worker runs. The outputs are decisions only.
    return {"sms":[["manual-1","accepted"],["manual-2","uncertain"],["manual-1","accepted"]],
            "automation":[["step-1","accepted"]], "provisioning":[["number-1","accepted"]],
            "sheets":[["import-1","accepted"],["import-1","accepted"]]}


def decide(feeds, stopped):
    work = [("sms","manual-1",False), ("sms","manual-2",False), ("sms","manual-3",True),
            ("sms","manual-4",False), ("automation","step-1",False),
            ("provisioning","number-1",False), ("sheets","import-1",False)]
    decisions = {}
    for kind, key, restricted in work:
        states = {state for event, state in feeds.get(kind, []) if event == key}
        if kind not in feeds or stopped is None:
            result = "hold"
        elif states == {"accepted"}:
            result = "complete"
        elif states:
            result = "hold"
        elif restricted and stopped:
            result = "suppressed"
        else:
            result = "eligible-offline"
        decisions[key] = result
    return decisions


def reconcile(lab, folder, journal_sha, reference):
    require(lab.label == "target", "Reconciliation target")
    journal = checked(folder/EVENTS, journal_sha)
    prior = None
    for attempt in (1, 2):
        lab.stage("reconcile", journal["changes"])
        lab.media("final" if attempt == 1 else "repeat", folder)
        require(media_inventory(lab, 8), "Purge or media mismatch")
        lab.stage("final")
        require(reference == stable_state(lab, second_agency=True), "Agency two changed during recovery")
        stop = lab.query("""SELECT private.sms_recipient_guard(
          '04000000-12ab-4abc-8def-000000000001'::uuid,'+12025550103');""")
        require(stop == "t", "Later STOP not applied")
        receipts = journal["receipts"]
        decisions = decide(receipts, stop == "t")
        require(decisions == {"manual-1":"complete", "manual-2":"hold", "manual-3":"suppressed",
                "manual-4":"eligible-offline", "step-1":"complete", "number-1":"complete",
                "import-1":"complete"}, "Unexpected offline receipt decision")
        missing = decide({k:v for k,v in receipts.items() if k != "sms"}, True)
        require(missing["manual-4"] == "hold" and set(decide(receipts,None).values()) == {"hold"},
                "Missing feed did not put the action on hold")
        current = (stable_state(lab), decisions)
        require(not prior or current == prior, "Duplicate journal applied twice")
        prior = current
        lab.log("PASS journal", attempt, "STOP, DNC, membership removal, deleted media, sale and agency scope")
    lab.log("PASS independent agency two rows unchanged from source through both replays")
    lab.log("PASS offline model: accepted work suppressed, uncertainty held, unsent control eligible,",
            "missing evidence held, duplicate receipts and repeat replay unchanged")


def media_inventory(lab, expected):
    return lab.query(f"""
       SELECT count(*)={expected} AND count(distinct bucket_id)=7 AND NOT EXISTS(
         SELECT FROM public.calls c WHERE c.recording_storage_path IS NOT NULL AND NOT EXISTS(
           SELECT FROM storage.objects ob WHERE ob.name=c.recording_storage_path
             AND ob.bucket_id='call-recordings')) AND NOT EXISTS(
         SELECT FROM public.voicemails v WHERE NOT EXISTS(
           SELECT FROM storage.objects ob WHERE ob.name=v.storage_path AND ob.bucket_id='voicemails'))
       FROM storage.objects;""", "check media ownership links", admin=True) == "t"


def within_loss(seconds):
    return 0 <= seconds <= 3600


def rehearse(folder, steps):
    with stack("source", steps) as src:
        src.fixture(1)
        src.stage("seed")
        src.stage("verify")
        start = time.monotonic()
        src.media("seed", folder)
        require(media_inventory(src, 9), "Source recordings or mailbox unlinked")
        manifest = digest((folder/OBJECTS).read_bytes())
        rows_sha = export(src, folder)
        compare(src, folder, rows_sha)
        reference = stable_state(src, second_agency=True)
        newest = src.query("SELECT max(created_at) FROM public.contact_notes; "
                           "SELECT max(created_at) FROM storage.objects;", admin=True)
        db_time, file_time = [datetime.fromisoformat(t) for t in newest.splitlines()]
        cutoff = src.clock()
        src.log("PASS frozen source, most recent included sample note", db_time.isoformat(),
                "file", file_time.isoformat(), "backup plus checks seconds", round(time.monotonic()-start, 2))
        changes = json.loads(src.stage("later").splitlines()[-1])
        require(datetime.fromisoformat(changes["at"]) > cutoff, "Expected later changes")
        journal_sha = store(folder/EVENTS, {"changes":changes, "receipts":later_receipts()})
        src.quiet()
        # Begin at loss of access, including teardown and provisioning in the timer.
        incident, started = src.clock(), time.monotonic()
    objects = checked(folder/OBJECTS, manifest)
    require(len(objects) == 9, "Expected nine independent objects")
    print("SAMPLE database archive bytes", (folder/ARCHIVE).stat().st_size,
          "file bytes", sum(entry["size"] for entry in objects), "cutoff", cutoff.isoformat(),
          "cutoff age seconds", round((incident-cutoff).total_seconds(), 3))
    with stack("target", steps) as dest:
        compare(dest, folder, rows_sha, restore=True)
        dest.media("restore", folder)
        require(media_inventory(dest, 9), "Target recordings or mailbox unlinked")
        renew(dest)
        reconcile(dest, folder, journal_sha, reference)
        require(digest((folder/OBJECTS).read_bytes()) == manifest, "Manifest changed")
        dest.quiet()
        elapsed = time.monotonic()-started
        gaps = [(incident-t).total_seconds() for t in (db_time, file_time)]
        print("SAMPLE simulated loss at",incident.isoformat(),"database age seconds",round(gaps[0],2),
              "files age seconds",round(gaps[1],2),"ordinary notes missing 1, newer safety events applied")
        print("SAMPLE time to validated CRM access with outbound held",round(elapsed,2),"seconds")
        require(all(map(within_loss, gaps)) and not within_loss(3601) and elapsed <= 14400,
                "Rehearsal missed a timing target")
        print("PASS one-hour and four-hour sample bounds, 3601s stale backup rejected")


def main():
    require(os.getenv("GITHUB_ACTIONS") == "true" and os.getenv("GITHUB_REF") == REF and
            os.getenv("RELEASE_BASE") == BASE and os.getenv("GITHUB_EVENT_NAME") == "push" and
            not any(os.getenv(k) for k in ("PGHOST","DATABASE_URL","DOCKER_HOST","DOCKER_CONTEXT",
                                          "SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","SUPABASE_ACCESS_TOKEN")),
            "Dedicated synthetic CI runner required")
    require(docker("context","inspect","--format","{{.Endpoints.docker.Host}}").stdout.strip()
            == "unix:///var/run/docker.sock", "Local Docker required")
    steps = install["plan"]()
    with tempfile.TemporaryDirectory(prefix="af05-") as name:
        rehearse(Path(name), steps)
    require(not Path(name).exists(), "Archive cleanup failed")
    print("PASS disposable archives removed. Synthetic sample only. Hosted and file coverage still open.")


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as exc:
        print("FAIL", str(exc)[:226], file=sys.stderr)
        sys.exit(1)
    except Exception as exc:
        import traceback
        print("FAIL", type(exc).__name__, "at", [f.lineno for f in traceback.extract_tb(exc.__traceback__)],
              file=sys.stderr)
        sys.exit(1)
