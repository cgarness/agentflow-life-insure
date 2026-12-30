// Isolated intake process only. Never share the file or either key with a browser.
// A durable claim is never automatically retried after an ambiguous handoff.
import { DatabaseSync } from "node:sqlite";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";
import type { InventoryState } from "./routeInventory.ts";
import { type Delivery, parseFormBody } from "../../supabase/functions/_shared/sms/inboundRetention.ts";
import { UUID } from "../../supabase/functions/_shared/sms/wire.ts";

export type IntakeEvent = {
  organization_id: string;
  fingerprint: string;
  delivery: Delivery;
  sid: string;
  stop: boolean;
  from: string;
};
export type Ticket = Pick<IntakeEvent, "organization_id" | "fingerprint" | "delivery"> & {
  lease: string;
};
export type Evidence = {
  organization_id: string;
  checked_at: number;
  // Supplied by a trusted local reader after checking all instances under the
  // same pause, active revision and matching committed application receipts.
  inventoryComplete: boolean;
  committed: { fingerprint: string; stopApplied: boolean }[];
};
type Entry = {
  ref: string;
  fingerprint: string;
  state: string;
  stop: number;
  payload: string;
  created: number;
};
const hashPattern = /^[a-f0-9]{64}$/;

export class IntakeJournal {
  readonly #db: DatabaseSync;
  readonly #key: Buffer;
  readonly #index: Buffer;
  constructor(path: string, key: Uint8Array, create = false) {
    if (key.length !== 32 || !path.startsWith("/") || path.includes("\0")) {
      throw Error("Private journal required");
    }
    if (create) {
      const handle = Deno.openSync(path, { createNew: true, write: true, mode: 0o600 });
      handle.close();
    }
    const stat = Deno.lstatSync(path);
    if (!stat.isFile || stat.isSymlink || (stat.mode !== null && (stat.mode & 0o077))) {
      throw Error("Unsafe journal");
    }
    this.#key = createHmac("sha256", key).update("af09-envelope-v1").digest();
    this.#index = createHmac("sha256", key).update("af09-index-v1").digest();
    this.#db = new DatabaseSync(path);
    try {
      this.#db.exec("PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF;");
      if (create) {
        this.#transaction(() => {
          this.#db.exec(`
          CREATE TABLE identity (id TEXT PRIMARY KEY);
          CREATE TABLE events (
            ref TEXT PRIMARY KEY, organization_id TEXT NOT NULL, fingerprint TEXT UNIQUE NOT NULL,
            payload TEXT NOT NULL, stop INTEGER NOT NULL, created INTEGER NOT NULL,
            state TEXT NOT NULL CHECK(state IN ('pending','claimed','review','confirmed')),
            lease TEXT, expires INTEGER);
          CREATE INDEX due ON events(organization_id, state, stop, created);
          CREATE TABLE stops (organization_id TEXT, subject TEXT, PRIMARY KEY(organization_id,subject));
          CREATE TABLE conflicts (organization_id TEXT NOT NULL, fingerprint TEXT PRIMARY KEY,
            ref TEXT NOT NULL, stop INTEGER NOT NULL, payload TEXT NOT NULL, created INTEGER NOT NULL);
        `);
          this.#db.prepare("INSERT INTO identity VALUES (?)").run(this.#mac("identity", "v1"));
        });
      }
      if (
        this.#db.prepare("PRAGMA quick_check").get()?.quick_check !== "ok" ||
        this.#db.prepare("SELECT id FROM identity").get()?.id !== this.#mac("identity", "v1")
      ) {
        throw Error("Journal identity unavailable");
      }
      this.#db.exec("CREATE TABLE IF NOT EXISTS uncopied (fingerprint TEXT PRIMARY KEY)");
      // Only the private lab journal changes. Existing deliveries and receipts stay intact.
      this.#db.exec(
        "CREATE TABLE IF NOT EXISTS route_snapshot (singleton INTEGER PRIMARY KEY CHECK(singleton=1), box TEXT NOT NULL)",
      );
    } catch (e) {
      this.close();
      throw e;
    }
  }
  close() {
    this.#db.close();
    this.#key.fill(0);
    this.#index.fill(0);
  }
  #mac(...parts: string[]) {
    return createHmac("sha256", this.#index).update(JSON.stringify(parts)).digest("hex");
  }
  #transaction<T>(fn: () => T): T {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      this.#db.exec("COMMIT");
      return value;
    } catch (e) {
      this.#db.exec("ROLLBACK");
      throw e;
    }
  }
  // No provider token is stored here. Resolve it independently by trusted account.
  routes(): InventoryState | null {
    const row = this.#db.prepare("SELECT box FROM route_snapshot WHERE singleton=1").get();
    if (!row) return null;
    const bytes = Buffer.from(String(row.box), "base64");
    const aes = createDecipheriv("aes-256-gcm", this.#key, bytes.subarray(0, 12));
    aes.setAuthTag(bytes.subarray(12, 28));
    aes.setAAD(Buffer.from("agentflow-route-inventory-v1"));
    return JSON.parse(Buffer.concat([aes.update(bytes.subarray(28)), aes.final()]).toString("utf8"));
  }
  updateRoutes(update: (prior: InventoryState | null) => InventoryState) {
    this.#transaction(() => {
      const data = update(this.routes());
      const iv = randomBytes(12);
      const aes = createCipheriv("aes-256-gcm", this.#key, iv);
      aes.setAAD(Buffer.from("agentflow-route-inventory-v1"));
      const body = Buffer.concat([aes.update(JSON.stringify(data)), aes.final()]);
      this.#db.prepare("INSERT OR REPLACE INTO route_snapshot VALUES(1,?)")
        .run(Buffer.concat([iv, aes.getAuthTag(), body]).toString("base64"));
    });
  }
  #seal(event: IntakeEvent, ref: string) {
    const iv = randomBytes(12);
    const aes = createCipheriv("aes-256-gcm", this.#key, iv);
    aes.setAAD(
      Buffer.from(JSON.stringify([1, event.organization_id, ref, event.fingerprint, +event.stop])),
    );
    const body = Buffer.concat([aes.update(JSON.stringify(event.delivery)), aes.final()]);
    return Buffer.concat([iv, aes.getAuthTag(), body]).toString("base64");
  }
  #read(org: string, row: Entry): Delivery {
    const raw = Buffer.from(row.payload, "base64");
    const aes = createDecipheriv("aes-256-gcm", this.#key, raw.subarray(0, 12));
    aes.setAuthTag(raw.subarray(12, 28));
    aes.setAAD(Buffer.from(JSON.stringify([1, org, row.ref, row.fingerprint, row.stop])));
    return JSON.parse(Buffer.concat([aes.update(raw.subarray(28)), aes.final()]).toString("utf8"));
  }
  capture(event: IntakeEvent, missingCopy = false): "new" | "held" | "confirmed" | "conflict" {
    const { organization_id: org, sid, fingerprint, stop, from } = event;
    if (!UUID.test(org) || !hashPattern.test(fingerprint) || !/^SM[a-f0-9]{32}$/i.test(sid)) {
      throw Error("Invalid event");
    }
    const ref = this.#mac("sid", sid);
    const payload = this.#seal(event, ref);
    return this.#transaction(() => {
      if (missingCopy) {
        this.#db.prepare("INSERT OR IGNORE INTO uncopied VALUES (?)").run(fingerprint);
      }
      if (stop) {
        this.#db.prepare("INSERT OR IGNORE INTO stops VALUES (?,?)").run(
          org,
          this.#mac("stop", org, from),
        );
      }
      const prior = this.#db.prepare("SELECT organization_id,fingerprint,state FROM events WHERE ref=?")
        .get(
          ref,
        );
      if (prior) {
        if (prior.organization_id !== org || prior.fingerprint !== fingerprint) {
          this.#db.prepare("INSERT OR IGNORE INTO conflicts VALUES (?,?,?,?,?,?)")
            .run(org, fingerprint, ref, +stop, payload, Date.now());
          this.#db.prepare(
            "UPDATE events SET state='review',lease=NULL,expires=NULL WHERE ref=? AND organization_id=?",
          ).run(ref, org);
          return "conflict";
        }
        return prior.state === "confirmed" ? "confirmed" : "held";
      }
      this.#db.prepare("INSERT INTO events VALUES (?,?,?,?,?,?,'pending',NULL,NULL)")
        .run(ref, org, fingerprint, payload, +stop, Date.now());
      return "new";
    });
  }

  #unpack(row: Entry & { organization_id: string }): IntakeEvent {
    const org = row.organization_id;
    const delivery = this.#read(org, row);
    const { MessageSid: sid, From: from } = parseFormBody(delivery.raw);
    if (this.#mac("sid", sid) !== row.ref) throw Error("Archive record identity mismatch");
    return {
      organization_id: org,
      fingerprint: row.fingerprint,
      stop: row.stop === 1,
      delivery,
      sid,
      from,
    };
  }
  // Only retry a failed archive copy, never a provider call or writer handoff.
  // Reconstruct from existing ciphertext. No second copy of plaintext is stored.
  async backfill(copy: (event: IntakeEvent) => Promise<void>) {
    const rows = this.#db.prepare(`SELECT e.organization_id,e.ref,e.fingerprint,e.stop,e.payload
      FROM events e JOIN uncopied u USING(fingerprint)
      UNION ALL SELECT c.organization_id,c.ref,c.fingerprint,c.stop,c.payload
      FROM conflicts c JOIN uncopied u USING(fingerprint) ORDER BY stop DESC LIMIT 32`).all();
    for (const row of rows) {
      const event = this.#unpack(row as Entry & { organization_id: string });
      await copy(event);
      this.#db.prepare("DELETE FROM uncopied WHERE fingerprint=?").run(event.fingerprint);
    }
  }
  // The independent archive records an irreversible fence *before* forwarding
  // any attempt. Restoration can never turn an uncertain request into a retry.
  fence(org: string, fingerprint: string) {
    if (!UUID.test(org) || !hashPattern.test(fingerprint)) return false;
    return this.#db.prepare(
      "UPDATE events SET state='review' WHERE organization_id=? AND fingerprint=? AND state='pending' AND NOT EXISTS (SELECT 1 FROM conflicts WHERE organization_id=?)",
    ).run(org, fingerprint, org).changes === 1;
  }

  retained(org: string) {
    if (!UUID.test(org)) throw Error("Invalid archive scope");
    return this.#db.prepare(`SELECT fingerprint,stop FROM events WHERE organization_id=?
      UNION ALL SELECT fingerprint,stop FROM conflicts WHERE organization_id=? LIMIT 4097`)
      .all(org, org).map((r) => ({ fingerprint: String(r.fingerprint), stop: r.stop === 1 }));
  }

  // Offline restore to a brand new, independently keyed target. Do not copy
  // encryption keys, leases, grants or confirmation state into the new store.
  recoverTo(target: IntakeJournal) {
    const state = this.routes();
    if (!state || target.routes() || target.#db.prepare("SELECT 1 FROM events").get()) {
      throw Error("Expected an empty recovery target and a route checkpoint");
    }
    for (const table of ["events", "conflicts"]) {
      for (const record of this.#db.prepare("SELECT * FROM " + table + " ORDER BY rowid").iterate()) {
        const row = record as Entry & { organization_id: string };
        const org = row.organization_id;
        const result = target.capture(this.#unpack(row));
        if (
          table === "conflicts"
            ? result !== "conflict"
            : result !== "new" || (row.state !== "pending" && !target.fence(org, row.fingerprint))
        ) {
          throw Error("Incomplete recovery");
        }
      }
    }
    target.updateRoutes(() => ({ ...state, incomplete: true, seen: 0 }));
  }
  #expire(org: string) {
    this.#db.prepare(
      "UPDATE events SET state='review',lease=NULL,expires=NULL WHERE organization_id=? AND state='claimed' AND expires<=?",
    )
      .run(org, Date.now());
  }
  claim(org: string, authorize?: (delivery: Delivery) => boolean | "review"): Ticket | null {
    return this.#transaction(() => {
      this.#expire(org);
      if (this.#db.prepare("SELECT 1 FROM conflicts WHERE organization_id=?").get(org)) return null;
      // One writer per agency. A STOP whose outcome is unknown blocks ordinary handoffs.
      if (
        this.#db.prepare("SELECT 1 FROM events WHERE organization_id=? AND state='claimed'").get(org)
      ) {
        return null;
      }
      let held = !!this.#db.prepare("SELECT 1 FROM events WHERE organization_id=? AND state='review'")
        .get(
          org,
        );
      const waiting = this.#db.prepare(`SELECT * FROM events WHERE organization_id=? AND state='pending'
        ORDER BY stop DESC,created,rowid`);
      // A blocked entry must never prevent a later verified STOP from being recorded.
      for (const entry of waiting.iterate(org)) {
        const row = entry as Entry;
        if (!row.stop && held) return null;
        const lease = crypto.randomUUID();
        let delivery: Delivery;
        try {
          delivery = this.#read(org, row);
        } catch {
          this.#db.prepare("UPDATE events SET state='review' WHERE ref=?").run(row.ref);
          held = true;
          continue;
        }
        if (delivery.route || this.routes()) {
          if (!authorize) return null;
          const decision = delivery.route ? authorize(delivery) : "review";
          if (decision !== true) {
            if (decision === "review") {
              this.#db.prepare("UPDATE events SET state='review' WHERE ref=?").run(row.ref);
            }
            held = true;
            continue;
          }
        }
        this.#db.prepare("UPDATE events SET state='claimed',lease=?,expires=? WHERE ref=?")
          .run(lease, Date.now() + 30000, row.ref);
        return { organization_id: org, fingerprint: row.fingerprint, delivery, lease };
      }
      return null;
    });
  }
  finish(t: Ticket, matched: boolean) {
    const r = this.#db.prepare(`UPDATE events SET state=?,lease=NULL,expires=NULL
      WHERE organization_id=? AND fingerprint=? AND state='claimed' AND lease=? AND expires>?`)
      .run(matched ? "confirmed" : "review", t.organization_id, t.fingerprint, t.lease, Date.now());
    return r.changes === 1 && matched;
  }
  stillCommitted(org: string, fingerprint: string, proof: Evidence): boolean {
    if (
      proof.organization_id !== org || proof.inventoryComplete !== true ||
      !Number.isSafeInteger(proof.checked_at) || proof.checked_at > Date.now() ||
      Date.now() - proof.checked_at > 2000
    ) return false;
    const row = this.#db.prepare(
      "SELECT stop FROM events WHERE organization_id=? AND fingerprint=? AND state='confirmed'",
    )
      .get(org, fingerprint);
    return !!row &&
      proof.committed.some((v) => v.fingerprint === fingerprint && (!row.stop || v.stopApplied === true));
  }
  status(org: string) {
    return this.#transaction(() => {
      this.#expire(org);
      const summary = this.#db.prepare(
        `SELECT count(*) AS total,coalesce(sum(state='pending'),0) AS pending,
        coalesce(sum(state='claimed'),0) AS active,coalesce(sum(state='review'),0) AS review,
        coalesce(sum(state='confirmed'),0) AS confirmed, min(CASE WHEN state!='confirmed' THEN created END) AS oldest,
        (SELECT count(*) FROM stops WHERE organization_id=?) AS stops,
        (SELECT count(*) FROM conflicts WHERE organization_id=?) AS conflicts FROM events WHERE organization_id=?`,
      )
        .get(org, org, org)!;
      return {
        total: Number(summary.total),
        pending: Number(summary.pending),
        active: Number(summary.active),
        review: Number(summary.review),
        confirmed: Number(summary.confirmed),
        stops: Number(summary.stops),
        conflicts: Number(summary.conflicts),
        oldestAgeMs: summary.oldest == null ? 0 : Date.now() - Number(summary.oldest),
      };
    });
  }
  // A lost response may be resolved ONLY by independent, committed evidence.
  // Never repeat a write from the journal merely because a restore lost a row.
  reconcile(org: string, proof: Evidence, destination?: string): boolean {
    return this.#transaction(() => {
      this.#expire(org);
      if (
        proof.organization_id !== org || !Number.isSafeInteger(proof.checked_at) ||
        proof.checked_at > Date.now() || Date.now() - proof.checked_at > 2000 ||
        proof.inventoryComplete !== true ||
        this.#db.prepare("SELECT 1 FROM conflicts WHERE organization_id=?").get(org)
      ) return false;
      const rows = this.#db.prepare("SELECT fingerprint,state,stop FROM events WHERE organization_id=?")
        .all(
          org,
        );
      const observed = new Map(proof.committed.map((r) => [r.fingerprint, r.stopApplied]));
      if (observed.size !== proof.committed.length) return false;
      for (const row of rows) {
        if (row.state !== "review" && row.state !== "confirmed") continue;
        const id = String(row.fingerprint);
        if (!observed.has(id) || (row.stop && observed.get(id) !== true)) return false;
      }
      // Only a trusted recovery operator may resolve review. Admission is read-only.
      if (!destination) {
        this.#db.prepare(
          "UPDATE events SET state='confirmed' WHERE organization_id=? AND state='review'",
        )
          .run(org);
      }
      if (
        rows.length !== observed.size ||
        rows.some((r) => r.state !== "confirmed" && (destination || r.state !== "review"))
      ) return false;
      return !destination ||
        !this.#db.prepare("SELECT 1 FROM stops WHERE organization_id=? AND subject=?")
          .get(org, this.#mac("stop", org, destination));
    });
  }
}
