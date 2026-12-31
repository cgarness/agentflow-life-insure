// Evidence only. This helper runs outside the checked-out candidate.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const baseline = {
  // File paths and (path, full name) multisets from PR #568's verified branch.json.
  // Repeated parameterized labels MUST remain separate assertions.
  paths: 'dc213b06c086dc82fed3c39e0ee9715d86531af7bbecb5f5ce5132917c5682d1',
  names: 'd01bc0957c1fc1a627e4e8ab27251e958ca320b1d29c2b1b053bfaac22f3d0db',
  UTC: [38, 'a614c48762711b655f1ed5fc9dea90e63b911d2543d8028259e4c0f37b9f9b0b'],
  'America/Los_Angeles': [8, 'ea8e1eb46942b5a95d7241d04ae66d5cd62e817af052ed3ee1fef1cf54ebf474'],
};
const digest = items => createHash('sha256').update(JSON.stringify([...items].sort())).digest('hex');

function verify(data, runtime, zone, root) {
  assert.ok(zone === 'UTC' || zone === 'America/Los_Angeles');
  assert.equal(runtime.finished, true);
  assert.equal(runtime.reason, 'passed');
  assert.deepEqual(runtime.errors, []);
  assert.equal(data.success, true);
  for (const field of ['numFailedTestSuites', 'numFailedTests', 'numTodoTests']) {
    assert.equal(data[field], 0, field);
  }
  if ('unhandledErrors' in data) assert.deepEqual(data.unhandledErrors, []);
  const paths = [], names = [], skips = [], empty = [];
  for (const suite of data.testResults) {
    const file = relative(root, resolve(suite.name));
    assert.ok(file.startsWith('src/'), file);
    assert.equal(suite.status, 'passed', file);
    paths.push(file);
    if (suite.assertionResults.length === 0) empty.push(file);
    for (const test of suite.assertionResults) {
      const key = JSON.stringify([file, test.fullName]);
      assert.ok(test.status === 'passed' || test.status === 'skipped', key);
      names.push(key);
      if (test.status === 'skipped') skips.push(key);
    }
  }
  assert.deepEqual(empty, ['src/lib/commission/__tests__/privateAcceptance.test.ts']);
  assert.equal(paths.length, 549);
  assert.equal(digest(paths), baseline.paths, 'test file inventory changed');
  assert.equal(names.length, 8138);
  assert.equal(digest(names), baseline.names, 'test names or multiplicity changed');
  assert.equal(data.numTotalTests, names.length);
  assert.equal(data.numPendingTests, skips.length);
  assert.equal(data.numPassedTests, names.length - skips.length);
  assert.equal(skips.length, baseline[zone][0], 'unexpected skip count');
  assert.equal(digest(skips), baseline[zone][1], 'unexpected skipped tests');
  return {zone, files: paths.length, passed: data.numPassedTests, skipped: skips.length,
    privateCasesCollected: 0, failed: 0, unhandled: 0};
}

// Verify the failure paths with disposable copies, never by modifying source tests.
function controls(data, runtime, zone, root) {
  const check = (report, status = runtime) => verify(report, status, zone, root);
  assert.throws(() => check({...data, numFailedTestSuites: 1}));
  assert.throws(() => check({...data, numFailedTests: 1}));
  assert.throws(() => check(data, {...runtime, errors: [{name: 'synthetic'}]}));
  assert.throws(() => check(data, {...runtime, finished: false}));
  assert.throws(() => check({...data, testResults: data.testResults.slice(1)}));
  const altered = structuredClone(data);
  const cases = altered.testResults.flatMap(x => x.assertionResults);
  const skip = cases.find(x => x.status === 'skipped');
  const pass = cases.find(x => x.status === 'passed');
  skip.status = 'passed';
  pass.status = 'skipped';
  assert.throws(() => check(altered));
}
const [report, runtime, zone, root = process.cwd()] = process.argv.slice(2);
const load = path => JSON.parse(readFileSync(path, 'utf8'));
const result = load(report), status = load(runtime);
const summary = verify(result, status, zone, root);
controls(result, status, zone, root);
console.log(JSON.stringify({...summary, negativeControls: 6}));
