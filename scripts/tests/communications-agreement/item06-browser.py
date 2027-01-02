"""Item 06 browser verification. The isolated runner supplies throwaway users and local services.

Run with the matching disposable Auth + PostgREST stack through item06-run.sh.
The complete account flow uses the app's own gates, forms, Supabase client, database
and RPCs. Only unrelated screens, outbound effects, phone and providers are inert.
No request dumps, real credentials, trace archives, delivery services or screenshots.
"""
import contextlib
import os
from pathlib import Path
import re
import secrets
import subprocess
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

import pyotp
import requests
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
ROLES = {"owner": "Admin", "admin": "Admin", "leader": "Team Leader", "agent": "Agent"}
OTP = 'input[autocomplete="one-time-code"]'
MARKERS = "#role,#owner-screen,#profile-screen,#group-screen,#reset-password"
TRUST = re.compile(r"trust this device|trusted (?:devices|browsers)|forget this device", re.I)


def require(condition, reason):
    if not condition:
        raise AssertionError(reason)


def loopback(host):
    parsed = urlsplit(host)
    require(host == f"http://127.0.0.1:{parsed.port}" and parsed.port, "loopback services only")


# Compile to memory. Preserve the real route tree and mount harmless destinations
# so a failing gate is detectable without starting a call or sending an email.
BUNDLE = r"""
const esbuild = require("esbuild"), path = require("node:path")
const src = path.resolve("src")
const alias = {Dashboard:"home", SuperAdminDashboard:"owner", SettingsPage:"settings",
               AppLayout:"layout", AcceptGroupInvite:"invite"}
const parts = {
  home: `
    import {useAuth} from "@/contexts/AuthContext"
    import {useOrganization} from "@/hooks/useOrganization"
    import {canEditCampaignSettings} from "@/lib/campaign-settings-permissions"
    export default function Home() {
      const {realProfile:p, logout} = useAuth()
      const {organizationId,role,isSuperAdmin} = useOrganization()
      const agrees = p && p.organization_id===organizationId &&
                      p.role===role && p.is_super_admin===isSuperAdmin
      const canEdit = org => canEditCampaignSettings(
          {id:'sample',organization_id:org,settings_edit_policy:'admins_only'},p,new Set())
      return <div id="role" data-role={role} data-matched={String(!!agrees)}
        data-owner={String(isSuperAdmin)} data-own={String(canEdit(organizationId))}
        data-other={String(canEdit("different-agency"))}>
        <button onClick={()=>void logout()}>Sign out of rehearsal</button>
      </div>
    }`,
  owner:'export default function Owner(){return <div id="owner-screen">Owner workspace</div>}',
  invite:'export default function Invite(){return <div id="group-screen">Invitation</div>}',
  layout:'import {Outlet} from "react-router-dom"; export default function Layout(){return <Outlet/>}',
  settings:'import Profile from "@/components/settings/MyProfile";export default function Settings(){return <div id="profile-screen"><Profile /></div>}',
  unused:`
    function Shell({children}){return <>{children}</>}
    export default Shell
    export const SidebarProvider=Shell, NotificationProvider=Shell, CalendarProvider=Shell,
      BrandingProvider=Shell, InboundsVoiceBoundary=Shell, InboundsDocument=Shell,
      PendingSmsAuthorityBridge=Shell, AppErrorBoundaryWrapper=Shell, useWelcomeEmailTrigger=()=>{},
      UnderwriterVerifiedProfile=Shell, ProfileInfoCard=Shell, ProfileStateLicensesCard=Shell,
      ProfileCarriersCard=Shell, ProfilePreferencesCard=Shell, ProfileGoalsCard=Shell`
}
const plugin = {name:"inert-non-account-screens",setup(build){
  build.onResolve({filter:/.*/}, args => {
    const fixture = name => ({path:name, namespace:"rehearsal"})
    const name = path.basename(args.path)
    if(args.importer===path.join(src,"App.tsx")){
      if(name in alias) return fixture(alias[name])
      if(["LoginPage","ForgotPassword","ResetPassword"].includes(name))return
      if(/\/(SidebarContext|NotificationContext|CalendarContext|BrandingContext|InboundsVoiceBoundary|PendingSmsAuthorityBridge|AppErrorBoundary|PageGuard|useWelcomeEmailTrigger|WorkflowBuilder)$/.test(args.path) ||
        /\/(pages|control-center)\//.test(args.path))return fixture("unused")
    }
    if(args.importer===path.join(src,"components/settings/MyProfile.tsx") &&
       /\/(UnderwriterVerifiedProfile|ProfileInfoCard|ProfileStateLicensesCard|ProfileCarriersCard|ProfilePreferencesCard|ProfileGoalsCard)$/.test(args.path))
      return fixture("unused")
  })
  build.onLoad({filter:/.*/,namespace:"rehearsal"}, args=>({contents:parts[args.path],loader:"tsx",resolveDir:src}))
}}
const env={VITE_SUPABASE_URL:process.argv[2],VITE_SUPABASE_ANON_KEY:"local-test-only",PROD:true,DEV:false}
esbuild.build({
  stdin:{loader:"tsx",resolveDir:src,contents:'import {createRoot} from "react-dom/client"; import App from "@/App";createRoot(document.getElementById("root")).render(<App/>)'},
  alias:{"@":src}, define:{"import.meta.env":JSON.stringify(env),"process.env.NODE_ENV":'"production"'},
  platform:"browser",jsx:"automatic",bundle:true,minify:true,write:false,plugins:[plugin],metafile:true
}).then(result=>{
  const required = ["App.tsx","contexts/AuthContext.tsx","pages/LoginPage.tsx","pages/ResetPassword.tsx",
    "pages/ForgotPassword.tsx","components/auth/AccountVerificationGate.tsx","components/auth/AuthenticatorSetup.tsx",
    "components/auth/AuthenticatorChallenge.tsx","components/auth/CommunicationsAgreementGate.tsx",
    "components/auth/CrmProfileGate.tsx","components/auth/SuperAdminRoute.tsx","components/settings/MyProfile.tsx",
    "components/settings/profile/ProfilePasswordCard.tsx","components/settings/profile/AuthenticatorCard.tsx",
    "lib/accountVerification.ts","lib/communicationsAgreement.ts"]
  for(const name of required)if(!result.metafile.inputs["src/"+name])throw Error("expected component missing: "+name)
  process.stdout.write(result.outputFiles[0].contents)
}).catch(()=>{process.exitCode=1})
"""

