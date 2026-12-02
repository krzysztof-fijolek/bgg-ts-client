#!/usr/bin/env node
/**
 * Makes dist/esm loadable as real ESM.
 *
 * tsc emits relative specifiers exactly as written in source (`from './master'`).
 * Bundlers resolve those, but Node's ESM resolver and CDNs (esm.sh, Skypack,
 * Deno) reject extensionless and directory specifiers — the root cause of the
 * package being unresolvable from a CDN. TypeScript 4.x cannot add the
 * extensions itself, so we rewrite them after compilation:
 *
 *   './master'    -> './master/index.js'   (directory)
 *   './constants' -> './constants.js'      (file)
 *
 * Bare specifiers ('isomorphic-unfetch') are left untouched. Declaration files
 * get the same treatment so TypeScript consumers on node16 resolution follow the
 * same paths. Finally we stamp a `type` field into each build directory so Node
 * classifies the output deterministically instead of sniffing module syntax.
 */
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const esm = path.join(dist, 'esm');
const cjs = path.join(dist, 'cjs');

/** Matches the specifier in `from '...'`, `import '...'` and `import('...')`. */
const SPECIFIER = /(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.[^'"]*)\2/g;

const walk = (dir, ext, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, ext, out);
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
};

/** Resolves a relative specifier to one Node's ESM resolver accepts. */
const resolveSpecifier = (fileDir, specifier, ext) => {
  if (specifier.endsWith('.js') || specifier.endsWith('.json')) return specifier;

  const target = path.join(fileDir, specifier);
  if (fs.existsSync(target + ext)) return specifier + '.js';
  if (fs.existsSync(path.join(target, 'index' + ext))) return specifier + '/index.js';
  return null;
};

const rewrite = (ext) => {
  let files = 0;
  let edits = 0;
  const unresolved = [];

  for (const file of walk(esm, ext)) {
    const source = fs.readFileSync(file, 'utf-8');
    const fileDir = path.dirname(file);

    const next = source.replace(SPECIFIER, (match, prefix, quote, specifier) => {
      const resolved = resolveSpecifier(fileDir, specifier, ext);
      if (!resolved) {
        unresolved.push(`${path.relative(dist, file)} -> ${specifier}`);
        return match;
      }
      if (resolved !== specifier) edits++;
      return `${prefix}${quote}${resolved}${quote}`;
    });

    if (next !== source) {
      fs.writeFileSync(file, next);
      files++;
    }
  }

  console.log(`  ${ext}: rewrote ${edits} specifier(s) across ${files} file(s)`);
  if (unresolved.length) {
    console.error(`  could not resolve ${unresolved.length} specifier(s):`);
    for (const item of unresolved) console.error(`    ${item}`);
    process.exit(1);
  }
};

// Both directories are checked up front: the script rewrites dist/esm and then
// stamps a package.json into dist/cjs, so a missing cjs build must fail here
// rather than as an unhandled ENOENT after half the work is done.
for (const dir of [esm, cjs]) {
  if (!fs.existsSync(dir)) {
    console.error(`fix-esm-imports: ${dir} does not exist; run the build first.`);
    process.exit(1);
  }
}

console.log('fix-esm-imports:');
rewrite('.js');
rewrite('.d.ts');

// Pin the module format of each build. Without this, Node >=22 infers the format
// by sniffing syntax, and the ESM output would be ambiguous.
fs.writeFileSync(path.join(esm, 'package.json'), JSON.stringify({ type: 'module' }, null, 2) + '\n');
fs.writeFileSync(path.join(cjs, 'package.json'), JSON.stringify({ type: 'commonjs' }, null, 2) + '\n');
console.log('  stamped dist/esm/package.json (module) and dist/cjs/package.json (commonjs)');
