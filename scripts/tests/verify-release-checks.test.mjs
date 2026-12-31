import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { edgeTargets, verifyScope } from "../verify-release-checks.mjs";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "release-check-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return (name, content) => {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    return path;
  };
}

test("a successful empty root or a partial project cannot certify the app", t => {
  const put = fixture(t);
  const files = [put("src/main.ts", "export {};"), put("src/modal.test.tsx", "export {};")];
  const config = opts => put("tsconfig.json", JSON.stringify(opts));
  assert.throws(() => verifyScope(config({ files: [] }), files));
  assert.throws(() => verifyScope(config({ files: files.slice(0, 1) }), files), /modal.test.tsx/);
  assert.throws(() => verifyScope(config({ include: ["src"], compilerOptions: { noCheck: true } }), files));
  verifyScope(config({ include: ["src"] }), files);
});

test("a tooling config must include every required file", t => {
  const put = fixture(t);
  const files = ["vite", "vitest", "tailwind"].map(name => put(name + ".config.ts", "export {};"));
  const config = put("tsconfig.node.json", JSON.stringify({ files: files.slice(0, 2) }));
  assert.throws(() => verifyScope(config, files), /tailwind.config.ts/);
});

test("changed shared modules include their direct and indirect handlers", () => {
  const targets = edgeTargets(["supabase/functions/_shared/systemEmail.ts"]);
  for (const name of ["invite-user", "platform-admin-notify", "a2p-reconcile", "onboarding-email-worker"]) {
    assert.ok(targets.includes("supabase/functions/" + name + "/index.ts"), name);
  }
  assert.ok(!targets.includes("supabase/functions/recording-retention-purge/index.ts"));
});

test("a changed voicemail module selects its deployable entry point", () => {
  assert.ok(edgeTargets(["supabase/functions/recording-retention-purge/voicemail.ts"])
    .includes("supabase/functions/recording-retention-purge/index.ts"));
});

test("a removed dependency or changed config checks all handlers", () => {
  const all = edgeTargets(["supabase/config.toml"]);
  assert.ok(all.includes("supabase/functions/automation-organization-worker/index.ts"));
  assert.deepEqual(edgeTargets(["supabase/functions/_shared/gone.ts"]), all);
});