SHELL = b'<!doctype html><html><head><meta charset="UTF-8"><title>Private test</title></head><body><div id="root"></div><script src="/test.js"></script></body></html>'
AUTH = re.compile(r"/auth/v1/(token|user|recover|verify|logout|factors(?:/[a-f0-9-]+(?:/challenge|/verify)?)?)")
REST = re.compile(r"/rest/v1/(profiles|rpc/(?:get_my_account_verification|get_my_communications_agreement|accept_communications_agreement|automation_session_context))")
PAGES = {"/", "/dashboard", "/login", "/forgot-password", "/reset-password", "/settings",
         "/super-admin", "/accept-group-invite", "/onboarding", "/auth/callback", "/signup"}


@contextlib.contextmanager
def gateway(origin, auth, postgrest, faults, events, env):
    for endpoint in [origin, auth, postgrest]:
        loopback(endpoint)
    target = origin + "/reset-password"
    js = subprocess.run(["node", "-", origin], cwd=ROOT, env=env, check=True,
                        input=BUNDLE.encode(), stdout=subprocess.PIPE).stdout
    require(js, "missing UI bundle")

    class Gateway(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def reply(self, status, body=b"", content_type="text/plain", location=None):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                             "connect-src 'self'; img-src 'self' data:; form-action 'self'")
            if location:
                self.send_header("Location", location)
            self.end_headers()
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def dispatch(self):
            if self.headers.get("Host") != urlsplit(origin).netloc or self.headers.get("Origin", origin) != origin:
                return self.reply(403)
            parsed = urlsplit(self.path)
            path = parsed.path
            if path == "/test.js":
                return self.reply(200, js, "text/javascript")
            if path in PAGES:
                return self.reply(200, SHELL, "text/html")
            if path.endswith(".svg") or path == "/favicon.ico":
                return self.reply(204)
            if AUTH.fullmatch(path):
                if path.endswith("/recover") and parse_qs(parsed.query).get("redirect_to") != [target]:
                    faults.append("unexpected recovery destination")
                    return self.reply(400)
                dest = auth + path[len("/auth/v1"):]
            elif REST.fullmatch(path):
                dest = postgrest + path[len("/rest/v1"):]
            else:
                faults.append("unplanned route")
                return self.reply(403)
            headers = {k: v for k, v in self.headers.items() if k.lower() in {
                "authorization", "content-type", "x-supabase-api-version", "x-client-info",
                "referer", "origin", "accept", "content-profile", "accept-profile", "prefer"}}
            data = self.rfile.read(int(self.headers.get("Content-Length", "0")))
            if parsed.query:
                dest += "?" + parsed.query
            with requests.Session() as http:
                http.trust_env = False
                r = http.request(self.command, dest, data=data, headers=headers, allow_redirects=False, timeout=8)
            location = r.headers.get("Location")
            if location and location.split("#")[0].split("?")[0] != target:
                faults.append("unrecognized redirect")
                return self.reply(403)
            name = re.sub(r"/[a-f0-9-]{30,}", "/device", path).split("/")[-1]
            events.append((self.command, name, r.status_code))
            if r.status_code >= 400 and not (name == "automation_session_context" and r.status_code == 404
                                               and r.json().get("code") == "PGRST202"):
                faults.append("unexpected service status")
            self.reply(r.status_code, r.content, r.headers.get("Content-Type", "application/json"), location)

        do_GET = do_POST = do_PUT = do_DELETE = dispatch

    class Server(ThreadingHTTPServer):
        def handle_error(self, *args):
            faults.append("loopback service interrupted")

    with Server(("127.0.0.1", urlsplit(origin).port), Gateway) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield
        finally:
            server.shutdown()
            thread.join()


