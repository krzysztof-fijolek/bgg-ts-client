#!/usr/bin/env node
/**
 * Resolution smoke test for the package.json `exports` map. Run after `yarn build`.
 *
 * Verifies that every documented condition resolves to a real file and that the
 * strict map still admits `require`, `import` and the `browser` condition. This
 * is what CDN consumers (esm.sh, Skypack, Deno) exercise; a bad map surfaces
 * there as an unresolvable specifier rather than a build error here.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));

const failures = [];
const check = (label, fn) => {
  try {
    fn();
    console.log(`  ok    ${label}`);
  } catch (err) {
    failures.push(`${label}: ${err.message}`);
    console.error(`  FAIL  ${label}: ${err.message}`);
  }
};

/** Every leaf of the exports map must point at a file that exists. */
const leaves = (node, trail = []) => {
  if (typeof node === 'string') return [[trail.join('.'), node]];
  return Object.entries(node).flatMap(([key, value]) => leaves(value, [...trail, key]));
};

console.log('exports map targets:');
for (const [condition, target] of leaves(pkg.exports)) {
  check(`${condition} -> ${target}`, () => {
    assert.ok(fs.existsSync(path.join(root, target)), `missing file ${target}`);
  });
}

const root_ = pkg.exports['.'];
const cjsEntry = root_.require.default;
const esmEntry = root_.import.default;
const browserCjsEntry = root_.browser.require;

console.log('\nresolution:');

check('require entry exposes BggClient with both factories', () => {
  const mod = require(path.join(root, cjsEntry));
  assert.strictEqual(typeof mod.BggClient, 'function', 'BggClient is not a constructor');
  assert.strictEqual(typeof mod.BggClient.Create, 'function', 'Create missing');
  assert.strictEqual(typeof mod.BggClient.CreateNew, 'function', 'CreateNew missing');
});

check('require entry exposes the error hierarchy', () => {
  const mod = require(path.join(root, cjsEntry));
  for (const name of ['BggClientError', 'BggApiError', 'BggParseError', 'BggTimeoutError', 'BggRateLimitError']) {
    assert.strictEqual(typeof mod[name], 'function', `${name} missing`);
  }
});

check('browser entry mirrors the main entry and keeps its default export', () => {
  const browserCjs = require(path.join(root, browserCjsEntry));
  const mainCjs = require(path.join(root, cjsEntry));
  const missing = Object.keys(mainCjs).filter((key) => !(key in browserCjs));
  assert.deepStrictEqual(missing, [], `browser entry missing: ${missing.join(', ')}`);
  assert.ok(browserCjs.default, 'browser entry has no default export');
});

check('each condition ships matching types', () => {
  for (const types of [root_.import.types, root_.require.types]) {
    assert.ok(types.endsWith('.d.ts'), `${types} is not a .d.ts`);
    const declared = fs.readFileSync(path.join(root, types), 'utf-8');
    assert.ok(/BggClientOptions/.test(declared), `BggClientOptions absent from ${types}`);
  }
});

check('deep imports are refused by the strict map', () => {
  const subpaths = Object.keys(pkg.exports);
  assert.deepStrictEqual(subpaths, ['.', './package.json'], `unexpected subpaths: ${subpaths.join(', ')}`);
});

check('build directories declare their module type', () => {
  const esmType = require(path.join(root, 'dist/esm/package.json')).type;
  const cjsType = require(path.join(root, 'dist/cjs/package.json')).type;
  assert.strictEqual(esmType, 'module');
  assert.strictEqual(cjsType, 'commonjs');
});

/**
 * Regression guard for the CDN-resolution bug: tsc emits `from './master'`,
 * which Node ESM and esm.sh/Skypack reject. scripts/fix-esm-imports.js rewrites
 * these after compilation; if that step regresses, catch it here rather than in
 * a consumer's browser.
 */
check('no ESM file imports a directory or extensionless path', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        const source = fs.readFileSync(full, 'utf-8');
        for (const [, spec] of source.matchAll(/\bfrom\s*['"](\.[^'"]*)['"]/g)) {
          if (!spec.endsWith('.js')) offenders.push(`${path.relative(root, full)} -> ${spec}`);
        }
      }
    }
  };
  walk(path.join(root, 'dist/esm'));
  assert.deepStrictEqual(offenders, [], `extensionless specifiers:\n    ${offenders.join('\n    ')}`);
});

console.log('');
if (failures.length) {
  console.error(`${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log('All export checks passed.');
