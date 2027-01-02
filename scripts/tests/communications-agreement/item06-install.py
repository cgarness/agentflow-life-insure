"""Compare Item 06 against the pinned Item 04 install on disposable PR databases only."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

MIGRATIONS = Path("supabase/migrations")
TESTS = Path("scripts/tests")
ENGINE = TESTS / "v1-04-installation.py"
A = MIGRATIONS / "20270101211033_item06_verification_status.sql"
B = MIGRATIONS / "20270101211037_item06_require_verification.sql"
UNDO_A = MIGRATIONS / "rollback" / (A.stem + ".rollback.sql")
UNDO_B = MIGRATIONS / "rollback" / (B.stem + ".rollback.sql")
EXPECTED = {
    ENGINE: "9b99210ca988f904f0732e543e1c64bf3f5c04d9ed1a348809d45ecea5d90cb3",
    TESTS / "v1-04-fixtures.sql": "c98acb58f4b0153307bb3481aede796387c2b00285d7790f09e22626413a5891",
    A: "c31dc08124054b27a78fc7589903db971bb077fc3b1c4420fbb91fa21cefe60c",
    B: "178d3d40dd24ccc3d92d62e33b4bdd53adee00f80a7f433a93ea709daef22f16",
    UNDO_A: "e1c586a8be11f702b4a90a10983cd53eaaee978d44c01912701c48d12e4e3615",
    UNDO_B: "9ee3e7acf9e157a7a87b48433cdcc860c690f1f90b09e513fd5845aa93f83140",
}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def check_runner():
    env = os.environ
    require(env.get("GITHUB_ACTIONS") == "true" and env.get("GITHUB_EVENT_NAME") == "pull_request"
            and env.get("GITHUB_REPOSITORY") == "cgarness/agentflow-life-insure"
            and env.get("GITHUB_JOB") == "item06-install" and env.get("GITHUB_BASE_REF") == "main"
            and re.fullmatch(r"refs/pull/[0-9]+/merge", env.get("GITHUB_REF", ""))
            and not any(env.get(key) for key in ("PGHOST", "DATABASE_URL", "DOCKER_HOST", "DOCKER_CONTEXT")),
            "Requires the isolated Item 06 pull request runner")
    revision = subprocess.check_output(["git", "rev-list", "--parents", "-n1", "HEAD"], text=True).split()
    require(revision == [env["GITHUB_SHA"], env["BASE_SHA"], env["PR_HEAD"]]
            and not subprocess.check_output(["git", "status", "--porcelain"]), "Unexpected checkout")
    endpoint = subprocess.check_output(["docker", "context", "inspect", "--format",
                                        "{{.Endpoints.docker.Host}}"], text=True).strip()
    require(endpoint == "unix:///var/run/docker.sock", "Local Docker required")


def stage(root):
    # Use the unchanged historical inventory on an isolated copy, with only A and B
    # separated. Extra top-level files or edited historical inputs fail its digest.
    files = sorted(MIGRATIONS.glob("*.sql"))
    require(len(files) == 165 and files[-2:] == [A, B], "Unexpected migration history")
    for path, expected in EXPECTED.items():
        require(path.is_file() and not path.is_symlink()
                and hashlib.sha256(path.read_bytes()).hexdigest() == expected, "Changed input " + str(path))
    spec = importlib.util.spec_from_file_location("item04", ENGINE)
    base = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(base)
    inputs = files[:-2] + [MIGRATIONS / "pending" / name for name in base.EXTRA] + base.ARCHIVAL + [
        base.REPAIR, base.OPS / "reports_v3_disable.sql", base.OPS / "reports_cleanup_enable.sql",
        base.SEED, base.FIXTURE, Path("scripts/fingerprint.sql"), Path("scripts/fingerprint_rollup.sql"),
        Path("supabase/tests/invitation_management_access.sql"), A, B, UNDO_A, UNDO_B]
    for path in inputs:
        require(path.is_file() and path.resolve() == Path.cwd() / path, "Unexpected path " + str(path))
        dest = root / ("overlay" if path in (A, B, UNDO_A, UNDO_B) else "history") / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, dest)
    return base


def compare(base, steps, overlay):
    class Installation(base.Stack):
        def prepare(self):
            super().prepare()
            # The bare database image has no Realtime server. Provide only the
            # policy target before the historical agreement migration runs.
            self.query("""
              CREATE SCHEMA IF NOT EXISTS realtime AUTHORIZATION postgres;
              GRANT USAGE ON SCHEMA realtime TO postgres;
              CREATE TABLE IF NOT EXISTS realtime.messages (id bigint PRIMARY KEY);
              ALTER TABLE realtime.messages OWNER TO postgres;
              ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
            """, "disposable Realtime policy relation", admin=True, atomic=True)

        def snapshot(self):
            # The historical fixture has two ordinary agents and no owner.
            # Do not create a privileged user or invent a verified factor here.
            original = super().snapshot()
            digest = self.fixture(0)
            require(self.query("SELECT count(*) FROM public.profiles WHERE is_super_admin;") == "0",
                    "Unexpected owner in installation sample")
            self.apply(overlay / A)
            require(self.query("""
              SELECT has_function_privilege('authenticated','public.get_my_account_verification()','EXECUTE')
                 AND NOT has_function_privilege('anon','public.get_my_account_verification()','EXECUTE')
                 AND NOT has_function_privilege('service_role','public.get_my_account_verification()','EXECUTE')
                 AND NOT has_function_privilege('authenticated','private.account_verification(boolean)','EXECUTE');
            """) == "t" and self.fixture(0) == digest, "Status grants or existing agency access changed")
            stage_a = super().snapshot()
            try:
                self.apply(overlay / B)
            except RuntimeError as error:
                # SELECT INTO STRICT at the activation guard must report no eligible owner.
                line = next(i for i, s in enumerate((overlay / B).read_text().splitlines(), 1)
                            if s.strip() == "END $activate$;")
                # Stack.query formats the sanitized SQLSTATE and reason with a space.
                expected = f"{self.label} {B.name} line {line} state P0002 query returned no rows"
                require(str(error) == expected, "Unexpected activation failure")
            else:
                raise RuntimeError("Enforcement activated without an owner")
            require(super().snapshot() == stage_a and self.fixture(0) == digest,
                    "Failed activation changed the database")
            self.apply(overlay / UNDO_A)
            require(super().snapshot() == original and self.fixture(0) == digest,
                    "Setup reversal did not restore the original database")
            self.log("PASS setup, no-owner refusal, atomic rollback and unchanged agency data")
            return original, stage_a

    clean = Installation("clean").exercise(steps)
    upgrade = Installation("upgrade").exercise(steps)
    for index, label in enumerate(("historical", "stage A")):
        left, right = clean[index], upgrade[index]
        # The original engine verified the timestamp-literal function against
        # its source and canonicalized that one clock-dependent value.
        for delta in (left[4] - right[4], right[4] - left[4]):
            require(sum(delta.values()) <= 1 and all(
                json.loads(row)[:2] == ["function", "public.contact_history_capture_info()"]
                for row in delta), "Structural differences in " + label)
        require(left[2:4] == right[2:4] and left[5:] == right[5:], "Installation mismatch " + label)
    print("PASS independent clean and upgraded catalogs. Owner activation is tested by extended access.")


def main():
    args = argparse.ArgumentParser()
    mode = args.add_mutually_exclusive_group(required=True)
    mode.add_argument("--print-plan", action="store_true")
    mode.add_argument("--rehearse", action="store_true")
    opts = args.parse_args()
    if opts.rehearse:
        check_runner()
    cwd = Path.cwd()
    with tempfile.TemporaryDirectory(prefix="af06-install-") as tmp:
        root = Path(tmp).resolve()
        base = stage(root)
        try:
            os.chdir(root / "history")
            steps = base.plan()
            if opts.print_plan:
                base.describe(steps)
                print("Item 06 pinned separately. Check A, require B refusal without owner, reverse A.")
            else:
                compare(base, steps, root / "overlay")
        finally:
            os.chdir(cwd)


if __name__ == "__main__":
    main()
