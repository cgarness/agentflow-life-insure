import assert from "node:assert/strict";
import {
  boundedBody,
  phone,
  purpose,
  signedHeaders,
  SmsError,
  verifyRequest,
} from "./wire.ts";
import { dispatch } from "./dispatch.ts";
import { inboundCredential, isStop, recordInboundStop } from "./webhook.ts";
import { confirmationBody } from "./confirmations.ts";
import { eligibility } from "./consent.ts";
const id = (n: number) =>
  `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const sid = (p: string) => p + "1".repeat(32),
  secret = "synthetic-only-secret-".repeat(3),
  org = id(1),
  profile = id(2),
  num = id(3);
Deno.env.set("SMS_BRIDGE_SECRET", secret);
Deno.env.set("TWILIO_MASTER_ACCOUNT_SID", sid("AC"));
Deno.env.set("TWILIO_MASTER_AUTH_TOKEN", "synthetic-token");
const p = {
  organization_id: org,
  uv_profile_id: profile,
  uv_project: "jzdzeevjpootbeuniygx",
  enforced: true,
  send_enabled: true,
  selected_phone_ids: [num],
  sender_name: "CG Financial",
  active_from: new Date().toISOString(),
};
Deno.test("bridge authenticates exact body, method, path, timestamp; bounded payload", async () => {
  const path = "/functions/v1/test",
    body = '{"action":"test"}',
    headers = await signedHeaders(secret, path, body);
  assert.ok(
    await verifyRequest(
      new Request(`https://example.test${path}`, { method: "POST", headers }),
      body,
      secret,
      path,
    ),
  );
  for (
    const [url, method, raw, now] of [
      [path, "POST", body + " ", Date.now()],
      [path + "?x=1", "POST", body, Date.now()],
      [path, "GET", body, Date.now()],
      [path, "POST", body, Date.now() + 120000],
    ] as [string, string, string, number][]
  ) {
    await assert.rejects(() =>
      verifyRequest(
        new Request(`https://example.test${url}`, { method, headers }),
        raw,
        secret,
        path,
        Number(now),
      )
    );
  }
  await assert.rejects(() =>
    boundedBody(
      new Request("https://example.test", {
        method: "POST",
        body: "a".repeat(100),
      }),
      50,
    )
  );
  assert.equal(phone("(909) 555-1001"), "+19095551001");
  assert.throws(() => phone("+449095551001"));
  assert.throws(() => purpose(undefined));
});
Deno.test("confirmation wording follows exact enrolled purposes", () => {
  assert.match(
    confirmationBody("CG Financial", ["informational"]),
    /informational texts/,
  );
  assert.doesNotMatch(
    confirmationBody("CG Financial", ["informational"]),
    /marketing/,
  );
  assert.match(
    confirmationBody("CG Financial", ["marketing"]),
    /marketing texts/,
  );
  assert.match(
    confirmationBody("CG Financial", ["informational", "marketing"]),
    /informational and marketing/,
  );
  assert.throws(() => confirmationBody("Other", ["marketing"]));
});
// Query double only for Edge boundary. SQL harness exercises real transactions, constraints and privileges.
function fixture(managed = false, legacyWebsite = false, sticky = false) {
  const rows: Record<string, any[]> = {
    sms_agency_policies: [structuredClone(p)],
    phone_numbers: [{
      id: num,
      organization_id: org,
      phone_number: "+19095550100",
      twilio_sid: sid("PN"),
      assignment_type: "agency",
      status: "active",
    }],
    a2p_accounts: [{
      organization_id: org,
      account_sid: sid("AC"),
      account_scope: "master",
      enabled: true,
      sms_enforced: true,
      resources_reconciled_at: new Date().toISOString(),
    }],
    a2p_registrations: [{
      organization_id: org,
      account_sid: sid("AC"),
      brand_sid: sid("BN"),
      campaign_sid: sid("QE"),
      brand_status: "APPROVED",
      identity_status: "VERIFIED",
      campaign_status: "VERIFIED",
      is_test: false,
      messaging_service_sid: sid("MG"),
      last_synced_at: new Date().toISOString(),
    }],
    a2p_numbers: [{
      organization_id: org,
      phone_number_id: num,
      phone_sid: sid("PN"),
      status: "registered",
      messaging_service_sid: sid("MG"),
    }],
    profiles: [{ id: profile, organization_id: org, status: "Active" }],
  };
  let receipt: any = null, blocked = false, posts = 0, mode = "ok", checks = 0;
  const events: string[] = [];
  // Synthetic RPC boundary. The native suite exercises the actual SQL, row
  // locks and grants. No request after prepare can recover the creator proof.
  let owner: string | undefined, intent: string | undefined;
  const manualRpc = (name: string, { p: op }: { p: Record<string, unknown> }) => {
    const action = name.slice("manual_sms_".length);
    events.push(action);
    const result = (result: string, rest = {}) => ({ data: { result, ...rest }, error: null });
    const key = `manual:${op.actor}:${op.request}`;
    const payload = JSON.stringify([
      op.type, op.contact, op.to, op.body, op.preferred, op.expected, op.override, op.first, op.generation,
    ]);
    assert.equal(op.org, org);
    assert.equal(op.actor, profile);
    assert.deepEqual(op.claims, manualInput.claims);
    if (action === "resolve") {
      assert.equal(op.proof == null, true);
      if (mode === "resolve-lost") throw Error("synthetic lookup error");
      if (mode === "resolve-malformed") return { data: [{ result: "new" }], error: null };
      if (!receipt || receipt.request_key !== key) return result("new");
      if (payload !== intent) return result("review");
      const { provider_sid, provider_status, message_id, error_code } = receipt;
      return result(receipt.state, { provider_sid, provider_status, message_id, error_code });
    }
    assert.equal(op.route, "managed");
    assert.equal(op.account, sid("AC"));
    assert.equal(op.service, sid("MG"));
    assert.equal(op.from, input.from);
    assert.equal(op.sticky, sticky);
    if (action === "prepare") {
      if (rows.profiles[0].status !== "Active") return result("denied");
      if (mode === "mismatch" || receipt) return result("review");
      if (mode === "no-proof") return result("prepared");
      assert.equal(op.proof == null, true);
      assert.equal(op.first, op.generation != null);
      if (op.first) assert.equal(op.preferred, op.from);
      intent = payload;
      owner = crypto.randomUUID();
      receipt = {
        request_key: key, state: "prepared", actor_id: op.actor, contact_id: op.contact,
        contact_type: op.type, purpose: "manual", confirmation_id: null, evidence_ids: [],
      };
      return result("prepared", { proof: owner });
    }
    if (!owner || op.proof !== owner || key !== receipt.request_key || payload !== intent) return result("review");
    if (action === "cancel") {
      if (mode === "cancel-throw") throw Error("connection lost");
      if (mode === "cancel-error") return { data: { result: "cancelled" }, error: { message: "unavailable" } };
      if (mode === "cancel-malformed") return { data: true, error: null };
      if (mode === "cancel-lost") receipt.state = "attempting";
      if (mode === "cancel-accepted") Object.assign(receipt, {
        state: "accepted", message_id: id(9), provider_sid: sid("SM"), provider_status: "queued",
      });
      if (receipt.state !== "prepared") return result("review");
      Object.assign(receipt, { state: "failed", error_code: "pre_handoff_cancelled" });
      return result("cancelled");
    }
    if (action === "begin") {
      if (blocked || receipt.state !== "prepared") return result("denied");
      if (mode === "start-malformed") return { data: true, error: null };
      receipt.state = "attempting";
      if (mode === "start-lost") throw Error("connection lost");
      return result("granted");
    }
    assert.equal(action, "finish");
    assert.equal(receipt.state, "attempting");
    if (mode === "persist-throw") throw Error("connection lost");
    if (op.error === "21610") blocked = true;
    const incomplete = mode === "persist-fail";
    Object.assign(receipt, {
      state: incomplete ? "uncertain" : op.state,
      provider_sid: op.sid ?? null, provider_status: op.status ?? null,
      error_code: incomplete ? "receipt_persistence" :
        op.first && op.state === "failed" ? `first_contact_4xx:${op.error}` : op.error,
      message_id: !incomplete && op.state === "accepted" ? id(9) : null,
    });
    return result("recorded");
  };
  const db = {
    from: (table: string) => {
      let columns = "*";
      let single = false, patch: any;
      const filters: ((r: any) => boolean)[] = [];
      const q: any = {
        select: (fields = "*") => {
          columns = fields;
          return q;
        },
        limit: () => q,
        eq: (k: string, v: unknown) => {
          filters.push((r) => r[k] === v);
          return q;
        },
        maybeSingle: () => {
          single = true;
          return q;
        },
        update: (v: any) => {
          patch = v;
          return q;
        },
        then: (resolve: any) => {
          if (table === "clients") events.push("conversion");
          if (patch && mode === "persist-throw") throw Error("audit unavailable");
          const all = table === "sms_dispatches" && receipt
            ? [receipt]
            : rows[table] ?? [];
          const found = all.filter((r) => filters.every((f) => f(r)));
          if (patch) found.forEach((r) => Object.assign(r, patch));
          return Promise.resolve({
            data: single
              ? (found[0]
                ? (columns === "*" ? found[0] : Object.fromEntries(
                  columns.split(",").map((k) => [k, found[0][k]]),
                ))
                : null)
              : found,
            error: null,
          }).then(resolve);
        },
      };
      return q;
    },
    rpc: async (name: string, args: any) => {
      if (name.startsWith("manual_sms_")) return manualRpc(name, args);
      if (name === "sticky_number_guard") return { data: { voice: "off", sms: sticky ? "enforced" : "off" }, error: null };
      if (name === "automation_legacy_sms_website_route") {
        assert.deepEqual(args, { p_org: org, p_from: "+19095550100", p_recipient: receipt ? null : "+19095551001" });
        return { data: legacyWebsite, error: null };
      }
      if (name === "phone_number_setup_managed") {
        return { data: managed ? {
          managed: true, owned: true, agency_active: true, account_sid: sid("AC"), phone_sid: sid("PN"), phone_number_id: num,
          policy_enforced: rows.sms_agency_policies[0]?.enforced === true,
          policy_enabled: rows.sms_agency_policies[0]?.send_enabled === true,
          policy_selected: rows.sms_agency_policies[0]?.selected_phone_ids.includes(num) === true,
        } : { managed: false }, error: null };
      }
      if (name.startsWith("sms_prepare_")) {
        assert.notEqual(args.p_purpose, "manual");
        events.push(name);
        receipt ??= {
          state: "prepared",
          organization_id: org,
          request_key: args.p_key,
          phone_e164: args.p_phone,
          body: args.p_body,
          from_number: args.p_from,
          purpose: args.p_purpose,
          evidence_ids: args.p_evidence,
          actor_id: args.p_actor,
          contact_id: args.p_contact,
          contact_type: args.p_type,
          confirmation_id: args.p_confirmation,
          ...(sticky && {
            affinity_role: args.p_generation != null ? "first_contact" : args.p_override ? "one_text" : "customer",
            affinity_number_id: args.p_expected,
            affinity_account_sid: sid("AC"),
            affinity_service_sid: sid("MG"),
            affinity_override: !!args.p_override,
          }),
        };
        if (mode === "mismatch") return { data: { ...receipt, contact_id: id(88) }, error: null };
        return { data: structuredClone(receipt), error: null };
      }
      if (name === "sms_authorize_bound_dispatch") return { data: true, error: null };
      if (name === "sms_cancel_prepared_dispatch") {
        events.push("cancel");
        assert.deepEqual(args, { p_org: receipt.organization_id, p_key: receipt.request_key });
        if (mode === "cancel-throw") throw Error("connection lost");
        if (mode === "cancel-error") return { data: true, error: { message: "unavailable" } };
        if (mode === "cancel-malformed") return { data: "false", error: null };
        if (mode === "cancel-lost") receipt.state = "attempting";
        if (mode === "cancel-accepted") Object.assign(receipt, {
          state: "accepted", message_id: id(9), provider_sid: sid("SM"), provider_status: "queued",
        });
        if (receipt.state !== "prepared") return { data: false, error: null };
        receipt.state = "failed";
        receipt.error_code = "pre_handoff_cancelled";
        return { data: true, error: null };
      }
      if (name === "sms_start_dispatch" || name === "sms_start_first_contact_dispatch") {
        events.push(name);
        if (blocked) return { data: null, error: { message: "suppressed" } };
        if (mode === "start-malformed") return { data: "false", error: null };
        const started = receipt.state === "prepared";
        if (started) receipt.state = "attempting";
        if (mode === "start-lost") throw Error("connection lost");
        return { data: started, error: null };
      }
      if (name === "sms_finish_dispatch") {
        if (mode === "persist-throw") throw Error("connection lost");
        if (mode === "persist-fail" && args.p_state === "accepted") {
          return {
            data: null,
            error: {},
          };
        }
        Object.assign(receipt, {
          state: args.p_state,
          provider_sid: args.p_sid,
          provider_status: args.p_status,
          error_code: args.p_error,
          message_id: id(9),
        });
        return { data: structuredClone(receipt), error: null };
      }
      if (name === "sms_record_suppression") {
        blocked = true;
        return { data: null, error: null };
      }
      throw Error(name);
    },
  };
  const transport = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = String(input);
    if (url.includes("agentflow-consent")) {
      checks++;
      if (mode === "consent-unavailable") throw Error("UV unavailable");
      const b = JSON.parse(String(init?.body));
      if (mode === "stop-race" && checks === 2) blocked = true;
      return Response.json({
        organization_id: org,
        profile_id: profile,
        phone: b.phone,
        purpose: b.purpose,
        checked_at: new Date().toISOString(),
        allowed: mode !== "no-consent",
        reason: "no_grant",
        evidence: [{ id: id(5) }],
      });
    }
    if (url.includes("/Messages.json")) {
      posts++;
      if (receipt?.purpose === "manual") {
        events.push(init?.redirect === "error" ? "redirect-blocked" : "redirect-allowed");
        const keys = Array.from(new URLSearchParams(String(init?.body)).keys()).sort();
        if (keys.join(",") !== "Body,From,MessagingServiceSid,To") events.push("unexpected-fields");
      }
      if (mode === "5xx") return Response.json({ code: 21612 }, { status: 503 });
      if (mode === "redirect") return Response.json({}, { status: 307 });
      if (mode === "null-reply") return Response.json(null);
      if (mode === "blank-status") return Response.json({ sid: sid("SM"), status: " " });
      if (mode === "array-sid") return Response.json({ sid: [sid("SM")], status: "queued" });
      if (mode === "conflict") return Response.json({ sid: sid("SM"), code: 21612 }, { status: 400 });
      if (mode === "timeout") throw Error("timeout");
      if (mode === "21610") {
        return Response.json({ code: 21610 }, { status: 400 });
      }
      return Response.json({ sid: sid("SM"), status: "queued" });
    }
    return Response.json({
      sid: sid("PN"),
      account_sid: sid("AC"),
      service_sid: sid("MG"),
      capabilities: { sms: true },
      phone_number: "+19095550100",
    });
  };
  return {
    db,
    rows,
    events,
    transport,
    mode: (v: string) => {
      mode = v;
    },
    posts: () => posts,
    checks: () => checks,
    receipt: () => receipt,
    blocked: () => blocked,
  };
}
const input = {
  org,
  key: "synthetic-intent",
  to: "+19095551001",
  from: "+19095550100",
  body: "Synthetic only",
  purpose: "informational",
};
for (
  const mode of [
    "ok",
    "no-consent",
    "stop-race",
    "timeout",
    "21610",
    "persist-fail",
  ]
) {
  Deno.test(`dispatch ${mode}: no unintended retry`, async () => {
    const f = fixture();
    f.mode(mode);
    const original = globalThis.fetch;
    globalThis.fetch = f.transport;
    try {
      if (mode === "ok") {
        assert.ok(await dispatch(f.db, input, f.transport));
        assert.equal(
          (await dispatch(f.db, input, f.transport))?.replayed,
          true,
        );
        assert.equal(f.posts(), 1);
      } else {
        await assert.rejects(() => dispatch(f.db, input, f.transport));
        if (["timeout", "21610", "persist-fail"].includes(mode)) {
          await assert.rejects(() => dispatch(f.db, input, f.transport));
          assert.equal(f.posts(), 1);
        } else assert.equal(f.posts(), 0);
      }
      if (mode === "21610") assert.ok(f.blocked());
      if (mode === "timeout" || mode === "persist-fail") {
        assert.equal(f.receipt().state, "uncertain");
      }
    } finally {
      globalThis.fetch = original;
    }
  });
}
Deno.test("independent enforcement: missing registration or disabled A2P cannot fall back", async () => {
  const f = fixture();
  f.rows.a2p_accounts[0].sms_enforced = false;
  await assert.rejects(() => dispatch(f.db, input, f.transport));
  assert.equal(f.posts(), 0);
  f.rows.sms_agency_policies[0].send_enabled = false;
  await assert.rejects(() => dispatch(f.db, input, f.transport));
  f.rows.sms_agency_policies = [];
  assert.equal(await dispatch(f.db, input, f.transport), null);
});

