// Private, independent receiver. Readers must supply a coordinated inventory of
// ALL managed phone numbers and the actual provider settings, never client input.
import type { IntakeJournal } from "./journal.ts";
import {
  type Delivery,
  intakeUrl,
  parseFormBody,
} from "../../supabase/functions/_shared/sms/inboundRetention.ts";
import { type Change, validChange } from "../../supabase/functions/_shared/sms/numberProtection.ts";
import { digest, UUID } from "../../supabase/functions/_shared/sms/wire.ts";

type NumberIdentity = {
  line: string;
  account: string;
  phoneSid: string;
  service: string | null;
  sms: boolean;
};
export type Assignment = NumberIdentity & {
  organization_id: string;
  // A durable acquisition receipt identifies an ownership period. A simple
  // suspension/reactivation retains it. Release and subsequent purchase do not.
  period: string;
  active: boolean;
  purchase?: string;
};
export type Observed = NumberIdentity & {
  callback: string;
  method: string;
  useNumber?: boolean;
  inbound?: string;
  inboundMethod?: string;
};
export type Page<T> = {
  revision: number;
  observedAt: number;
  total: number;
  rows: T[];
  next: string | null;
};
type Reader<T> = (cursor: string | null) => Promise<Page<T>>;
export type InventorySource = {
  agencies: Reader<Assignment>;
  provider: Reader<Observed>;
  // Credentials come from a separate, trusted local resolver. Never persist a token.
  token: (account: string) => string | undefined;
  // Optional authoritative operation ledger. A timeout or missing receipt is
  // never evidence of cancellation. Require the exact terminal no-write result.
  noWrite?: (change: Change, revision: number) => boolean;
  // SMS-only adapter for an externally added or reactivated line. Before writing,
  // compare the expected ownership and revision again. Never purchase or change voice.
  install?: (expected: Assignment, callback: string, revision: number) => Promise<void>;
};
type Slot = {
  binding: Assignment;
  epoch: string;
  verified: boolean;
  retired: boolean;
  ambiguous: boolean;
};
type Pending = { change: Change; epoch: string; revision: number };
export type InventoryState = {
  callback: string;
  revision: number;
  signature: string;
  seen: number;
  incomplete: boolean;
  slots: Slot[];
  pending: Pending[];
  held: string[];
  nonces: Record<string, number>;
  attempted: string[];
};
const age = 30000;
const current = (t: number) => Number.isSafeInteger(t) && t <= Date.now() && Date.now() - t <= age;
const error = () => new Error("Complete independent SMS inventory required");
const id = (x: NumberIdentity) =>
  typeof x.line === "string" && /^\+[1-9]\d{6,14}$/.test(x.line) &&
  typeof x.account === "string" && /^AC[0-9a-f]{32}$/i.test(x.account) &&
  typeof x.phoneSid === "string" && /^PN[0-9a-f]{32}$/i.test(x.phoneSid) &&
  (x.service === null || typeof x.service === "string" && /^MG[0-9a-f]{32}$/i.test(x.service)) &&
  typeof x.sms === "boolean";
const match = (a: NumberIdentity, p: NumberIdentity) =>
  a.line === p.line && a.account === p.account && a.phoneSid === p.phoneSid;
const same = (a: Assignment, b: Assignment) =>
  match(a, b) && a.organization_id === b.organization_id && a.period === b.period;
const effective = (p: Observed, url: string) =>
  p.callback === url && p.method === "POST" &&
  (p.service === null || p.useNumber === true ||
    p.useNumber === false && p.inbound === url && p.inboundMethod === "POST");
const confirms = (a: Assignment, c: Change) =>
  a.active && a.sms && a.organization_id === c.organization_id &&
  a.line === c.line && a.account === c.account && (!c.phoneSid || a.phoneSid === c.phoneSid) &&
  (c.kind !== "purchase" || a.purchase === c.operation) &&
  (c.kind !== "attachment" || a.service === c.service);

