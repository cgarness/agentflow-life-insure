// Run the same checks on a PR merge tree and on a local working tree.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

function run(command, args) {
  execFileSync(command, args, { stdio: "inherit" });
}

const slash = path => path.split(sep).join("/");
const files = dir => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => slash(join(entry.parentPath, entry.name)));
const tools = ["vite.config.ts", "vitest.config.ts", "tailwind.config.ts"];

export function verifyScope(config, required) {
  const file = resolve(config);
  const loaded = ts.readConfigFile(file, ts.sys.readFile);
  if (loaded.error) throw new Error(ts.flattenDiagnosticMessageText(loaded.error.messageText, "\n"));
  const project = ts.parseJsonConfigFileContent(loaded.config, ts.sys, dirname(file), {}, file);
  if (project.errors.length) throw new Error(ts.flattenDiagnosticMessageText(project.errors[0].messageText, "\n"));
  const included = new Set(project.fileNames.map(path => resolve(path)));
  if (!included.size || !required.length || project.options.noCheck) {
    throw new Error(config + " must check a nonempty project");
  }
  const missing = required.filter(path => !included.has(resolve(path)));
  if (missing.length) throw new Error(config + " omitted " + missing.join(", "));
  console.log(config, "covers", required.length, "required inputs");
}

function types() {
  verifyScope("tsconfig.app.json", files("src").filter(p => /\.[cm]?tsx?$/.test(p)));
  verifyScope("tsconfig.node.json", tools);
  for (const config of ["tsconfig.json", "tsconfig.app.json", "tsconfig.node.json"]) {
    console.log("Checking", config);
    run(process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit", "-p", config]);
  }
}

const functions = "supabase/functions";
const defaultMap = "e2e/automations-local/import-map.json";
const edgeCode = /\.[cm]?[jt]sx?$/;
const globalInputs = new Set(["supabase/config.toml", "deno.lock", defaultMap]);

// Follow local imports in reverse, including re-exports and deleted dependencies.
// Check the changed modules themselves even when no handler currently uses them.
export function edgeTargets(changed) {
  const paths = files(functions);
  const modules = paths.filter(path => edgeCode.test(path));
  const handlers = modules.filter(path => /^supabase\/functions\/[^/]+\/index\.ts$/.test(path));
  if (!handlers.length) throw new Error("No Edge handlers found");
  const affected = new Set(changed.filter(path => path.startsWith(functions + "/")));
  const all = changed.some(path => globalInputs.has(path)) ||
    [...affected].some(path => !edgeCode.test(path) || !existsSync(path));
  const targets = new Set([
    functions + "/_shared/systemEmail.ts",
    functions + "/recording-retention-purge/voicemail.ts",
  ].filter(path => existsSync(path)));
  if (all) handlers.forEach(path => targets.add(path));
  if (affected.size) {
    const parents = new Map();
    for (const path of modules) {
      if (affected.has(path)) targets.add(path);
      const imports = ts.preProcessFile(readFileSync(path, "utf8"), true, true).importedFiles;
      for (const { fileName } of imports) {
        if (!fileName.startsWith(".")) continue;
        const dependency = slash(join(dirname(path), fileName));
        if (!parents.has(dependency)) parents.set(dependency, []);
        parents.get(dependency).push(path);
      }
    }
    // Set iteration also visits entries added during traversal. Cycles terminate.
    for (const path of affected) {
      for (const parent of parents.get(path) ?? []) affected.add(parent);
    }
    for (const handler of handlers) {
      if (affected.has(handler)) targets.add(handler);
    }
  }
  if (!targets.size) throw new Error("No Edge checks selected");
  return [...targets].sort();
}

function changedFiles() {
  const base = process.env.RELEASE_BASE;
  if (base && !/^[a-f0-9]{40}$/.test(base)) throw new Error("Invalid release base SHA");
  if (process.env.GITHUB_ACTIONS && !base) throw new Error("Missing release base SHA");
  const git = args => execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);
  if (base === "0".repeat(40)) return git(["ls-files", "-z"]);
  const paths = git(["diff", "--name-only", "--no-renames", "-z", base || "HEAD", "--"]);
  return base ? paths : paths.concat(git(["ls-files", "--others", "--exclude-standard", "-z"]));
}

function edge() {
  const groups = new Map();
  for (const target of edgeTargets(changedFiles())) {
    const local = join(functions, target.split("/")[2], "deno.json");
    const map = existsSync(local) ? local : defaultMap;
    if (!groups.has(map)) groups.set(map, []);
    groups.get(map).push(target);
  }
  for (const [map, targets] of groups) {
    console.log("Checking Edge modules with", map, targets);
    run("deno", ["check", "--node-modules-dir=manual", "--no-lock", "--import-map=" + map, ...targets]);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "types") types();
  else if (process.argv[2] === "edge") edge();
  else throw new Error("Expected types or edge");
}