Deno.test("the enrolled legacy executor checks its sender campaign before using its website", async () => {
  for (const authorized of [false, true]) {
    const f = fixture(false, authorized);
    const key = `workflow:${id(71)}:${id(72)}`;
    const request = {
      ...input, key, contactId: id(73), contactType: "lead",
      verifyRecipient: async () => {},
      authorizeHandoff: async () => {
        const started = await f.db.rpc("sms_start_dispatch", { p_org: org, p_key: key });
        assert.equal(started.data, true);
        return "";
      },
    };
    const original = globalThis.fetch;
    globalThis.fetch = f.transport;
    try {
      if (authorized) assert.ok(await dispatch(f.db, request, f.transport));
      else await assert.rejects(dispatch(f.db, request, f.transport), { code: "WORKFLOW_REVIEW" });
      assert.equal(f.checks(), authorized ? 2 : 0);
      assert.equal(f.posts(), authorized ? 1 : 0);
    } finally {
      globalThis.fetch = original;
    }
  }
});

Deno.test("historical website checks follow a contact’s assigned sender when the agency default uses a different route", async () => {
  const defaultNumber = "+19095550177", assignedNumber = input.from;
  for (const websiteSender of [defaultNumber, assignedNumber]) {
    const f = fixture(), calls: Array<[string, string | null]> = [];
    const db = { ...f.db, rpc: async (name: string, args: Record<string, unknown>) => {
      switch (name) {
        case "sticky_number_guard": return { data: { voice: "off", sms: "enforced" }, error: null };
        case "automation_legacy_sms_website_route": {
          const sender = String(args.p_from), recipient = args.p_recipient as string | null;
          calls.push([sender, recipient]);
          return { data: (recipient === input.to ? assignedNumber : sender) === websiteSender, error: null };
        }
        case "sms_prepare_bound_dispatch": {
          const result = await f.db.rpc("sms_prepare_dispatch", { ...args, p_from: assignedNumber });
          return { data: { ...result.data, affinity_number_id: num, affinity_account_sid: sid("AC"), affinity_service_sid: sid("MG") }, error: null };
        }
        case "sms_authorize_bound_dispatch": return { data: true, error: null };
        default: return f.db.rpc(name, args);
      }
    } };
    const key = `workflow:${id(74)}:${id(75)}`, original = globalThis.fetch;
    globalThis.fetch = f.transport;
    try {
      const result = dispatch(db, {
        ...input, key, from: defaultNumber, contactType: "lead", contactId: id(76), verifyRecipient: async () => {},
        authorizeHandoff: async (from) => {
          assert.equal(from, assignedNumber);
          assert.equal((await f.db.rpc("sms_start_dispatch", { p_org: org, p_key: key })).data, true);
          return "";
        },
      }, f.transport);
      if (websiteSender === assignedNumber) {
        assert.ok(await result);
        assert.deepEqual(calls, [[defaultNumber, input.to], [assignedNumber, null]]);
        assert.equal(f.checks(), 2);
        assert.equal(f.posts(), 1);
      } else {
        await assert.rejects(result, { code: "WORKFLOW_REVIEW" });
        assert.deepEqual(calls, [[defaultNumber, input.to]]);
        assert.equal(f.checks(), 0);
        assert.equal(f.posts(), 0);
      }
    } finally {
      globalThis.fetch = original;
    }
  }
});

