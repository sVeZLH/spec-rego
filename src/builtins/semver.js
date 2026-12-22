// L081-semver: semver.is_valid, semver.compare. Its row is in DESIGN.md "Leaves".
//
// OPA's semver builtins (topdown/semver.go over internal/semver) follow Semantic Versioning 2.0.0
// strictly: MAJOR.MINOR.PATCH with no leading zeros, an optional pre-release of dot-separated
// [0-9A-Za-z-] identifiers (numeric ones without leading zeros, none empty), and optional build
// metadata of dot-separated non-empty [0-9A-Za-z-] identifiers (leading zeros allowed there).
// The core numbers are OPA's int64 fields, so a core number past the int64 maximum is invalid.
//
// semver.is_valid takes any value: a non-string, like a malformed string, is simply false.
// semver.compare answers -1, 0 or 1 by precedence: core numbers numerically, a pre-release before
// the release itself, pre-release identifiers left to right (numeric numerically and before
// alphanumeric, alphanumeric in ASCII order, a shorter list before a longer one it prefixes),
// and build metadata ignored. A malformed operand is eval_builtin_error
// `semver.compare: operand <pos>: string "<text>" is not a valid SemVer`, the text Go-quoted;
// a non-string operand is the usual eval_type_error.

import { num } from '../core/number.js';
import { builtinError, operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { quote } from '../core/text.js';

const NUMERIC = '(?:0|[1-9][0-9]*)';
const PRERELEASE_ID = '(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)';
const VERSION = new RegExp(
  `^(${NUMERIC})\\.(${NUMERIC})\\.(${NUMERIC})`
  + `(?:-(${PRERELEASE_ID}(?:\\.${PRERELEASE_ID})*))?`
  + '(?:\\+([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?$',
);
const INT64_MAX = 9223372036854775807n;
const ALL_DIGITS = /^[0-9]+$/;

// The parsed version {core: [major, minor, patch] as bigints, prerelease: [identifier, ...] or
// null}, or null when `text` is not a valid SemVer string.
function parseVersion(text) {
  const m = VERSION.exec(text);
  if (m === null) return null;
  const core = [BigInt(m[1]), BigInt(m[2]), BigInt(m[3])];
  if (core.some((n) => n > INT64_MAX)) return null;
  return { core, prerelease: m[4] === undefined ? null : m[4].split('.') };
}

// Two numeric identifiers (neither has a leading zero): by length, then digit by digit, so an
// identifier of any size compares exactly.
function compareNumeric(a, b) {
  if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareIdentifier(a, b) {
  const aNumeric = ALL_DIGITS.test(a);
  const bNumeric = ALL_DIGITS.test(b);
  if (aNumeric && bNumeric) return compareNumeric(a, b);
  if (aNumeric !== bNumeric) return aNumeric ? -1 : 1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function comparePrerelease(a, b) {
  if (a === null || b === null) {
    if (a === b) return 0;
    return a === null ? 1 : -1;
  }
  const shared = Math.min(a.length, b.length);
  for (let i = 0; i < shared; i += 1) {
    const c = compareIdentifier(a[i], b[i]);
    if (c !== 0) return c;
  }
  if (a.length === b.length) return 0;
  return a.length < b.length ? -1 : 1;
}

function compareVersions(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a.core[i] !== b.core[i]) return a.core[i] < b.core[i] ? -1 : 1;
  }
  return comparePrerelease(a.prerelease, b.prerelease);
}

function operandVersion(pos, text) {
  const version = parseVersion(text);
  if (version === null) {
    throw builtinError('semver.compare', `operand ${pos}: string ${quote(text)} is not a valid SemVer`);
  }
  return version;
}

defineBuiltin('semver.is_valid', {
  fn: ([x]) => typeof x === 'string' && parseVersion(x) !== null,
});

defineBuiltin('semver.compare', {
  fn: ([a, b]) => {
    const left = operandOf('semver.compare', 1, a, 'string');
    const right = operandOf('semver.compare', 2, b, 'string');
    return num(compareVersions(operandVersion(1, left), operandVersion(2, right)));
  },
});