async function collect<T extends NumberIdentity>(read: Reader<T>) {
  const rows: T[] = [], cursors = new Set<string>(), numbers = new Set<string>(), sids = new Set<string>();
  let cursor: string | null = null, revision = -1, total = -1, observedAt = Date.now();
  do {
    const page: Page<T> = await read(cursor);
    if (
      !Number.isSafeInteger(page.revision) || page.revision < 1 || !current(page.observedAt) ||
      !Number.isSafeInteger(page.total) || page.total < 0 || !Array.isArray(page.rows) ||
      (revision !== -1 && (page.revision !== revision || page.total !== total))
    ) throw error();
    revision = page.revision;
    total = page.total;
    observedAt = Math.min(observedAt, page.observedAt);
    for (const row of page.rows) {
      if (!id(row) || numbers.has(row.line) || sids.has(row.phoneSid)) throw error();
      rows.push(row);
      numbers.add(row.line);
      sids.add(row.phoneSid);
    }
    cursor = page.next;
    if (cursor !== null) {
      if (
        typeof cursor !== "string" || !cursor || cursors.has(cursor) || !page.rows.length ||
        rows.length >= total
      ) throw error();
      cursors.add(cursor);
    }
  } while (cursor !== null);
  if (rows.length !== total || !current(observedAt)) throw error();
  return { revision, observedAt, rows: rows.sort((x, y) => x.line.localeCompare(y.line)) };
}