# Only synthetic, in-memory codes are used. Never advance any system clock.
class Device:
    def __init__(self, key):
        self.generator = pyotp.TOTP(key)
        self.previous_step = -1

    def code(self):
        now = time.time()
        if now // 30 == self.previous_step or now % 30 >= 26:
            time.sleep(30 - now % 30 + 0.6)
        self.previous_step = int(time.time() // 30)
        return self.generator.now()


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def password():
    return secrets.token_urlsafe(22) + "9Aa!"


def run(origin, auth, postgrest, ids, mailbox, activate, *, chromium=None, ttl=12):
    """Use new, unaccepted owner/admin/leader/agent accounts. Activate B after two owner devices."""
    require(all(ids[k][0].endswith("@example.invalid") for k in ROLES), "private fixture inboxes only")
    env = {"PATH": os.environ["PATH"], "LANG": "C", "TZ": "UTC", "HOME": "/tmp"}
    events, faults, devices = [], [], {}
    passwords = {k: ids[k][1] for k in ROLES}
    start = time.monotonic()
    initial_mail = mailbox.n

    def passed(label):
        print("PASS browser", round(time.monotonic() - start, 2), label, flush=True)

    @contextlib.contextmanager
    def tab():
        def allow_local(route):
            if route.request.url.startswith(origin + "/"):
                route.continue_()
            else:
                faults.append("external request blocked")
                route.abort()

        context = browser.new_context(service_workers="block")
        context.route("**/*", allow_local)
        context.add_init_script("""(() => {
          new MutationObserver(records => {
            for (const record of records) for (const element of record.addedNodes) {
              if (element.nodeType !== 1) continue;
              if (element.matches('MARKERS') || element.querySelector('MARKERS'))
                document.documentElement.dataset.protectedMount = "yes";
            }
          }).observe(document, {childList:true,subtree:true});
        })()""".replace("MARKERS", MARKERS))
        page = context.new_page()
        page.set_default_timeout(13000)
        page.on("pageerror", lambda error: faults.append("page error"))
        try:
            yield page
        finally:
            context.close()

    def closed(page):
        require(not page.locator("html").get_attribute("data-protected-mount")
                and not page.locator(MARKERS).count(), "protected component mounted prematurely")

    def signin(page, role):
        page.goto(origin + "/login")
        page.locator("#login-email").fill(ids[role][0])
        page.locator("#login-password").fill(passwords[role])
        button(page, "Sign in").click()

    def agreement(page, since):
        page.locator("#communications-agreement").wait_for()
        closed(page)
        reads = [name for _, name, _ in events[since:]]
        require("profiles" not in reads and reads.index("get_my_account_verification") <
                reads.index("get_my_communications_agreement"), "first sign-in order")
        require(button(page, "Continue").is_disabled(), "agreement starts unchecked")
        page.locator("#communications-agreement").click()
        with page.expect_response(lambda r: r.url.endswith("/rpc/accept_communications_agreement")) as response:
            button(page, "Continue").click()
        require(response.value.status == 200, "agreement write")

    def home(page, role):
        marker = page.locator("#role")
        marker.wait_for()
        values = [marker.get_attribute("data-" + k) for k in ["role", "owner", "own", "other", "matched"]]
        require(values == [ROLES[role], str(role == "owner").lower(), str(ROLES[role] == "Admin").lower(),
                           "false", "true"], "role, tenant and campaign permissions")

    def settings(page, role):
        page.goto(origin + "/settings?section=my-profile")
        page.locator("#profile-screen").wait_for()
        button(page, "Change Password").wait_for()
        require(not page.get_by_text(TRUST).count(), "no unsupported device trust")
        if role == "owner":
            button(page, "Add authenticator").wait_for()
        else:
            require(not button(page, "Add authenticator").count() and not page.locator(OTP).count()
                    and not page.get_by_text("Two-factor authentication", exact=True).count(),
                    "agency settings must not offer MFA")

    def challenge(page, locked=False):
        field = page.get_by_label("Verification code", exact=True)
        field.wait_for()
        if locked:
            closed(page)
        require(not page.get_by_text(TRUST).count(), "no unsupported trust checkbox")
        return field

    def verify(page, name, locked=False, choices=None):
        field = challenge(page, locked)
        select = page.locator("select")
        if choices and len(choices) > 1:
            require(set(select.locator("option").all_text_contents()) == set(choices), "verified devices")
        if select.count():
            select.select_option(label=name)
        field.fill(devices[name].code())
        with page.expect_response(lambda r: r.request.method == "POST" and r.url.endswith("/verify")) as response:
            button(page, "Verify code").click()
        require(response.value.status == 200, "authenticator verification")

    def enroll(page, name, existing=None):
        if existing:
            button(page, "Add authenticator").click()
            verify(page, existing)
        else:
            page.get_by_label("Device name", exact=True).wait_for()
            closed(page)
        page.get_by_label("Device name", exact=True).fill(name)
        button(page, "Set up authenticator").click()
        qr = page.get_by_alt_text("Authenticator setup QR code", exact=True)
        qr.wait_for()
        qr.evaluate("el => el.decode()")
        require(qr.evaluate("el => el.naturalWidth>0 && el.naturalHeight>0"), "QR decoded")
        page.get_by_text("Enter key manually", exact=True).click()
        key = "".join(page.locator("code:visible").first.inner_text().split())
        require(re.fullmatch(r"[A-Z2-7]{12,}=*", key), "manual enrollment key")
        devices[name] = Device(key)
        del key
        verify(page, name, not existing)
        if existing:
            button(page, "Remove " + name).wait_for()

    def request(role):
        mailbox.sender = ids[role][0]
        with tab() as page:
            page.goto(origin + "/forgot-password")
            page.locator("#forgot-email").fill(mailbox.sender)
            button(page, "Send reset link").click()
            page.get_by_text("Check your email", exact=True).wait_for()
            link = mailbox.delivery(origin)
            require(link.startswith(origin + "/auth/v1/verify?"), "local reset receipt")
            return link

    def reset(page, role):
        new = password()
        page.locator("#reset-password").fill(new)
        page.locator("#reset-confirm").fill(new)
        with page.expect_response(lambda r: r.request.method == "PUT" and urlsplit(r.url).path == "/auth/v1/user") as response:
            button(page, "Update password").click()
        require(response.value.status == 200, "reset accepted")
        passwords[role] = new
        page.get_by_text("Password updated", exact=True).wait_for()
        page.get_by_role("link", name="Go to login now").click()
        home(page, role)

    def change_password(page, role, device=None):
        button(page, "Change Password").click()
        new = password()
        fields = page.locator('input[type="password"]')
        fields.first.wait_for()
        require(fields.count() == 3, "profile password fields")
        for index, value in enumerate([passwords[role], new, new]):
            fields.nth(index).fill(value)
        button_update = button(page, "Update Password")
        if device:
            button_update.click()
            challenge(page)
        with page.expect_response(lambda r: r.request.method == "PUT" and urlsplit(r.url).path == "/auth/v1/user",
                                  timeout=48000) as response:
            if device:
                verify(page, device)
            else:
                button_update.click()
        require(response.value.status == 200, "profile password change")
        passwords[role] = new
        page.get_by_text("Password updated successfully.", exact=True).first.wait_for()
        page.goto(origin + "/dashboard")
        home(page, role)

    def ordinary(role):
        since = len(events)
        with tab() as page:
            signin(page, role)
            agreement(page, since)
            home(page, role)
            settings(page, role)
            change_password(page, role)
        with tab() as page:
            page.goto(request(role))
            reset(page, role)
            settings(page, role)
        with tab() as page:
            signin(page, role)
            home(page, role)
            page.goto(origin + "/super-admin")
            home(page, role)
            require(not page.locator("#owner-screen").count(), "owner page restricted")
        require(not any(name in {"factors", "challenge", "device"} for _, name, _ in events[since:]),
                "ordinary user made an MFA request")
        passed(role + " first agreement, sign-in, password change, recovery, agency-only settings and role")

    def exercise():
        with tab() as page:
            signin(page, "owner")
            page.get_by_label("Device name", exact=True).fill("Cancelled setup")
            button(page, "Set up authenticator").click()
            challenge(page, locked=True)
            with page.expect_response(lambda r: r.request.method == "DELETE" and "/factors/" in r.url) as cancelled:
                button(page, "Cancel").click()
            require(cancelled.value.ok, "unfinished enrollment cancelled")
            page.locator("#login-email").wait_for()
            closed(page)
        passed("abandoned owner enrollment discarded before agreement or workspace")
        with tab() as page:
            since = len(events)
            signin(page, "owner")
            enroll(page, "Primary")
            agreement(page, since)
            home(page, "owner")
            settings(page, "owner")
            require(button(page, "Remove Primary").is_disabled(), "only owner factor retained")
            passed("initial owner enrollment before agreement and first profile fetch")
            enroll(page, "Backup", existing="Primary")
            passed("additional device required a fresh owner code")
            activate()
            page.goto(origin + "/dashboard")
            home(page, "owner")
            with page.expect_response(lambda r: "/auth/v1/logout" in r.url) as ended:
                button(page, "Sign out of rehearsal").click()
            require(ended.value.ok, "server sign-out")
            page.locator("#login-email").wait_for()
            signin(page, "owner")
            challenge(page, locked=True)
            passed("full sign-out and fresh password login in same browser requires a code")
        del devices["Primary"]
        expired = request("owner")
        expiry = time.monotonic() + ttl + 1.5
        for role in ["admin", "leader", "agent"]:
            ordinary(role)
        time.sleep(max(0, expiry - time.monotonic()))
        with tab() as page:
            page.goto(expired)
            page.get_by_text("Invalid reset link", exact=True).wait_for()
            page.get_by_role("link", name="Request a new reset link").click()
            page.locator("#forgot-email").wait_for()
            closed(page)
        del expired
        passed("expired owner link requires a new reset")
        both = ["Primary", "Backup"]
        with tab() as page:
            signin(page, "owner")
            challenge(page, locked=True)
            for path in ["/accept-group-invite", "/super-admin"]:
                page.goto(origin + path)
                challenge(page, locked=True)
            page.reload()
            verify(page, "Backup", locked=True, choices=both)
            page.locator("#owner-screen").wait_for()
            page.goto(origin + "/dashboard")
            home(page, "owner")
        passed("owner reload and direct route wait for backup verification after simulated phone loss")
        with tab() as page:
            page.goto(request("owner"))
            verify(page, "Backup", locked=True, choices=both)
            reset(page, "owner")
            passed("backup required before reset form and password update")
            settings(page, "owner")
            enroll(page, "Replacement", existing="Backup")
            button(page, "Remove Primary").click()
            button(page, "Confirm removal").click()
            challenge(page)
            with page.expect_response(lambda r: r.request.method == "DELETE" and "/factors/" in r.url,
                                      timeout=48000) as removed:
                verify(page, "Replacement", choices=["Backup", "Replacement"])
            require(removed.value.ok, "lost device removal")
            button(page, "Remove Primary").wait_for(state="detached")
            button(page, "Remove Backup").wait_for()
            button(page, "Remove Replacement").wait_for()
        passed("replacement verified and lost factor removed with fresh confirmation")
        with tab() as page:
            signin(page, "owner")
            verify(page, "Backup", locked=True, choices=["Backup", "Replacement"])
            home(page, "owner")
            settings(page, "owner")
            change_password(page, "owner", "Backup")
        with tab() as page:
            signin(page, "owner")
            verify(page, "Replacement", locked=True, choices=["Backup", "Replacement"])
            home(page, "owner")
        passed("owner password change requires a new code and replacement works for a new login")

    try:
        with gateway(origin, auth, postgrest, faults, events, env), sync_playwright() as engine:
            browser = engine.chromium.launch(executable_path=chromium, env=env, args=[
                "--disable-gpu", "--disable-background-networking", "--disable-component-update",
                "--no-proxy-server", "--disable-sync", "--no-first-run", "--disable-default-apps"])
            try:
                exercise()
            finally:
                browser.close()
        require(mailbox.n - initial_mail == 5, "expected private reset messages")
        require(not faults, "unplanned traffic, page error or service status")
        require(sum(method == "PUT" and name == "user" and code == 200
                    for method, name, code in events) == 8, "one change and one reset per account")
        require(sum(name == "accept_communications_agreement" for _, name, _ in events) == 4,
                "expected one receipt per user")
        if any(name == "automation_session_context" and code == 404 for _, name, code in events):
            print("INFO browser used the app's existing preinstall handling for missing Automations RPC")
        passed("four real agreement receipts, five private messages, zero external requests or page errors")
    except Exception as exc:
        # Browser errors can include full URLs and DOM fields, so only print sanitized metadata.
        lines = [t.lineno for t in traceback.extract_tb(exc.__traceback__) if t.filename == __file__]
        print("Browser failure", type(exc).__name__, lines, events[-12:], faults[:3], flush=True)
        raise RuntimeError("isolated browser check failed") from None
    finally:
        devices.clear()
        passwords.clear()