const manualInput = {
  ...input,
  manual: true,
  claims: {
    sub: profile, role: "authenticated" as const, exp: Math.floor(Date.now() / 1000) + 3600,
    app_metadata: { organization_id: org, role: "Agent" }, is_super_admin: false,
  },
  preferred: input.from,
  key: `manual:${profile}:${id(90)}`,
  actor: profile,
  contactId: id(6),
  contactType: "lead",
  purpose: undefined,
  verifyRecipient: async () => {},
};

for (const sender of ["off", "bound", "override", "first"]) {
  const request = {
    ...manualInput,
    expectedSenderId: num,
    overrideSenderId: sender === "override" ? num : undefined,
    firstContact: sender === "first" ? { senderId: num, generation: 0 } : undefined,
  };
  Deno.test(`manual ${sender} rechecks after conversion, cancels on loss and never reuses the intent`, async () => {
    const f = fixture(false, false, sender !== "off"), original = globalThis.fetch;
    globalThis.fetch = f.transport;
    try {
      await assert.rejects(dispatch(f.db, { ...request, verifyRecipient: () => {
        f.events.push("verify");
        return f.events.includes("conversion")
          ? Promise.reject(new SmsError("SEND_SCOPE", "Access changed.", 403)) : Promise.resolve();
      } }, f.transport), { code: "SEND_SCOPE", status: 403 });
      assert.deepEqual(f.events, ["resolve", "prepare", "conversion", "verify", "cancel"]);
      assert.equal(f.receipt().error_code, "pre_handoff_cancelled");
      await assert.rejects(dispatch(f.db, request, f.transport), { code: "SEND_REVIEW" });
      assert.equal(f.posts(), 0);
      assert.equal(f.checks(), 0);
    } finally {
      globalThis.fetch = original;
    }
  });
  Deno.test(`manual ${sender} checks authority after resolving a replay, including a converted lead`, async () => {
    const f = fixture(false, false, sender !== "off"), original = globalThis.fetch;
    globalThis.fetch = f.transport;
    const send = () => dispatch(f.db, { ...request, verifyRecipient: () => {
      f.events.push("verify");
      if (!f.events.includes("prepare") && f.receipt().state === "accepted") {
        return Promise.reject(new SmsError("CONTACT_CHANGED", "Phone changed.", 403));
      }
      return Promise.resolve();
    } }, f.transport);
    try {
      assert.equal((await send())?.replayed, false);
      assert.deepEqual(f.events, [
        "resolve", "prepare", "conversion", "verify", "begin", "redirect-blocked", "finish",
        "conversion", "verify", "resolve",
      ]);
      f.events.length = 0;
      await assert.rejects(send(), { code: "SEND_REVIEW" });
      assert.deepEqual(f.events, ["resolve", "conversion", "verify"]);
      assert.equal((await dispatch(f.db, request, f.transport))?.replayed, true);
      f.rows.clients = [{ id: id(7), organization_id: org, lead_id: request.contactId }];
      await assert.rejects(dispatch(f.db, request, f.transport), { code: "SEND_REVIEW" });
      assert.equal(f.receipt().state, "accepted");
      assert.equal(f.events.includes("cancel"), false);
      assert.equal(f.posts(), 1);
    } finally {
      globalThis.fetch = original;
    }
  });
}
for (const mode of ["cancel-lost", "cancel-error", "cancel-throw", "cancel-malformed", "start-lost"]) {
  Deno.test(`manual ${mode} keeps the attempt unresolved without a retry`, async () => {
    const f = fixture(), original = globalThis.fetch;
    globalThis.fetch = f.transport;
    f.mode(mode);
    try {
      const request = { ...manualInput, verifyRecipient: () => mode === "start-lost"
        ? Promise.resolve() : Promise.reject(new SmsError("SEND_SCOPE", "Transferred.", 403)) };
      await assert.rejects(dispatch(f.db, request, f.transport), { code: "SEND_UNCERTAIN", status: 503 });
      assert.equal(f.receipt().state, mode.endsWith("lost") ? "attempting" : "prepared");
      f.mode("ok");
      await assert.rejects(dispatch(f.db, manualInput, f.transport), { code: "SEND_REVIEW" });
      assert.equal(f.events.filter((event) => event === "cancel").length, 1);
      assert.equal(f.posts(), 0);
    } finally {
      globalThis.fetch = original;
    }
  });
}
Deno.test("a competing acceptance survives a lost cancellation and remains private after transfer", async () => {
  const f = fixture(false, false, true), original = globalThis.fetch;
  globalThis.fetch = f.transport;
  f.mode("cancel-accepted");
  const request = { ...manualInput, expectedSenderId: num };
  const denied = () => dispatch(f.db, { ...request,
    verifyRecipient: () => Promise.reject(new SmsError("SEND_SCOPE", "Transferred.", 403)),
  }, f.transport);
  try {
    await assert.rejects(denied(), { code: "SEND_UNCERTAIN" });
    assert.equal(f.receipt().state, "accepted");
    await assert.rejects(denied(), { code: "SEND_REVIEW" });
    assert.equal(f.events.filter((event) => event === "cancel").length, 1);
    const recovered = await dispatch(f.db, request, f.transport);
    assert.equal(recovered?.replayed, true);
    assert.equal(recovered?.message_id, id(9));
    assert.equal(f.posts(), 0);
  } finally {
    globalThis.fetch = original;
  }
});
Deno.test("manual lookup errors and a reservation without proof cannot submit or cancel", async () => {
  for (const mode of ["resolve-lost", "resolve-malformed", "no-proof"]) {
    const f = fixture(), original = globalThis.fetch;
    globalThis.fetch = f.transport;
    f.mode(mode);
    try {
      await assert.rejects(dispatch(f.db, manualInput, f.transport), (err) =>
        err instanceof SmsError && ["SEND_UNCERTAIN", "SEND_REVIEW"].includes(err.code));
      assert.deepEqual(f.events, mode === "no-proof" ? ["resolve", "prepare"] : ["resolve"]);
      assert.equal(f.posts(), 0);
      assert.equal(f.receipt(), null);
    } finally {
      globalThis.fetch = original;
    }
  }
});
Deno.test("manual replay binds exact content, parent, destination and requested sender across route changes", async () => {
  const f = fixture(), original = globalThis.fetch;
  globalThis.fetch = f.transport;
  try {
    const sent = await dispatch(f.db, manualInput, f.transport);
    assert.deepEqual(sent, {
      success: true, message_id: id(9), provider_message_id: sid("SM"), status: "queued", replayed: false,
    });
    f.rows.sms_agency_policies[0].enforced = false;
    f.events.length = 0;
    for (const patch of [
      { body: input.body + " " }, { contactId: id(17) }, { contactType: "client" },
      { to: "+19095551002" }, { preferred: undefined }, { expectedSenderId: num },
    ]) {
      await assert.rejects(dispatch(f.db, { ...manualInput, ...patch }, f.transport), { code: "SEND_REVIEW" });
    }
    const replay = await dispatch(f.db, { ...manualInput, from: "+19095550107" }, f.transport);
    assert.deepEqual(replay, { ...sent, replayed: true });
    assert.equal(f.events.includes("begin"), false);
    assert.equal(f.posts(), 1);
  } finally {
    globalThis.fetch = original;
  }
});
Deno.test("manual transfer after submission withholds the receipt without downgrading acceptance", async () => {
  const f = fixture(), original = globalThis.fetch;
  globalThis.fetch = f.transport;
  try {
    const request = { ...manualInput, verifyRecipient: () => f.posts()
      ? Promise.reject(new SmsError("SEND_SCOPE", "Access changed.", 403)) : Promise.resolve() };
    for (let i = 0; i < 2; i++) {
      await assert.rejects(dispatch(f.db, request, f.transport), { code: "SEND_REVIEW" });
      assert.equal(f.receipt().state, "accepted");
    }
    assert.equal(f.posts(), 1);
    assert.equal(f.events.filter((event) => event === "finish").length, 1);
    assert.equal(f.events.includes("cancel"), false);
  } finally {
    globalThis.fetch = original;
  }
});
Deno.test("manual dispatch requires a matching reservation and an affirmative start", async () => {
  for (const mode of ["mismatch", "start-malformed", "converted"]) {
    const f = fixture(), original = globalThis.fetch;
    globalThis.fetch = f.transport;
    f.mode(mode);
    try {
      if (mode === "converted") f.rows.clients = [{ id: id(7), organization_id: org, lead_id: manualInput.contactId }];
      await assert.rejects(dispatch(f.db, manualInput, f.transport), {
        code: mode === "mismatch" ? "SEND_REVIEW" : mode === "converted" ? "CONTACT_CONVERTED" : "SEND_UNCERTAIN",
      });
      assert.equal(f.events.includes("cancel"), mode !== "mismatch");
      assert.equal(f.posts(), 0);
    } finally {
      globalThis.fetch = original;
    }
  }
});
Deno.test("manual first use preserves recorded refusal and conflicting provider evidence", async () => {
  for (const mode of ["21610", "conflict"]) {
    const f = fixture(false, false, true), original = globalThis.fetch;
    globalThis.fetch = f.transport;
    f.mode(mode);
    const send = () => dispatch(f.db, {
      ...manualInput, expectedSenderId: num, firstContact: { senderId: num, generation: 0 },
    }, f.transport);
    try {
      const definite = mode === "21610";
      await assert.rejects(send(), { code: definite ? "FIRST_CONTACT_REJECTED" : "SEND_UNCERTAIN" });
      await assert.rejects(send(), { code: definite ? "FIRST_CONTACT_REJECTED" : "SEND_REVIEW" });
      assert.equal(f.receipt().state, definite ? "failed" : "uncertain");
      assert.equal(f.receipt().provider_sid, definite ? null : sid("SM"));
      assert.equal(f.blocked(), definite);
      assert.equal(f.posts(), 1);
    } finally {
      globalThis.fetch = original;
    }
  }
});
Deno.test("manual malformed receipts remain uncertain and persistence failures preserve acceptance", async () => {
  for (const mode of ["null-reply", "blank-status", "array-sid", "5xx", "redirect", "persist-fail", "persist-throw"]) {
    const f = fixture(), original = globalThis.fetch;
    globalThis.fetch = f.transport;
    f.mode(mode);
    const send = () => dispatch(f.db, manualInput, f.transport);
    try {
      await assert.rejects(send(), { code: mode.startsWith("persist") ? "SEND_ACCEPTED_REVIEW" : "SEND_UNCERTAIN" });
      await assert.rejects(send(), { code: mode === "persist-fail" ? "SEND_ACCEPTED_REVIEW" : "SEND_REVIEW" });
      assert.equal(f.posts(), 1);
      assert.equal(f.events.includes("cancel"), false);
    } finally {
      globalThis.fetch = original;
    }
  }
});
Deno.test("nonmanual confirmation retains enrollment evidence, both website checks and one submission", async () => {
  const f = fixture(), original = globalThis.fetch;
  globalThis.fetch = f.transport;
  try {
    const confirmation = { id: id(10), purposes: ["informational"], evidence: [id(11)] };
    const request = { ...input, key: `confirmation:${confirmation.id}`, confirmation };
    assert.equal((await dispatch(f.db, request, f.transport))?.replayed, false);
    assert.deepEqual(f.receipt().evidence_ids, confirmation.evidence);
    assert.equal(f.receipt().confirmation_id, confirmation.id);
    assert.equal(f.checks(), 2);
    assert.equal((await dispatch(f.db, request, f.transport))?.replayed, true);
    assert.equal(f.checks(), 3);
    assert.equal(f.posts(), 1);
    assert.deepEqual(f.events, ["sms_prepare_dispatch", "sms_start_dispatch", "sms_prepare_dispatch"]);
  } finally {
    globalThis.fetch = original;
  }
});
for (const [entry, request] of [["manual", manualInput], ["workflow", input]] as const) {
  Deno.test(`${entry} sends from a new purchase only after exact registration, and respects later removal`, async () => {
    const f = fixture(true), original = globalThis.fetch;
    globalThis.fetch = f.transport;
    try {
      const state = f.rows.a2p_numbers[0];
      state.checked_at = new Date().toISOString();
      for (const patch of [
        { status: "pending_registration", event_at: new Date().toISOString(), pool_member: true },
        { status: "registered", event_at: null, pool_member: true },
        { status: "registered", event_at: new Date().toISOString(), pool_member: false },
      ]) {
        Object.assign(state, patch);
        await assert.rejects(dispatch(f.db, request, f.transport), { code: "NUMBER_NOT_REGISTERED" });
      }
      state.pool_member = true;
      f.rows.phone_numbers[0].inbounds_only = true;
      await assert.rejects(dispatch(f.db, request, f.transport), { code: "SENDER_NOT_ALLOWED" });
      f.rows.phone_numbers[0].inbounds_only = false;
      f.rows.phone_numbers[0].twilio_sid = "PN" + "2".repeat(32);
      await assert.rejects(dispatch(f.db, request, f.transport), { code: "SENDER_NOT_ALLOWED" });
      f.rows.phone_numbers[0].twilio_sid = sid("PN");
      assert.equal(f.posts(), 0);
      assert.equal(f.receipt(), null);
      assert.ok(await dispatch(f.db, request, f.transport));
      assert.equal(f.posts(), 1);
      f.rows.sms_agency_policies[0].selected_phone_ids = [];
      if (entry === "manual") {
        // Removing a sender cannot retroactively turn an accepted intent into a refusal.
        assert.equal((await dispatch(f.db, request, f.transport))?.replayed, true);
        const next = { ...request, key: `manual:${profile}:${id(91)}` };
        await assert.rejects(dispatch(f.db, next, f.transport), { code: "SENDER_NOT_SELECTED" });
      } else {
        await assert.rejects(dispatch(f.db, request, f.transport), { code: "SENDER_NOT_SELECTED" });
      }
      assert.equal(f.posts(), 1);
    } finally {
      globalThis.fetch = original;
    }
  });
}
for (const mode of ["no-consent", "consent-unavailable"]) {
  Deno.test(`manual dispatch works with ${mode}, records no grant and sends once`, async () => {
    const f = fixture(), original = globalThis.fetch;
    f.mode(mode);
    globalThis.fetch = f.transport;
    let verified = 0;
    const request = {
      ...manualInput,
      verifyRecipient: async () => {
        verified++;
      },
    };
    try {
      assert.ok(await dispatch(f.db, request, f.transport));
      assert.equal(
        (await dispatch(f.db, request, f.transport))?.replayed,
        true,
      );
      assert.equal(f.posts(), 1);
      assert.equal(f.checks(), 0);
      assert.equal(verified, 3);
      assert.equal(f.receipt().purpose, "manual");
      assert.deepEqual(f.receipt().evidence_ids, []);
      assert.equal(f.receipt().confirmation_id, null);
      assert.equal(f.receipt().actor_id, profile);
      assert.equal(f.receipt().contact_id, id(6));
    } finally {
      globalThis.fetch = original;
    }
  });
}
Deno.test("manual mode requires actor, contact, actor-bound intent and recipient recheck", async () => {
  const f = fixture();
  for (
    const patch of [
      { claims: undefined },
      { claims: { ...manualInput.claims, sub: id(77) } },
      { actor: undefined },
      { actor: "bad" },
      { contactId: undefined },
      { contactType: "other" },
      { key: `manual:${id(77)}:${id(90)}` },
      { key: `manual:${profile}:workflow` },
      { verifyRecipient: undefined },
      { authorizeHandoff: () => Promise.resolve("worker-only") },
      {
        confirmation: {
          id: id(10),
          purposes: ["informational"],
          evidence: [id(5)],
        },
      },
      { manual: false, purpose: "manual" },
    ]
  ) {
    await assert.rejects(() =>
      dispatch(f.db, { ...manualInput, ...patch }, f.transport)
    );
  }
  assert.equal(f.posts(), 0);
  assert.equal(f.checks(), 0);
});
Deno.test("manual dispatch retains STOP at final handoff and active actor checks", async () => {
  const f = fixture(), original = globalThis.fetch;
  globalThis.fetch = f.transport;
  try {
    f.rows.profiles[0].status = "Inactive";
    await assert.rejects(
      () => dispatch(f.db, manualInput, f.transport),
      { code: "SEND_SCOPE", status: 403 },
    );
    f.rows.profiles[0].status = "Active";
    await assert.rejects(() =>
      dispatch(f.db, {
        ...manualInput,
        verifyRecipient: async () => {
          await recordInboundStop(f.db, org, {
            Body: "STOP",
            From: input.to,
            MessageSid: sid("SM"),
          });
        },
      }, f.transport)
    );
    assert.equal(f.posts(), 0);
    assert.ok(f.blocked());
    assert.equal(f.checks(), 0);
  } finally {
    globalThis.fetch = original;
  }
});
for (const mode of ["timeout", "21610", "persist-fail"]) {
  Deno.test(`manual dispatch ${mode} preserves suppression or uncertain receipt without retry`, async () => {
    const f = fixture(), original = globalThis.fetch;
    f.mode(mode);
    globalThis.fetch = f.transport;
    try {
      await assert.rejects(() => dispatch(f.db, manualInput, f.transport));
      await assert.rejects(() => dispatch(f.db, manualInput, f.transport));
      assert.equal(f.posts(), 1);
      assert.equal(f.checks(), 0);
      if (mode === "21610") assert.ok(f.blocked());
      else assert.equal(f.receipt().state, "uncertain");
    } finally {
      globalThis.fetch = original;
    }
  });
}
Deno.test("wrong sender, purpose, agency and consent response fail closed", async () => {
  const f = fixture();
  await assert.rejects(() =>
    dispatch(f.db, { ...input, from: "+19095550199" }, f.transport)
  );
  await assert.rejects(() =>
    dispatch(f.db, { ...input, purpose: undefined }, f.transport)
  );
  for (
    const patch of [{ organization_id: id(8) }, { phone: "+19095559999" }, {
      purpose: "marketing",
    }, { checked_at: "2020-01-01" }]
  ) {
    await assert.rejects(() =>
      eligibility(p, input.to, "informational", async () =>
        Response.json({
          organization_id: org,
          profile_id: profile,
          phone: input.to,
          purpose: "informational",
          allowed: true,
          checked_at: new Date().toISOString(),
          evidence: [{ id: id(5) }],
          ...patch,
        }))
    );
  }
  assert.equal(f.posts(), 0);
});
Deno.test("STOP variants and OptOutType persist for unmatched contacts; HELP/START never clear", async () => {
  for (
    const word of [
      "STOP",
      "stopall",
      "unsubscribe",
      "cancel",
      "end",
      "quit",
      "revoke",
      "optout",
    ]
  ) assert.ok(isStop({ Body: word }));
  assert.ok(isStop({ OptOutType: "STOP", Body: "custom" }));
  assert.ok(!isStop({ OptOutType: "HELP", Body: "HELP" }));
  assert.ok(!isStop({ OptOutType: "START", Body: "START" }));
  const f = fixture();
  await recordInboundStop(f.db, org, {
    Body: "STOP",
    From: input.to,
    MessageSid: sid("SM"),
  });
  assert.ok(f.blocked());
  await recordInboundStop(f.db, org, { Body: "START", From: input.to });
  assert.ok(f.blocked());
  await assert.rejects(() =>
    inboundCredential(f.db, org, {
      AccountSid: sid("AC"),
      MessagingServiceSid: "MGwrong",
      MessageSid: sid("SM"),
    })
  );
  assert.equal(
    await inboundCredential(f.db, org, {
      AccountSid: sid("AC"),
      MessagingServiceSid: sid("MG"),
      MessageSid: sid("SM"),
    }),
    "synthetic-token",
  );
});

