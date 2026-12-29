# AgentFlow 09 signed-in conversation checks

The standalone Playwright runner exercises two independent agencies in Chromium. It signs in through the normal password form and uses the lead editor to transfer one disposable lead per agency. The only draft text typed is unsent. **A run changes both lead assignments and can trigger normal app bookkeeping.** Never target a shared environment. A fresh disposable fixture is required for each attempt.

## Isolation and prerequisites

Use reviewed client revision `2b1d3b79f29dcc8785ce4252c485c60acd61d27d` with the approved 09 candidate applied. Verify the source and target independently before starting. The revision checks in the runner validate the operator's input only.

- Use a private, disposable environment with outbound traffic denied at the host and server levels. No production configuration, tunnel, forwarded port, proxy, external job, real contact, real credential or provider. Disable delivery and email, use synthetic voice, and keep the database, Auth and API inside the same boundary.
- Serve the full static client including SPA route fallback at `http://127.0.0.1:8089`. Bind the app exclusively to genuine local Supabase Auth and PostgREST at `http://127.0.0.1:54340`. Verify local ports, public client configuration, migration state, grants, RLS, team relationships and inbox dependencies. Include `conversation_inbox_revision` and contact-number affinity support. A pre-inbox editor fixture or a SQL-only history is insufficient.
- Use Node 22.18+ and a local Playwright installation with Chromium and WebSocket routing support. The runner accepts an optional trusted local `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH`. Disable debug logging, recording and tracing. The runner blocks service workers, WebSockets and browser calls to Edge Functions. This deliberately exercises the fallback when no row events arrive. Browser routing alone cannot enforce server isolation.
- Stop if any prerequisite is missing. Do not inject tokens, restore sessions, stub login or grant additional privileges. This test does not provision users, modify schemas or start servers.

## Disposable fixture contract

Prepare exactly two agencies, `cedar` and `harbor`, using the authorized local fixture process. In each create four active, confirmed local accounts at `af09-{agency}-{role}@example.invalid`. Complete local onboarding and grant ordinary access to the relevant communication features. Do not enable Super Admin or View As.

| Role key | App role | Scope |
| --- | --- | --- |
| admin | Admin | Can edit assignments in this agency |
| leader | Team Leader | Manages only owner |
| owner | Agent | Reports to leader and initially owns the transferred lead |
| receiver | Agent | Outside that team and initially owns the control lead |

Use synthetic named leads, distinct synthetic phone numbers, no campaigns and no other conversations. Set both `user_id` and `assigned_agent_id` to each initial owner. Ensure inbox ordering with distinct timestamps. The first lead has inbound SMS bodies `AF09-{agency}-history` and then `AF09-{agency}-latest`. The control lead has `AF09-{agency}-control`. The owner must be able to type into the SMS composer without a live provider. Replace braces with the lowercase agency key.

Have the fixture process pipe one in-memory JSON object to stdin. Use distinct nonzero lowercase UUIDs throughout and unique random disposable passwords of 16–128 characters. Do not print, persist or pass passwords on the command line. The input shape is shown in TypeScript.

```ts
type Actor = { id: string, password: string }
type Agency = {
  org: string, lead: string, control: string,
  users: { admin: Actor, leader: Actor, owner: Actor, receiver: Actor }
}
type Input = { revision: string, cedar: Agency, harbor: Agency }
```

## Verification

From the project root, run the offline parser, destination and assignment guards without a browser.

```sh
node --experimental-strip-types e2e/automations-local/agentflow-09-acceptance.spec.ts --self-test
```

For an isolated signed-in run, only after verifying the stack, use the following as the receiving side of the private fixture pipe. The stdin revision must match the explicit environment value.

```sh
AF09_DISPOSABLE_STACK=2b1d3b79f29dcc8785ce4252c485c60acd61d27d \
  node --experimental-strip-types e2e/automations-local/agentflow-09-acceptance.spec.ts --run
```

Record the candidate, history, run time, exit status, completed agency stages, reviewer and any failed stage. Keep only sanitized results. Close and discard the entire local fixture through its owner after each attempt, including failures. The runner closes its browser and does not reverse the assignment.

## Expected evidence

For each agency, check these outcomes separately.

1. Four fresh contexts sign in through the UI. A successful local password response, the account menu and a successful inbox revision request identify the expected actor, viewer, role and agency. Each actor sees an authorized thread. Opening the other agency's lead returns an explicit denial with no message markers.
2. Before transfer, the Admin, Team Leader and owner see the original thread. The receiver sees only the control thread and cannot open the original. The owner types an unsent draft. The receiver goes offline.
3. The Admin saves the new assignment through the lead editor. The lead update must target the correct lead and set both ownership fields to the receiver. Without reloading, the original owner and leader must lose the open conversation, its preview and composer.
4. On reconnect the receiver gains the existing history and latest preview with an empty composer. The former owner remains denied on a fresh navigation. After the receiver logs out and the former owner signs in using that same browser context, the previous conversation remains unavailable.

**Evidence boundary.** Offline guard success provides no signed-in evidence. Even a successful browser run covers only the described conversation scenarios, with partial coverage of C01–C03, C12, C14 and their Harbor mirrors. Keep the 44-case matrix open pending separate evidence for all required surfaces, permissions and counts. This includes global search, other contact types, immediate logout behavior, role changes, View As, files, recordings, exports, group access, live event handling, provider simulations, repeated delivery, STOP, recovery and rollback. No production action is authorized by these checks.
