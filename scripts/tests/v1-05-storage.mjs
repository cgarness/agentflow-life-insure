// Only the disposable Item 05 runner. Never log signed URLs, keys or response bodies.
import { execFileSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

const { AF05_STORAGE: origin, AF05_DIR: root, AF05_SECRET: secret } = process.env;
const stage = process.argv[2];
const id = n => "04000000-12ab-4abc-8def-" + String(n).padStart(12, "0");
const sha = value => createHash("sha256").update(value).digest("hex");
const org = id(1);
const day = org + "/20261231/";
const files = [
  ["call-recordings", day + "CA" + "1".repeat(32) + ".mp3", "audio/mpeg", id(61)],
  ["call-recordings", day + id(62) + ".webm", "audio/webm", id(62)],
  ["call-recordings", day + "CA" + "3".repeat(32) + ".mp3", "audio/mpeg", id(63)],
  ["voicemails", day + "RE" + "4".repeat(32) + ".mp3", "audio/mpeg", id(71)],
  ["template-attachments", org + "/attachment.pdf", "application/pdf", org],
  ["agency-group-resources", id(80) + "/practice.pdf", "application/pdf", id(80)],
  ["agency_materials", org + "/training.pdf", "application/pdf", org, true],
  ["company-branding", org + "/logo.png", "image/png", org, true],
  ["voicemail-assets", org + "/greeting.mp3", "audio/mpeg", org, true],
].map(([bucket, name, type, linked, isPublic = false], index) =>
  ({ index, bucket, name, type, linked, isPublic, organization: org }));

const key = f => f.bucket + "/" + f.name;
const local = f => root + "/af05-" + f.index + ".bin";
const manifest = root + "/af05-manifest.json";
let step = "isolation";
let status = 0;
const check = (ok, code = "check") => { if (!ok) throw Error(code); };

// Local fixture identities only, bound to actual auth.sessions in the test database.
function token(role, agency) {
  const iat = Math.floor(Date.now() / 1000);
  const claims = { role, iat, exp: iat + 300, iss: "supabase" };
  if (agency) Object.assign(claims, {
    aud: "authenticated", sub: id(10 + agency), email: "af04-" + agency + "@example.invalid",
    session_id: id((stage === "seed" ? 20 : 120) + agency),
    app_metadata: { organization_id: id(agency), role: "Agent" },
  });
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const base = encode({ alg: "HS256", typ: "JWT" }) + "." + encode(claims);
  return base + "." + createHmac("sha256", secret).update(base).digest("base64url");
}

async function request(path, actor, method = "GET", body, type = "application/json") {
  check(path.startsWith("/object/") && new URL(path, origin).origin === origin);
  status = 0;
  const response = await fetch(origin + path, {
    method, redirect: "error", signal: AbortSignal.timeout(15000),
    headers: {
      connection: "close", ...(body ? { "content-type": type } : {}),
      ...(actor ? { authorization: "Bearer " + actor, apikey: token("anon") } : {}),
    },
    body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  status = response.status;
  return response;
}

async function denied(response, write = false) {
  check([400, 403, 404].includes(response.status));
  const error = await response.json();
  const reason = write ? /row.level security|access denied|unauthorized|permission denied/i
    : /object not found|no such key|access denied|resource was not found/i;
  check([403, 404].includes(Number(error.statusCode)) && reason.test(error.message));
}

async function getBytes(response, f, expected) {
  check(response.ok && response.headers.get("content-type")?.split(";")[0] === f.type);
  const bytes = Buffer.from(await response.arrayBuffer());
  check(bytes.equals(expected));
  return bytes;
}

function tool(program, args, input) {
  return execFileSync(program, args, { input, timeout: 15000, stdio: "pipe", env: { PATH: process.env.PATH } });
}
const media = (args, input) => tool("ffmpeg", ["-nostdin", "-loglevel", "error", "-threads", "1", ...args], input);

// A real single-page PDF with valid xref offsets and recoverable text.
const label = f => "Agency practice file " + f.index;
function pdf(f) {
  const stream = "BT /F1 14 Tf 24 100 Td (" + label(f) + ") Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 150] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
  ];
  let doc = "%PDF-1.4\n";
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (const [i, value] of objects.entries()) {
    xref += String(doc.length).padStart(10, "0") + " 00000 n \n";
    doc += (i + 1) + " 0 obj\n" + value + "\nendobj\n";
  }
  return Buffer.from(doc + xref + "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + doc.length + "\n%%EOF\n");
}

function generate(f) {
  if (f.type === "application/pdf") return pdf(f);
  if (f.type === "image/png") return media(["-f", "lavfi", "-i", "color=c=blue:s=16x16",
    "-frames:v", "1", "-threads", "1", "-c:v", "png", "-f", "image2pipe", "pipe:1"]);
  const webm = f.type === "audio/webm";
  return media(["-f", "lavfi", "-i", "sine=frequency=" + (370 + 50 * f.index) + ":duration=0.5",
    "-c:a", webm ? "libopus" : "libmp3lame", "-f", webm ? "webm" : "mp3", "pipe:1"]);
}

function openContents(f, bytes) {
  if (f.type === "application/pdf") {
    check(tool("pdftotext", ["-", "-"], bytes).toString().trim() === label(f));
  } else if (f.type === "image/png") {
    check(media(["-i", "pipe:0", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"], bytes).length === 16 * 16 * 3);
  } else {
    const pcm = media(["-i", "pipe:0", "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1"], bytes);
    check(pcm.length >= 15000 && pcm.some(b => b !== 0));
  }
}

// Never derive an output path, owner, target URL or filename from unverified archive data.
function verify(rows, buffers) {
  check(rows.length === files.length && buffers.length === files.length, "inventory");
  for (const f of files) {
    const row = rows[f.index];
    const bytes = buffers[f.index];
    check(row && Object.keys(f).every(k => row[k] === f[k]), "mapping");
    check(Buffer.isBuffer(bytes) && bytes.length === row.size && row.size > 0, "missing");
    check(sha(bytes) === row.sha256 && row.version === "sha256:" + row.sha256, "digest");
  }
}

function load() {
  const expected = files.map(f => "af05-" + f.index + ".bin").sort();
  const present = readdirSync(root).filter(s => /^af05-.*\.bin$/.test(s)).sort();
  check(JSON.stringify(expected) === JSON.stringify(present));
  const rows = JSON.parse(readFileSync(manifest, "utf8"));
  const buffers = files.map(f => readFileSync(local(f)));
  verify(rows, buffers);
  return { rows, buffers };
}

function negativeControls(rows, buffers) {
  for (const code of ["missing", "digest", "mapping"]) {
    const copy = structuredClone(rows);
    const data = buffers.slice();
    if (code === "missing") data[4] = undefined;
    if (code === "digest") { data[1] = Buffer.from(data[1]); data[1][0] ^= 1; }
    if (code === "mapping") copy[0].organization = id(2);
    let caught;
    try { verify(copy, data); } catch (e) { caught = e.message; }
    check(caught === code);
  }
  console.log("PASS file verifier rejected missing PDF, changed WebM and wrong agency");
}

async function signed(f, actor, permitted, bytes, ttl = 60) {
  const prefix = "/object/sign/" + key(f);
  const r = await request(prefix, actor, "POST", { expiresIn: ttl });
  if (!permitted) return denied(r);
  check(r.ok);
  const { signedURL } = await r.json();
  check(signedURL.startsWith(prefix + "?token="));
  await getBytes(await request(signedURL), f, bytes);
  return signedURL;
}

async function run() {
  check(["seed", "restore", "final", "repeat"].includes(stage) && root === "/data" &&
    process.env.AF05_ISOLATED === "1" && secret?.length >= 32 &&
    /^http:\/\/af05-[a-z0-9-]+-storage:5000$/.test(origin) &&
    origin.startsWith("http://af05-" + (stage === "seed" ? "source" : "target") + "-"));
  const service = token("service_role");
  const owner = token("authenticated", 1);
  const other = token("authenticated", 2);
  step = "open artifacts";
  const seed = stage === "seed";
  const final = stage === "final" || stage === "repeat";
  const archive = seed ? null : load();
  if (stage === "restore") negativeControls(archive.rows, archive.buffers);
  const rows = [];
  // Reconcile the purge before testing any ordinary user on the target.
  const ordered = final ? [files[2], ...files.filter(f => f !== files[2])] : files;
  for (const f of ordered) {
    const path = key(f);
    const object = "/object/authenticated/" + path;
    step = "generate " + f.bucket;
    const bytes = seed ? generate(f) : archive.buffers[f.index];
    if (!final) {
      step = "upload " + f.index;
      const saved = await request("/object/" + path, service, "POST", bytes, f.type);
      check(saved.ok);
      await saved.arrayBuffer();
    }
    if (stage === "restore") {
      // Only the isolated restorer can verify bytes before replay. Never issue
      // a new user link to a removed recording or a former group member.
      step = "quarantined verification " + f.index;
      openContents(f, await getBytes(await request(object, service), f, bytes));
      continue;
    }
    if (final && f.linked === id(63)) {
      step = "apply media removal";
      const existing = await request(object, service);
      if (existing.ok) {
        check(stage === "final");
        await getBytes(existing, f, bytes);
        const removed = await request("/object/" + f.bucket, service, "DELETE", { prefixes: [f.name] });
        check(removed.ok && (await removed.json()).length === 1);
      } else {
        check(stage === "repeat");
        await denied(existing);
        console.log("PASS repeat purge already absent, no second delete");
      }
      await denied(await request(object, service));
      await denied(await request(object, owner));
      await signed(f, owner, false);
      continue;
    }
    step = "read " + f.index;
    const r = f.isPublic ? await request("/object/public/" + path) : await request(object, owner);
    const retrieved = await getBytes(r, f, bytes);
    if (seed) {
      const digest = sha(retrieved);
      rows.push({ ...f, version: "sha256:" + digest, size: retrieved.length, sha256: digest });
      writeFileSync(local(f), retrieved, { flag: "wx", mode: 0o600 });
    }
    step = "decode " + f.index;
    openContents(f, retrieved);
    if (f.isPublic) {
      step = "public write restriction " + f.index;
      await denied(await request("/object/" + f.bucket + "/" + org + "/other-" + f.name.split("/").at(-1),
        other, "POST", bytes, f.type), true);
      continue;
    }
    step = "agency separation " + f.index;
    const shared = f.linked === id(80) && !final;
    const second = await request(object, other);
    if (shared) await getBytes(second, f, bytes);
    else await denied(second);
    step = "signing " + f.index;
    await signed(f, owner, true, bytes, 60);
    await signed(f, other, shared, bytes, 60);
    if (stage === "final" && f.linked === id(80)) {
      step = "signed URL expiry";
      const link = await signed(f, owner, true, bytes, 3);
      await wait(5200);
      const expired = await request(link);
      check([400, 401, 403].includes(expired.status) && /expired|exp.*timestamp/i.test((await expired.json()).message));
      await getBytes(await request(object, owner), f, bytes);
    }
  }
  if (seed) {
    step = "archive comparison";
    writeFileSync(manifest, JSON.stringify(rows), { flag: "wx", mode: 0o600 });
    const frozen = load();
    for (const f of files) {
      await getBytes(await request("/object/authenticated/" + key(f), service), f, frozen.buffers[f.index]);
    }
  }
  console.log("PASS " + stage + " Storage across 7 buckets, " + (final ? 8 : 9) +
    " byte matches, decoded MP3/WebM, PDFs, PNG, " +
    (stage === "restore" ? "restorer only, no user links" : "authenticated scope and public write denials"));
  if (stage === "final") console.log("PASS revoked group membership, expired link and removed recording");
}

run().catch(() => {
  console.error("FAIL Storage check at " + step + " (last HTTP " + status + ")");
  process.exitCode = 1;
});
