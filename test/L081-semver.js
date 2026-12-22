// L081-semver: semver.is_valid and semver.compare through rego().

import assert from 'node:assert/strict';
import test from 'node:test';
import { rego } from '../src/index.js';

const value = (query) => JSON.parse(rego({ modules: [], query })).map((row) => row.bindings.x);

test('is_valid accepts strict SemVer and rejects the rest', () => {
  for (const v of ['0.0.0', '1.2.3', '1.2.3-alpha.1', '1.2.3-0a', '1.2.3+01', '1.2.3-rc-1+build.01']) {
    assert.deepEqual(value(`x := semver.is_valid(${JSON.stringify(v)})`), [true], v);
  }
  for (const v of ['1', '1.2', 'v1.2.3', '01.2.3', '1.02.3', '1.2.3-01', '1.2.3-', '1.2.3+', '1.2.3-alpha..1', ' 1.2.3']) {
    assert.deepEqual(value(`x := semver.is_valid(${JSON.stringify(v)})`), [false], v);
  }
  assert.deepEqual(value('x := semver.is_valid(1)'), [false]);
});

test('compare follows SemVer precedence, build metadata ignored', () => {
  const order = [
    '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta',
    '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0',
  ];
  for (let i = 0; i + 1 < order.length; i += 1) {
    assert.deepEqual(value(`x := semver.compare("${order[i]}", "${order[i + 1]}")`), [-1]);
    assert.deepEqual(value(`x := semver.compare("${order[i + 1]}", "${order[i]}")`), [1]);
  }
  assert.deepEqual(value('x := semver.compare("1.2.3+01", "1.2.3+2")'), [0]);
  assert.deepEqual(value('x := semver.compare("1.2.3-1", "1.2.3-alpha")'), [-1]);
});

test('compare refuses a malformed operand in OPA words', () => {
  assert.throws(
    () => rego({ modules: [], query: 'x := semver.compare("1", "1.0.0")', strict: true }),
    (err) => err.code === 'eval_builtin_error'
      && err.message === 'semver.compare: operand 1: string "1" is not a valid SemVer',
  );
});
