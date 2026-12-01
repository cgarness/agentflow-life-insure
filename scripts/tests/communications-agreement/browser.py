"""Chromium acceptance check using a built app and the same loopback DB as postgrest.mjs."""
import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
import subprocess
import time
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

assets = Path(os.environ["COMMUNICATIONS_TEST_BUILD_DIR"]).resolve()
rest = os.environ["COMMUNICATIONS_TEST_REST_URL"].rstrip("/") + "/"
assert urlsplit(rest).hostname == os.environ["PGHOST"] == "127.0.0.1"
assert os.environ["PGDATABASE"] == "agentflow_communications_test"
assert (assets / "index.html").is_file()
organization, actor, session_id = (str(uuid4()) for _ in range(3))


def sql(statement):
    return subprocess.check_output(
        [os.getenv("PSQL", "psql"), "-XqAt", "-v", "ON_ERROR_STOP=1"], input=statement, text=True
    ).strip()


sql(f"""
    INSERT INTO public.organizations(id,name,slug) VALUES ('{organization}','Browser fixture','{organization}');
    UPDATE private.automation_session_cutover SET visibility_cutover_at=installed_at WHERE visibility_cutover_at IS NULL;
    INSERT INTO private.automation_release_controls(organization_id,builder_visible,enrollment_enabled,dispatch_enabled)
      VALUES ('{organization}',true,false,false);
    INSERT INTO auth.users(id,email) VALUES ('{actor}','{actor}@example.invalid');
    INSERT INTO public.profiles(id,organization_id,email,role,status,onboarding_complete)
      VALUES ('{actor}','{organization}','{actor}@example.invalid','Admin','Active',true)
      ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,
        status=excluded.status,onboarding_complete=true;
    INSERT INTO auth.sessions(id,user_id,created_at) VALUES ('{session_id}','{actor}',now());
""")


def b64(value):
    return base64.urlsafe_b64encode(value).decode().rstrip("=")


expires = int(time.time()) + 600
metadata = {"role": "Admin", "organization_id": organization}
user = {
    "email": actor + "@example.invalid", "id": actor, "aud": "authenticated", "role": "authenticated",
    "app_metadata": metadata, "user_metadata": {},
}
claims = {**user, "sub": actor, "session_id": session_id, "exp": expires}
unsigned = b64(b'{"alg":"HS256","typ":"JWT"}') + "." + b64(json.dumps(claims).encode())
signature = hmac.new(os.environ["PGRST_JWT_SECRET"].encode(), unsigned.encode(), hashlib.sha256).digest()
session = {
    "user": user, "access_token": unsigned + "." + b64(signature), "refresh_token": "fixture",
    "token_type": "bearer", "expires_at": expires, "expires_in": 600,
}
requests = []


def serve(route):
    url = urlsplit(route.request.url)
    if url.hostname != "127.0.0.1":
        return route.abort()
    if url.path.startswith("/rest/v1/"):
        resource = url.path.removeprefix("/rest/v1/")
        requests.append(resource)
        result = route.fetch(url=rest + resource + ("?" + url.query if url.query else ""))
        return route.fulfill(response=result)
    if url.path == "/auth/v1/user":
        return route.fulfill(json=user)
    if url.path.startswith(("/functions/v1/", "/storage/v1/", "/realtime/v1/")):
        return route.fulfill(status=503, json={"error": "Fixture provider unavailable"})
    file = (assets / url.path.lstrip("/")).resolve()
    if not file.is_relative_to(assets):
        return route.abort()
    return route.fulfill(path=file if file.is_file() else assets / "index.html")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("CHROMIUM"), headless=True,
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--no-zygote", "--single-process"],
    )
    context = browser.new_context(viewport={"width": 900, "height": 840})
    context.add_init_script(
        'if (!localStorage.getItem("sb-127-auth-token")) localStorage.setItem("sb-127-auth-token",'
        + json.dumps(json.dumps(session)) + ");"
    )
    context.route("**/*", serve)
    try:
        page = context.new_page()
        origin = "http://127.0.0.1:8888"
        draft_name = "New lead follow-up"
        page.goto(origin + "/contacts", wait_until="domcontentloaded")
        heading = page.get_by_role("heading", name="Communications agreement")
        checkbox = page.get_by_role("checkbox")
        submit = page.get_by_role("button", name="Continue")
        expect(heading).to_be_visible(timeout=15000)
        page.goto(origin + "/automations", wait_until="domcontentloaded")
        expect(heading).to_be_visible(timeout=15000)
        create = page.get_by_role("button", name="Create automation", exact=True)
        expect(create).to_have_count(0)
        expect(checkbox).to_have_count(1)
        expect(checkbox).not_to_be_checked()
        expect(submit).to_be_disabled()
        assert set(requests) == {"rpc/get_my_communications_agreement"}, requests
        checkbox.check()
        expect(submit).to_be_enabled()
        submit.click()
        expect(create).to_be_visible(timeout=15000)
        create.click()
        name = page.get_by_label("Automation name", exact=True)
        name.fill(draft_name)
        page.get_by_role("button", name="Choose trigger", exact=True).click()
        page.get_by_role("dialog", name="Choose trigger").get_by_role("button", name="New lead created").click()
        page.get_by_role("button", name="Save draft", exact=True).click()
        expect(page.get_by_text("Draft saved.", exact=True)).to_be_visible(timeout=15000)
        page.goto(origin + "/automations", wait_until="domcontentloaded")
        page.get_by_role("button", name=draft_name, exact=True).click()
        expect(name).to_have_value(draft_name)
        assert "rpc/save_automation_draft" in requests
        assert sql(f"""SELECT count(*) FROM public.workflows WHERE organization_id='{organization}'
            AND created_by='{actor}' AND status='draft' AND automation_version_id IS NULL
            AND automation_graph->'nodes' @> '[{{"type":"lead_created"}}]'::jsonb""") == "1"
        for table in ("public.workflow_versions", "private.automation_runs",
                      "private.automation_task_receipts", "private.automation_messages"):
            assert sql(f"SELECT count(*) FROM {table} WHERE organization_id='{organization}'") == "0", table
        page.goto(origin + "/contacts", wait_until="domcontentloaded")
        contacts = page.get_by_role("heading", name="Contacts", exact=True).first
        expect(contacts).to_be_visible(timeout=15000)
        page.wait_for_load_state("networkidle")
        assert "rpc/accept_communications_agreement" in requests
        page.reload(wait_until="domcontentloaded")
        expect(contacts).to_be_visible(timeout=15000)
        expect(heading).to_have_count(0)
        assert sql(f"""SELECT count(*) FROM private.communications_agreement_acceptances
            WHERE actor_id='{actor}' AND organization_id='{organization}'""") == "1"
        print("PASS gated Contacts and Automations, one acceptance, saved and reopened an unpublished draft, "
              "zero published versions, runs, tasks or messages")
    finally:
        context.unroute_all(behavior="ignoreErrors")
        browser.close()
