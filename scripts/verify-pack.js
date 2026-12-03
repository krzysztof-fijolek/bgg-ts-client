#!/usr/bin/env node
/**
 * Resolver-level check of the packed package. Run after `yarn build`.
 *
 * verify-exports.js reads package.json and loads files by path; this script
 * instead packs the package, installs the tarball into an empty temp project and
 * resolves `bgg-ts-client` by name, so Node's own resolver walks the `exports`
 * map (and `files`, and dist/*\/package.json) exactly as a consumer's would.
 *
 * Kept out of `build` / `prepare` on purpose: `npm pack` would otherwise run
 * `prepare`, which rebuilds dist and recurses into this script. `--ignore-scripts`
 * stops that here too. Needs network access for the two runtime dependencies.
 */
const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');

/**
 * Prefer the npm that ships beside the running node: a bare `npm` on PATH can be
 * a different (older) install, and old npm ignores `--pack-destination`. Run its
 * JS entry through node directly, which also avoids .cmd/shell quirks on Windows.
 * Falls back to `npm` on PATH when none sits beside node (e.g. nvm/distro layouts).
 */
const npmCandidates = [
  path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  path.join(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
];
const npmCli = npmCandidates.find((file) => fs.existsSync(file));
const npm = (args, cwd) =>
  npmCli
    ? execFileSync(process.execPath, [npmCli, ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    : execFileSync('npm', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: process.platform === 'win32',
      });
const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const failures = [];
const check = (label, fn) => {
  try {
    fn();
    console.log(`  ok    ${label}`);
  } catch (err) {
    const detail = (err.stderr ? String(err.stderr) : '') || err.message;
    failures.push(`${label}: ${detail}`);
    console.error(`  FAIL  ${label}: ${detail}`);
  }
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bgg-verify-pack-'));
const packDir = path.join(tmp, 'pack');
const appDir = path.join(tmp, 'app');
fs.mkdirSync(packDir);
fs.mkdirSync(appDir);

try {
  console.log('packing:');
  const out = npm(['pack', '--ignore-scripts', '--json', '--pack-destination', packDir], root);
  const tarball = path.join(packDir, JSON.parse(out)[0].filename);
  assert.ok(fs.existsSync(tarball), `tarball not created: ${tarball}`);
  console.log(`  ${path.basename(tarball)}`);

  fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify({ name: 'verify-pack-app', private: true, version: '0.0.0' }));
  console.log('installing:');
  // Installing a tarball copies it, so nothing resolves back into the repo.
  npm(['install', '--ignore-scripts', '--no-audit', '--no-fund', tarball], appDir);

  const script = (name, body) => {
    const file = path.join(appDir, name);
    fs.writeFileSync(file, body);
    return name;
  };
  // import.meta.resolve is behind a flag before Node 20.6 (and in 18.0-18.18 only
  // exists with it); the flag is accepted, and a no-op, on newer versions.
  const node = (args) => run(process.execPath, ['--experimental-import-meta-resolve', ...args], appDir).trim();

  console.log('\nresolving "bgg-ts-client" by name:');

  const cjs = script('resolve.cjs', `
    const mod = require('bgg-ts-client');
    if (typeof mod.BggClient !== 'function') throw new Error('require: BggClient missing');
    if (!mod.default) throw new Error('require: no default export');
    console.log(require.resolve('bgg-ts-client'));
  `);
  const esm = script('resolve.mjs', `
    const mod = await import('bgg-ts-client');
    if (typeof mod.BggClient !== 'function') throw new Error('import: BggClient missing');
    if (!mod.default) throw new Error('import: no default export');
    console.log(import.meta.resolve('bgg-ts-client'));
  `);

  check('require("bgg-ts-client") resolves to dist/cjs/index.js', () => {
    const resolved = node([cjs]).split(path.sep).join('/');
    assert.ok(resolved.endsWith('/bgg-ts-client/dist/cjs/index.js'), `resolved to ${resolved}`);
  });
  check('await import("bgg-ts-client") resolves to dist/esm/index.js and links', () => {
    const resolved = node([esm]);
    assert.ok(resolved.endsWith('/bgg-ts-client/dist/esm/index.js'), `resolved to ${resolved}`);
  });
  check('require with --conditions=browser resolves to the browser entry', () => {
    const resolved = node(['--conditions=browser', cjs]).split(path.sep).join('/');
    assert.ok(resolved.endsWith('/bgg-ts-client/dist/cjs/index.browser.js'), `resolved to ${resolved}`);
  });
  check('await import with --conditions=browser resolves to the browser entry and links', () => {
    const resolved = node(['--conditions=browser', esm]);
    assert.ok(resolved.endsWith('/bgg-ts-client/dist/esm/index.browser.js'), `resolved to ${resolved}`);
  });
  check('deep imports are refused by the installed package', () => {
    const file = script('deep.cjs', `
      try { require('bgg-ts-client/dist/cjs/index.js'); process.exit(1); }
      catch (e) { if (e.code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') throw e; }
    `);
    node([file]);
  });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('');
if (failures.length) {
  console.error(`${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log('All pack checks passed.');
