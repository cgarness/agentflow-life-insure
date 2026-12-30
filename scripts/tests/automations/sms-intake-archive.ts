// Private, independent archive process. The intake process cannot read these
// files and the archive server never receives the receiver journal key.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { archiveClient } from "../../../services/sms-intake/archive.ts";

const key = () => randomBytes(32).toString("base64");
const host = "127.0.0.1";

export async function archiveFixture() {
  const folder = await Deno.makeTempDir({ dir: "/tmp", prefix: "sms-independent-" });
  await Deno.chmod(folder, 0o700);
  const reserved = Deno.listen({ hostname: host, port: 0 });
  const origin = "http://" + host + ":" + reserved.addr.port;
  reserved.close();
  const config = { key: key(), secret: key(), origin };
  const file = folder + "/archive.json";
  const write = (path: string, data: object) =>
    Deno.writeTextFile(path, JSON.stringify(data), { mode: 0o600 });
  const probe = archiveClient(origin, config.secret);
  let child: Deno.ChildProcess | undefined;
  const spawn = (flag: string, target?: string) => {
    assert(!child);
    const paths = folder + (target ? "," + target : "");
    return new Deno.Command(Deno.execPath(), {
      clearEnv: true,
      stdin: "null",
      stderr: "piped",
      stdout: "piped",
      args: [
        "run",
        "--cached-only",
        "--no-lock",
        "--node-modules-dir=manual",
        "--import-map=e2e/automations-local/import-map.json",
        "--allow-read=" + paths,
        "--allow-write=" + paths,
        ...(target ? [] : ["--allow-net=" + host]),
        "services/sms-intake/archive.ts",
        folder,
        flag,
        ...(target ? [target] : []),
      ],
    }).spawn();
  };
  async function start(init = false) {
    await write(file, config);
    child = spawn(init ? "--init" : "--serve");
    const until = performance.now() + 10000;
    for (;;) {
      try {
        await probe.verify(crypto.randomUUID(), []);
        return;
      } catch {
        if (performance.now() > until) throw Error("Archive startup failed");
        await new Promise((r) => setTimeout(r, 40));
      }
    }
  }
  async function stop(abrupt = false) {
    const running = child!;
    running.kill(abrupt ? "SIGKILL" : "SIGTERM");
    const output = await running.output();
    child = undefined;
    assert.equal(output.success, !abrupt);
    assert.equal(output.stdout.byteLength + output.stderr.byteLength, 0);
  }
  async function recover() {
    const started = performance.now();
    await stop(true);
    // Interrupt a synthetic writer between BEGIN and COMMIT. Recovery must
    // still authenticate every envelope and retain the prior attempt states.
    const interrupted = new DatabaseSync(folder + "/archive.db");
    try {
      interrupted.exec("BEGIN IMMEDIATE");
      const result = interrupted.prepare("UPDATE events SET payload='not-committed', state='review'")
        .run();
      assert(Number(result.changes) > 0);
    } finally {
      interrupted.close();
    }
    const data = await Deno.readFile(folder + "/archive.db");
    const raw = new TextDecoder().decode(data);
    for (
      const value of ["synthetic", "Body=STOP", "MessageSid", "not-committed", config.secret, config.key]
    ) {
      assert(!raw.includes(value));
    }
    await write(file, { ...config, key: key() });
    assert(!(await spawn("--serve").output()).success);
    await write(file, { origin, secret: config.secret });
    assert(!(await spawn("--serve").output()).success);
    await write(file, config);
    const target = await Deno.makeTempDir({ dir: "/tmp", prefix: "sms-recovered-" });
    try {
      await Deno.chmod(target, 0o700);
      const rotated = key();
      await write(target + "/restore.json", { key: rotated });
      const out = await spawn("--recover", target).output();
      assert(out.success, "Archive recovery failed");
      assert.equal(out.stdout.length + out.stderr.length, 0);
      const recovered = await Deno.readFile(target + "/recovered.db");
      await start();
      return { bytes: recovered, key: rotated, elapsed: Math.round(performance.now() - started) };
    } finally {
      await Deno.remove(target, { recursive: true });
    }
  }
  return {
    origin,
    secret: config.secret,
    start,
    stop,
    recover,
    async [Symbol.asyncDispose]() {
      if (child) {
        try {
          child.kill("SIGKILL");
        } catch { /* already exited */ }
        await child.status;
      }
      await Deno.remove(folder, { recursive: true });
    },
  };
}