Deno.test("changed recipient access at final handoff blocks provider submission", async () => {
  const f = fixture(), original = globalThis.fetch;
  globalThis.fetch = f.transport;
  try {
    await assert.rejects(() =>
      dispatch(f.db, {
        ...input,
        verifyRecipient: async () => {
          throw Error("contact changed");
        },
      }, f.transport)
    );
    assert.equal(f.posts(), 0);
  } finally {
    globalThis.fetch = original;
  }
});
Deno.test("converted lead and a sender reassigned to personal cannot dispatch", async () => {
  const f = fixture(), original = globalThis.fetch;
  globalThis.fetch = f.transport;
  try {
    f.rows.clients = [{ id: id(7), organization_id: org, lead_id: id(6) }];
    await assert.rejects(
      () =>
        dispatch(
          f.db,
          { ...input, contactId: id(6), contactType: "lead" },
          f.transport,
        ),
      /converted client/,
    );
    assert.equal(f.posts(), 0);
    f.rows.phone_numbers[0].assignment_type = "personal";
    await assert.rejects(
      () => dispatch(f.db, input, f.transport),
      /approved texting/,
    );
    assert.equal(f.posts(), 0);
  } finally {
    globalThis.fetch = original;
  }
});

Deno.test("verified legacy agency STOP uses its account credential, preserves SMS suppression and rejects mismatched accounts", async () => {
  const f = fixture();
  f.rows.sms_agency_policies = [];
  const callback = { Body: "STOP", From: input.to, AccountSid: sid("AC"), MessageSid: sid("SM") };
  assert.equal(await inboundCredential(f.db, org, callback), "synthetic-token");
  await recordInboundStop(f.db, org, callback);
  assert.ok(f.blocked());
  await assert.rejects(() => inboundCredential(f.db, org, { ...callback, AccountSid: "AC" + "2".repeat(32) }));
});


Deno.test("a website permission route requires fresh, scoped affirmative evidence", async () => {
  const missing = {
    organization_id: p.organization_id, profile_id: p.uv_profile_id, phone: input.to, purpose: "informational",
    checked_at: new Date().toISOString(), allowed: false, reason: "no_grant", evidence: [],
  };
  const read = (patch: Record<string, unknown>) =>
    eligibility(p, input.to, "informational", async () => Response.json({ ...missing, ...patch }), "website");
  await assert.rejects(() => read({}), /requires website permission for informational/);
  await assert.rejects(() => read({ reason: "suppressed" }), /opted out/);
  for (const patch of [
    { reason: "not_permitted" }, { reason: "no_grant", evidence: [{ id: id(2) }] },
    { purpose: "marketing" }, { organization_id: id(8) }, { phone: "+12125550111" }, { profile_id: id(88) },
    { checked_at: "2020-01-01" }, { allowed: true }, { allowed: true, reason: "granted", evidence: [null] },
  ]) await assert.rejects(() => read(patch));
});