export class RouteInventory {
  #timer?: ReturnType<typeof setInterval>;
  #working = false;
  #ready = false;
  readonly callback: string;
  constructor(readonly journal: IntakeJournal, callback: string, private source: InventorySource) {
    this.callback = intakeUrl(callback);
    const state = journal.routes();
    if (state && state.callback !== callback) throw error();
  }
  async start(interval = 10000) {
    if (this.#timer !== undefined || !Number.isInteger(interval) || interval < 100 || interval >= age) {
      throw error();
    }
    this.#timer = setInterval(() => {
      if (!this.#working) void this.refresh().catch(() => {});
    }, interval);
    await this.refresh();
  }
  stop() {
    clearInterval(this.#timer);
    this.#timer = undefined;
    this.#ready = false;
  }
  // Both readers must describe the same point in time. Failed reads retain
  // encrypted capture bindings but never qualify as a fresh sending decision.
  async refresh(maintenance = true) {
    if (this.#working) throw error();
    this.#working = true;
    try {
      let fixes = await this.#read();
      if (maintenance && this.source.install && fixes.length) {
        // The first install may change the provider revision for every line.
        // Limit each sweep to its original work and reload before selecting the next.
        const queue = fixes.map((r) => r.line);
        for (const line of queue) {
          const binding = fixes.find((r) => r.line === line);
          if (!binding) continue;
          let revision = 0;
          this.journal.updateRoutes((s) => {
            if (!s || s.incomplete || !current(s.seen)) throw error();
            const slot = s.slots.find((v) => same(v.binding, binding));
            if (
              !slot || slot.retired || slot.ambiguous || slot.verified || s.pending.some((p) =>
                p.change.line === binding.line
              ) ||
              s.attempted.includes(slot.epoch)
            ) return s;
            // Durable one-attempt fence before the external adapter, including a lost response.
            s.attempted.push(slot.epoch);
            revision = s.revision;
            return s;
          });
          if (revision) {
            try {
              await this.source.install(binding, this.callback, revision);
            } catch { /* Read back even after a timeout. */ }
            fixes = await this.#read();
          }
        }
      }
      this.#ready = true;
    } catch (e) {
      this.#ready = false;
      if (this.journal.routes()) this.journal.updateRoutes((s) => ({ ...s!, incomplete: true }));
      throw e;
    } finally {
      this.#working = false;
    }
  }
  async #read() {
    const [agency, provider] = await Promise.all([
      collect(this.source.agencies),
      collect(this.source.provider),
    ]);
    const { revision } = agency, seen = Math.min(agency.observedAt, provider.observedAt);
    if (provider.revision !== revision || !current(seen)) throw error();
    const byNumber = new Map(provider.rows.map((p) => [p.line, p]));
    const signature = await digest(JSON.stringify([agency.rows, provider.rows]));
    const fixes: Assignment[] = [];
    this.journal.updateRoutes((prior) => {
      if (
        prior && (prior.callback !== this.callback || revision < prior.revision || seen < prior.seen ||
          (revision === prior.revision && prior.signature !== signature))
      ) throw error();
      const held = new Set<string>();
      const slots: Slot[] = [];
      let pending = (prior?.pending ?? []).filter((p) =>
        !(revision > p.revision &&
          this.source.noWrite?.(p.change, revision) === true)
      );
      const old = new Map(prior?.slots.map((s) => [s.binding.line, s]));
      for (const a of agency.rows) {
        if (
          typeof a.organization_id !== "string" || !UUID.test(a.organization_id) ||
          a.organization_id.toLowerCase() !== a.organization_id || !UUID.test(a.period) ||
          typeof a.active !== "boolean"
        ) throw error();
        const prev = old.get(a.line), observed = byNumber.get(a.line);
        const request = pending.find((p) => p.change.line === a.line);
        const transfer = request?.change.kind === "repair" && confirms(a, request.change) && prev &&
          prev.binding.period === a.period && prev.binding.phoneSid === a.phoneSid &&
          prev.binding.organization_id === a.organization_id;
        const continuous = prev && (same(prev.binding, a) || transfer);
        // A callback does not carry its acquisition date. Do not assign a late
        // signed delivery to a new owner merely because their number matches.
        const ambiguous = !!(prev && (!continuous || prev.ambiguous)) || !!(request &&
          (request.change.organization_id !== a.organization_id ||
            request.change.kind === "purchase" && !confirms(a, request.change)));
        const epoch = continuous
          ? prev.epoch
          : request && confirms(a, request.change)
          ? request.epoch
          : crypto.randomUUID();
        const retired = !a.active || !a.sms;
        const bound = !!observed && match(a, observed) && observed.sms === a.sms &&
          observed.service === a.service;
        const verified = !retired && !ambiguous && bound && effective(observed!, this.callback) &&
          !!this.token(a.account);
        if (!retired && !verified) held.add(a.organization_id);
        if (
          !retired && !ambiguous && bound && !effective(observed!, this.callback) && this.token(a.account) &&
          (!observed!.service || observed!.useNumber === true ||
            (observed!.useNumber === false && observed!.inbound === this.callback &&
              observed!.inboundMethod === "POST"))
        ) fixes.push(a);
        if (observed && observed.sms && (!bound || retired)) held.add(a.organization_id);
        const voiceOnly = bound && !a.sms && observed?.sms === false;
        if (
          (verified || voiceOnly) && request && revision > request.revision &&
          confirms({ ...a, sms: true }, request.change) &&
          (request.change.kind === "purchase" || request.change.kind === "attachment")
        ) {
          pending = pending.filter((p) => p !== request);
        }
        slots.push({ binding: a, epoch, verified, ambiguous, retired });
        byNumber.delete(a.line);
        old.delete(a.line);
      }
      for (const item of old.values()) slots.push({ ...item, retired: true, verified: false });
      // Unattributed provider lines must never be adopted by E.164. A reserved
      // purchase already has an agency hold, even before its DB receipt exists.
      for (const p of byNumber.values()) {
        if (!p.sms) continue;
        const request = pending.find((v) =>
          v.change.kind === "purchase" && v.change.line === p.line && v.change.account === p.account
        );
        if (!request) {
          for (const s of slots) if (s.binding.account === p.account) held.add(s.binding.organization_id);
        }
      }
      for (const p of pending) held.add(p.change.organization_id);
      return {
        callback: this.callback,
        revision,
        signature,
        seen,
        incomplete: false,
        slots,
        pending,
        held: [...held],
        nonces: prior?.nonces ?? {},
        attempted: (prior?.attempted ?? []).filter((id) => slots.some((s) => s.epoch === id && !s.verified)),
      };
    });
    return fixes;
  }
  token(account: string) {
    const t = this.source.token(account);
    return typeof t === "string" && t.length >= 16 ? t : undefined;
  }
  #usable(s: InventoryState | null): s is InventoryState {
    return !!s && this.#ready && !this.#working && !s.incomplete && s.callback === this.callback &&
      current(s.seen);
  }
  async control(action: "prepare" | "confirm", c: Change, nonce: string) {
    if (!validChange(c, action) || !UUID.test(nonce) || !this.token(c.account)) throw error();
    await this.refresh(false);
    this.journal.updateRoutes((s) => {
      if (!this.#usable(s) || s.nonces[nonce]) throw error();
      const now = Date.now();
      for (const key in s.nonces) if (s.nonces[key] < now - 125000) delete s.nonces[key];
      s.nonces[nonce] = now;
      const slot = s.slots.find((v) => v.binding.line === c.line);
      const before = slot?.binding;
      const existing = s.pending.find((p) => p.change.line === c.line);
      if (existing) {
        const old = existing.change;
        if (
          old.operation !== c.operation || old.kind !== c.kind || old.account !== c.account ||
          old.organization_id !== c.organization_id || old.service !== c.service ||
          (old.phoneSid && old.phoneSid !== c.phoneSid)
        ) throw error();
      }
      if (action === "confirm") {
        if (!slot?.verified || !confirms(slot.binding, c)) throw error();
        s.pending = s.pending.filter((p) => p !== existing);
        // Re-evaluate all holds against an independent read before resuming.
      } else {
        if (c.kind === "purchase") {
          if (slot) throw error();
        } else if (
          !before || slot?.ambiguous || slot?.retired || before.organization_id !== c.organization_id ||
          before.phoneSid !== c.phoneSid || before.account !== c.account && c.kind !== "repair"
        ) throw error();
        if (!existing) {
          s.pending.push({ change: c, epoch: slot?.epoch ?? crypto.randomUUID(), revision: s.revision });
        }
        if (!s.held.includes(c.organization_id)) s.held.push(c.organization_id);
      }
      return s;
    });
    if (action === "confirm") {
      await this.refresh(false);
      const state = this.journal.routes();
      if (
        !this.#usable(state) || !state.slots.some((v) => v.verified && confirms(v.binding, c)) ||
        state.pending.some((v) => v.change.line === c.line)
      ) throw error();
    }
  }
  // During setup, also accept authenticated callbacks on the authorized future
  // binding. Until the independent readback completes they can only be retained.
  capture(line: string, account: string, service: string | null) {
    const s = this.journal.routes();
    if (!s || s.callback !== this.callback) return;
    const slot = s.slots.find((v) => v.binding.line === line);
    const pending = s.pending.find((p) => p.change.line === line);
    const c = pending?.change;
    if (slot?.retired) return;
    if (
      pending && c && c.account === account &&
      (c.kind === "attachment" || c.kind === "purchase"
        ? c.service === service
        : slot?.binding.service === service)
    ) {
      return {
        organization_id: c.organization_id,
        period: pending.epoch,
        phoneSid: c.phoneSid,
        verified: false,
      };
    }
    if (slot && slot.binding.account === account && slot.binding.service === service) {
      return {
        organization_id: slot.binding.organization_id,
        period: slot.epoch,
        phoneSid: slot.binding.phoneSid,
        verified: this.#usable(s) && !pending && slot.verified,
      };
    }
  }
  permits(org: string, line: string, account: string, service: string | null) {
    const s = this.journal.routes();
    return this.#usable(s) && !s.held.includes(org) && !!this.token(account) &&
      s.slots.some((v) =>
        v.verified && v.binding.line === line && v.binding.account === account &&
        v.binding.organization_id === org && v.binding.service === service
      );
  }
  disposition(org: string, delivery: Delivery): boolean | "review" {
    if (this.authorize(org, delivery)) return true;
    const s = this.journal.routes();
    if (!delivery.route || !this.#usable(s)) return false;
    const f = parseFormBody(delivery.raw);
    const slot = s.slots.find((r) => r.binding.line === f.To);
    // A verified service or ownership change cannot authenticate an earlier
    // event under the new binding. Preserve the original for reconciliation.
    if (s.pending.some((p) => p.change.line === f.To)) return false;
    return !slot || slot.retired || slot.ambiguous || slot.epoch !== delivery.route.period ||
        slot.binding.account !== f.AccountSid || slot.binding.service !== (f.MessagingServiceSid ?? null) ||
        slot.binding.organization_id !== org
      ? "review"
      : false;
  }
  authorize(org: string, delivery: Delivery) {
    if (!delivery.route || delivery.url !== this.callback) return false;
    const f = parseFormBody(delivery.raw);
    const route = this.capture(f.To, f.AccountSid, f.MessagingServiceSid ?? null);
    if (
      !route?.verified || !route.phoneSid || route.organization_id !== org ||
      route.period !== delivery.route.period ||
      delivery.route.phoneSid !== null && delivery.route.phoneSid !== route.phoneSid
    ) return false;
    // Supply the independently verified, durably recorded number ID on relay,
    // even for a reply captured before the purchase response arrived.
    delivery.route.phoneSid = route.phoneSid;
    return true;
  }
}
