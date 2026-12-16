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
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));

const failures = [];
const check = async (label, fn) => {
  try {
    await fn();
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

const root_ = pkg.exports['.'];
const cjsEntry = root_.require.default;
const esmEntry = root_.import.default;
const browserCjsEntry = root_.browser.require.default;
const browserEsmEntry = root_.browser.import.default;

const EXPECTED_VALUES = [
  'BGG_API_BASE_URL', 'BggAbortError', 'BggApiError', 'BggAuthError', 'BggBlockedError', 'BggClient',
  'BggClientError', 'BggNetworkError', 'BggParseError', 'BggQueuedError', 'BggRateLimitError',
  'BggRequestTimeoutError', 'BggTimeoutError', 'BggValidationError', 'IntervalLimiter', 'MemoryCache',
  'VERSION', 'default',
];

const main = async () => {

console.log('exports map targets:');
for (const [condition, target] of leaves(pkg.exports)) {
  await check(`${condition} -> ${target}`, () => {
    assert.ok(fs.existsSync(path.join(root, target)), `missing file ${target}`);
  });
}

console.log('\nresolution:');

await check('require entry exposes BggClient with Create', () => {
  const mod = require(path.join(root, cjsEntry));
  assert.strictEqual(typeof mod.BggClient, 'function', 'BggClient is not a constructor');
  assert.strictEqual(typeof mod.BggClient.Create, 'function', 'Create missing');
});

await check('require entry exposes the error hierarchy', () => {
  const mod = require(path.join(root, cjsEntry));
  for (const name of EXPECTED_VALUES.filter((n) => n.startsWith('Bgg') && n.endsWith('Error'))) {
    assert.strictEqual(typeof mod[name], 'function', `${name} missing`);
  }
});

/** Contract 1.1: the exact runtime value set, identical in both builds. */
await check('CJS and ESM builds export exactly the contract value set', async () => {
  const cjs = Object.keys(require(path.join(root, cjsEntry))).sort();
  const esm = Object.keys(await import(pathToFileURL(path.join(root, esmEntry)).href)).sort();
  assert.deepStrictEqual(cjs, [...EXPECTED_VALUES].sort(), 'CJS export set differs from the contract');
  assert.deepStrictEqual(esm, cjs, 'ESM and CJS export different names');
});

await check('browser builds export the same names as the main entry', async () => {
  const main_ = Object.keys(require(path.join(root, cjsEntry))).sort();
  const bCjs = Object.keys(require(path.join(root, browserCjsEntry))).sort();
  const bEsm = Object.keys(await import(pathToFileURL(path.join(root, browserEsmEntry)).href)).sort();
  assert.deepStrictEqual(bCjs, main_);
  assert.deepStrictEqual(bEsm, main_);
});

/**
 * The ESM entry must actually link, not merely exist. Checking only for the file
 * and its specifier shape misses the failure this release exists to prevent: a
 * named import from a CJS dependency that cjs-module-lexer cannot detect throws
 * `does not provide an export named 'X'` at link time and nowhere earlier.
 */
await check('ESM entry links and exposes BggClient', async () => {
  const mod = await import(pathToFileURL(path.join(root, esmEntry)).href);
  assert.strictEqual(typeof mod.BggClient, 'function', 'BggClient missing from the ESM entry');
});

await check('ESM browser entry links and exposes a default', async () => {
  const mod = await import(pathToFileURL(path.join(root, browserEsmEntry)).href);
  assert.ok(mod.default, 'browser ESM entry has no default export');
  assert.strictEqual(mod.default, mod.BggClient, 'default export is not BggClient');
});

await check('main entry carries the default export under every condition', async () => {
  const mainCjs = require(path.join(root, cjsEntry));
  const mainEsm = await import(pathToFileURL(path.join(root, esmEntry)).href);
  assert.ok(mainCjs.default, 'CJS main entry has no default export');
  assert.ok(mainEsm.default, 'ESM main entry has no default export');
});

await check('browser entry mirrors the main entry and keeps its default export', () => {
  const browserCjs = require(path.join(root, browserCjsEntry));
  const mainCjs = require(path.join(root, cjsEntry));
  const missing = Object.keys(mainCjs).filter((key) => !(key in browserCjs));
  assert.deepStrictEqual(missing, [], `browser entry missing: ${missing.join(', ')}`);
  assert.ok(browserCjs.default, 'browser entry has no default export');
});

/**
 * Every `types` leaf, not just import/require — the browser condition shipped
 * the main entry's declarations, which do not describe its default export.
 */
await check('each condition ships types that match the file they describe', () => {
  for (const [condition, types] of leaves(pkg.exports).filter(([c]) => c.endsWith('types'))) {
    assert.ok(types.endsWith('.d.ts'), `${types} is not a .d.ts`);
    const declared = fs.readFileSync(path.join(root, types), 'utf-8');
    assert.ok(/BggClientOptions|export \* from/.test(declared), `BggClientOptions absent from ${types}`);

    // A `types` leaf must describe its sibling `default`, not some other entry.
    const sibling = leaves(pkg.exports).find(([c]) => c === condition.replace(/types$/, 'default'));
    if (sibling) {
      const expected = sibling[1].replace(/\.js$/, '.d.ts');
      assert.strictEqual(types, expected, `${condition} should be ${expected}`);
    }
  }
});

await check('deep imports are refused by the strict map', () => {
  const subpaths = Object.keys(pkg.exports);
  assert.deepStrictEqual(subpaths, ['.', './package.json'], `unexpected subpaths: ${subpaths.join(', ')}`);
});

await check('build directories declare their module type', () => {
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
await check('no ESM file imports a directory or extensionless path', () => {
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

};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
