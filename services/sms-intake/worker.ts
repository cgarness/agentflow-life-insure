// One supervisor per private loopback journal. Keep capture available while
// upstream readers are down. Never infer a recovery grant from a healthy port.
import type { Evidence, IntakeJournal } from "./journal.ts";
import type { CaptureProof } from "./sources.ts";
import { reconcileOne } from "./reconcile.ts";
import type { InventoryState, RouteInventory } from "./routeInventory.ts";
import { relayPath } from "../../supabase/functions/_shared/sms/inboundRetention.ts";
import type { archiveClient } from "./archive.ts";

type Options = {
  archive: ReturnType<typeof archiveClient>;
  authorize: (boot: string, state: InventoryState) => Promise<void>;
  intervalMs: number;
  primary: string;
  secret: string;
  permitted: (boot: string, revision: number) => boolean;
  eventOwners: () => string[];
  readEvidence: (organization: string, revision: number) => Promise<Evidence>;
  readCaptures: (organization: string, revision: number) => Promise<CaptureProof>;
  localCaptures: (organization: string) => CaptureProof["captures"];
};

export class RecoveryWorker {
  readonly boot = crypto.randomUUID();
  #timer?: ReturnType<typeof setTimeout>;
  #tail = Promise.resolve();
  #ready = false;
  #stopping = false;
  #busy = false;
  #errors = 0;
  #mismatches = 0;
  constructor(
    readonly journal: IntakeJournal,
    readonly inventory: RouteInventory,
    private options: Options,
  ) {}

  // Only route changes and writer operations are serialized. Incoming signed
  // deliveries can always enter the journal while a prior request is in flight.
  exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#tail.then(operation);
    this.#tail = result.then(() => {}, () => {});
    return result;
  }

  #current(state: InventoryState | null): state is InventoryState {
    if (!state || !this.#ready || this.#stopping || state.incomplete) return false;
    const age = Date.now() - state.seen;
    return age >= 0 && age <= 30000;
  }

  #enabled(state: InventoryState | null): state is InventoryState {
    return this.#current(state) && this.options.permitted(this.boot, state.revision);
  }

  #valid(revision: number, proof: Evidence) {
    const state = this.journal.routes();
    const age = Date.now() - proof.checked_at;
    return this.#enabled(state) && revision === state.revision && proof.inventoryComplete &&
      age >= 0 && age <= 2000;
  }

  async evidence(org: string): Promise<Evidence> {
    const state = this.journal.routes();
    if (this.#enabled(state)) {
      try {
        const rows = this.options.localCaptures(org);
        const [archived, proof, witness] = await Promise.all([
          this.options.archive.verify(org, rows),
          this.options.readEvidence(org, state.revision),
          this.options.readCaptures(org, state.revision),
        ]);
        // Compare identities and STOP flags even if local and primary counts
        // agree. Keep the older timestamp as the deadline for the handoff.

        const local = new Map(rows.map((row) => [row.fingerprint, row.stop]));
        const combined = {
          ...proof,
          checked_at: Math.min(archived, proof.checked_at, witness.checked_at),
        };
        if (
          JSON.stringify(rows) === JSON.stringify(this.options.localCaptures(org)) &&
          proof.organization_id === org && witness.organization_id === org &&
          witness.revision === state.revision && witness.inventoryComplete &&
          rows.length === local.size && local.size === witness.captures.length &&
          witness.captures.every((row) => local.get(row.fingerprint) === row.stop) &&
          this.#valid(state.revision, combined)
        ) return combined;
        this.#mismatches++;
      } catch {
        // Reader unavailability is recoverable. Do not pass a rejected promise
        // to the receiver, which reserves that failure for durability errors.
        this.#errors++;
      }
    }
    return { organization_id: org, checked_at: 0, inventoryComplete: false, committed: [] };
  }

  async #recover(org: string) {
    const state = this.journal.routes();
    if (!this.#enabled(state)) return;
    const proof = await this.evidence(org);
    if (!this.#valid(state.revision, proof)) return;
    let status = this.journal.status(org);
    if (status.active || status.conflicts) return;
    // Only the primary's own matching receipts can settle an ambiguous write.
    // A pending row in an old backup may already be committed upstream.
    if (status.review && proof.committed.length === status.confirmed + status.review) {
      this.journal.reconcile(org, proof);
      status = this.journal.status(org);
    }
    if (
      !status.pending || proof.committed.length !== status.confirmed ||
      !proof.committed.every((row) => this.journal.stillCommitted(org, row.fingerprint, proof)) ||
      !this.#valid(state.revision, proof)
    ) return;
    // claim() gives STOP priority and holds ordinary work behind a review.
    await reconcileOne(this.journal, org, {
      inventory: this.inventory,
      target: this.options.primary + relayPath,
      callback: this.inventory.callback,
      secret: this.options.secret,
      fence: this.options.archive.fence,
      transport: (request) => {
        if (!this.#valid(state.revision, proof)) throw Error("Paused before handoff");
        return fetch(request);
      },
    });
  }

  async captured(org: string) {
    if (this.#busy || !this.#enabled(this.journal.routes())) return;
    await this.exclusive(() => this.#recover(org));
  }

  async #sweep() {
    this.#busy = true;
    try {
      await this.inventory.refresh();
      const current = this.journal.routes()!;
      await this.options.archive.checkpoint(current);
      await this.journal.backfill(this.options.archive.capture);
      await this.options.authorize(this.boot, current);
      this.#ready = true;
      if (!this.#enabled(this.journal.routes())) return;
      for (const org of this.options.eventOwners()) {
        if (this.#stopping) break;
        const status = this.journal.status(org);
        if (status.pending || status.review) await this.#recover(org);
      }
    } catch {
      this.#ready = false;
      this.#errors++;
    } finally {
      this.#busy = false;
    }
  }

  async start() {
    await this.exclusive(() => this.#sweep());
    if (!this.#stopping) {
      this.#timer = setTimeout(() => void this.start(), this.options.intervalMs);
    }
  }

  async stop() {
    this.#stopping = true;
    clearTimeout(this.#timer);
    await this.#tail;
    this.inventory.stop();
  }

  health() {
    const state = this.journal.routes();
    const totals = { pending: 0, active: 0, review: 0, confirmed: 0, stops: 0, conflicts: 0 };
    let oldestAgeMs = 0;
    for (const org of this.options.eventOwners()) {
      const status = this.journal.status(org);
      for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += status[key];
      oldestAgeMs = Math.max(oldestAgeMs, status.oldestAgeMs);
    }
    return {
      boot: this.boot,
      revision: state?.revision ?? 0,
      paused: !this.#enabled(state),
      inventoryReady: this.#current(state),
      verified: this.#current(state) ? state.slots.filter((s) => s.verified).length : 0,
      held: state?.held.length ?? 0,
      errors: this.#errors,
      evidenceHolds: this.#mismatches,
      oldestAgeMs,
      ...totals,
    };
  }
}
