// Run against a fresh native PostgreSQL 17 test cluster with contrib installed.
// QUICK_CALL_TEST_ADMIN_URL=postgres://postgres@127.0.0.1:54322/postgres node scripts/sticky-numbers/prepare-quick-call-test-db.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const admin = new URL(process.env.QUICK_CALL_TEST_ADMIN_URL);
assert.equal(admin.hostname, '127.0.0.1');
assert.equal(admin.pathname, '/postgres');
assert.equal(admin.search, '');
const target = new URL(admin);
target.pathname = '/quick_call_candidate';

function run(url, statement, label) {
  const result = spawnSync(process.env.PSQL || 'psql', [
    url.href, '-XqAt', '--no-password', '-v', 'ON_ERROR_STOP=1',
  ], { input: statement, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(label + '\n' + result.stderr);
  return result.stdout.trim();
}

// Membership and default ACLs mirror the platform scaffold used by the sticky-number suite.
// Refuse an initialized Supabase cluster. Never drop an existing role or database.
assert.equal(run(admin, "SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','authenticator')", 'roles'), '0');
run(admin, `CREATE DATABASE quick_call_candidate ENCODING 'UTF8' TEMPLATE template0;
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE ROLE supabase_auth_admin NOLOGIN;
  CREATE ROLE authenticator LOGIN NOINHERIT;
  GRANT anon, authenticated, service_role TO authenticator;`, 'test database');
run(target, readFileSync(new URL('platform-bootstrap.sql', import.meta.url), 'utf8'), 'platform scaffold');
run(target, `CREATE TABLE auth.sessions(id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users(id),
  created_at timestamptz, not_after timestamptz);`, 'auth.sessions');

// These release operations target production-only rows. The local fixture starts empty.
// The scheduler in platform-bootstrap.sql stores inert metadata and cannot dispatch work.
const productionDataOperations = new Set([
  '20261008024220', '20261008033044', '20261008035004', '20261019005810', '20261024045812',
]);
const reportsTransitions = new Set(['20261105120020', '20261105120030', '20261105120040']);
const migrations = new URL('../../supabase/migrations/', import.meta.url);
const endVersion = '20261202044344';
for (const file of readdirSync(migrations).sort()) {
  const version = file.slice(0, 14);
  if (!file.endsWith('.sql') || version > endVersion || productionDataOperations.has(version)) continue;
  let sql = readFileSync(new URL(file, migrations), 'utf8');
  if (version === '20261019013824') {
    // Only the inert cron catalog entry is a dependency of later migrations.
    sql = sql.match(/PERFORM cron[.]schedule[\s\S]*?\$job\$\);/)[0].replace('PERFORM', 'SELECT');
  }
  if (reportsTransitions.has(version)) {
    run(target, readFileSync(new URL('../ops/reports_v3_disable.sql', migrations), 'utf8'), 'reports release transition');
  }
  sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS "?(pg_cron|pg_net|supabase_vault)"?[^;]*;/gi, '');
  run(target, /CREATE (UNIQUE )?INDEX CONCURRENTLY/i.test(sql) ? sql : 'BEGIN;\n' + sql + '\nCOMMIT;', file);
}
console.log('Prepared disposable quick_call_candidate with repository RLS, grants and agreement hook');
