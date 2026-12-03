/* eslint-disable no-console */
/**
 * Live BGG endpoint audit.
 *
 * Hits every BGG XML API v2 endpoint we support, saves raw XML + parsed JSON
 * under ./results, and produces a per-endpoint audit report flagging:
 *   - any keys that landed in `extras` (these are fields BGG returns that we
 *     do not yet model as typed fields)
 *   - any endpoint that errored
 *
 * Auth: loads BGG_API_KEY from .env via dotenv. The value is never logged.
 *
 * Run:
 *   yarn audit:bgg
 *   yarn audit:bgg -- --only thing,family,hot
 *   yarn audit:bgg -- --notfound   # record not-found fixtures (notfound.ts)
 */

import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';

import { TextFetcher, RetryingFetcher, resolveRetryOptions } from '../../src/fetcher';
import { XmlResponseParser } from '../../src/responseparser';
import {
  BggThingDtoParser,
  BggFamilyDtoParser,
  BggForumlistDtoParser,
  BggForumDtoParser,
  BggThreadDtoParser,
  BggUserDtoParser,
  BggGuildDtoParser,
  BggPlayDtoParser,
  BggCollectionDtoParser,
  BggSearchDtoParser,
  BggHotDtoParser,
} from '../../src/dto';
import { BGG_API_BASE_URL } from '../../src/constants';
import { recordNotFound } from './notfound';

interface EndpointSpec {
  name: string;
  pathSegment: string;
  params: Record<string, string | number>;
  parser: { parse(parsedXml: any): any };
  description: string;
}

function extractItemList(dtos: unknown): unknown[] {
  if (Array.isArray(dtos)) return dtos;
  if (dtos && typeof dtos === 'object') {
    const obj = dtos as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj.plays)) return obj.plays;
  }
  return [];
}

const ENDPOINTS: EndpointSpec[] = [
  {
    name: 'thing',
    pathSegment: 'thing',
    params: {
      id: 174430,
      stats: 1,
      versions: 1,
      videos: 1,
      comments: 1,
      marketplace: 1,
    },
    parser: new BggThingDtoParser(),
    description: 'Gloomhaven (174430) with all request options',
  },
  {
    name: 'family',
    pathSegment: 'family',
    params: { id: 8374 },
    parser: new BggFamilyDtoParser(),
    description: 'Family 8374',
  },
  {
    name: 'forumlist',
    pathSegment: 'forumlist',
    params: { id: 174430, type: 'thing' },
    parser: new BggForumlistDtoParser(),
    description: 'Forumlist for Gloomhaven',
  },
  {
    name: 'forum',
    pathSegment: 'forum',
    params: { id: 19, page: 1 },
    parser: new BggForumDtoParser(),
    description: 'Forum 19 page 1',
  },
  {
    name: 'thread',
    pathSegment: 'thread',
    params: { id: 1082079 },
    parser: new BggThreadDtoParser(),
    description: 'Thread 1082079',
  },
  {
    name: 'user',
    pathSegment: 'user',
    params: { name: 'Aldie', buddies: 1, guilds: 1, hot: 1, top: 1 },
    parser: new BggUserDtoParser(),
    description: 'User Aldie with buddies, guilds, hot, top',
  },
  {
    name: 'guild',
    pathSegment: 'guild',
    params: { id: 1291, members: 1 },
    parser: new BggGuildDtoParser(),
    description: 'Guild 1291 with members',
  },
  {
    name: 'play',
    pathSegment: 'plays',
    params: { username: 'Aldie' },
    parser: new BggPlayDtoParser(),
    description: "Aldie's plays",
  },
  {
    name: 'collection',
    pathSegment: 'collection',
    params: { username: 'Aldie', stats: 1, version: 1 },
    parser: new BggCollectionDtoParser(),
    description: "Aldie's collection with stats and version",
  },
  {
    name: 'search',
    pathSegment: 'search',
    params: { query: 'gloomhaven', type: 'boardgame' },
    parser: new BggSearchDtoParser(),
    description: 'Search for "gloomhaven"',
  },
  {
    name: 'hot',
    pathSegment: 'hot',
    params: { type: 'boardgame' },
    parser: new BggHotDtoParser(),
    description: 'Hot boardgames',
  },
];

interface EndpointResult {
  name: string;
  url: string;
  status: 'ok' | 'error';
  itemCount: number;
  rawBytes: number;
  extrasKeys: string[];
  extrasSamples: Record<string, unknown>;
  error?: string;
}

function buildUrl(pathSegment: string, params: Record<string, string | number>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) qs.set(k, String(v));
  return `${BGG_API_BASE_URL}/${pathSegment}?${qs.toString()}`;
}

function collectExtras(node: unknown, sink: Map<string, unknown>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectExtras(item, sink);
    return;
  }
  const obj = node as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'extras' && v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [ek, ev] of Object.entries(v as Record<string, unknown>)) {
        if (!sink.has(ek)) sink.set(ek, ev);
      }
    } else {
      collectExtras(v, sink);
    }
  }
}

function safeWrite(file: string, data: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

function mkdirp(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

async function runOne(
  fetcher: RetryingFetcher,
  xmlParser: XmlResponseParser,
  spec: EndpointSpec,
  outDirs: { raw: string; parsed: string; audit: string },
): Promise<EndpointResult> {
  const url = buildUrl(spec.pathSegment, spec.params);
  const safeName = spec.name;
  const result: EndpointResult = {
    name: spec.name,
    url,
    status: 'ok',
    itemCount: 0,
    rawBytes: 0,
    extrasKeys: [],
    extrasSamples: {},
  };

  try {
    const xml = await fetcher.doFetch(url, {});
    result.rawBytes = Buffer.byteLength(xml, 'utf-8');
    safeWrite(path.join(outDirs.raw, `${safeName}.xml`), xml);

    const parsed = await xmlParser.parseResponse(xml);
    safeWrite(
      path.join(outDirs.parsed, `${safeName}.parsed.json`),
      JSON.stringify(parsed, null, 2),
    );

    const dtos = spec.parser.parse(parsed);
    safeWrite(
      path.join(outDirs.parsed, `${safeName}.dto.json`),
      JSON.stringify(dtos, null, 2),
    );

    result.itemCount = extractItemList(dtos).length;

    const extras = new Map<string, unknown>();
    collectExtras(dtos, extras);
    result.extrasKeys = [...extras.keys()].sort();
    for (const k of result.extrasKeys) {
      result.extrasSamples[k] = extras.get(k);
    }

    const md = renderEndpointReport(spec, result);
    safeWrite(path.join(outDirs.audit, `${safeName}.md`), md);
  } catch (e: any) {
    result.status = 'error';
    result.error = e?.message ?? String(e);
    const md = renderEndpointReport(spec, result);
    safeWrite(path.join(outDirs.audit, `${safeName}.md`), md);
  }

  return result;
}

function renderEndpointReport(spec: EndpointSpec, r: EndpointResult): string {
  const lines: string[] = [];
  lines.push(`# ${spec.name}`);
  lines.push('');
  lines.push(`**Description:** ${spec.description}`);
  lines.push('');
  lines.push(`**URL:** \`${r.url}\``);
  lines.push('');
  lines.push(`**Status:** ${r.status}`);
  if (r.error) {
    lines.push('');
    lines.push(`**Error:** \`${r.error}\``);
  }
  lines.push('');
  lines.push(`**Raw bytes:** ${r.rawBytes}`);
  lines.push('');
  lines.push(`**Items parsed:** ${r.itemCount}`);
  lines.push('');
  lines.push('## Extras audit');
  lines.push('');
  if (r.extrasKeys.length === 0) {
    lines.push('No `extras` keys observed — every top-level field BGG returned is typed.');
  } else {
    lines.push(`Found ${r.extrasKeys.length} key(s) BGG returned that we did not type:`);
    lines.push('');
    for (const k of r.extrasKeys) {
      const sample = r.extrasSamples[k];
      const sampleStr = JSON.stringify(sample);
      const trimmed = sampleStr.length > 200 ? sampleStr.slice(0, 200) + '…' : sampleStr;
      lines.push(`- \`${k}\` — sample: \`${trimmed}\``);
    }
  }
  lines.push('');
  return lines.join('\n');
}

function renderSummary(results: EndpointResult[]): string {
  const lines: string[] = [];
  lines.push('# BGG Endpoint Audit Summary');
  lines.push('');
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push('');
  lines.push('| Endpoint | Status | Items | Raw bytes | Extras keys |');
  lines.push('|---|---|---|---|---|');
  for (const r of results) {
    const extras = r.extrasKeys.length === 0 ? '—' : r.extrasKeys.join(', ');
    lines.push(
      `| ${r.name} | ${r.status === 'ok' ? 'ok' : '**error**'} | ${r.itemCount} | ${r.rawBytes} | ${extras} |`,
    );
  }
  lines.push('');
  lines.push('## Verdict');
  lines.push('');
  const okCount = results.filter((r) => r.status === 'ok').length;
  const cleanCount = results.filter((r) => r.status === 'ok' && r.extrasKeys.length === 0).length;
  const errorCount = results.filter((r) => r.status === 'error').length;
  lines.push(`- **${okCount}/${results.length}** endpoints returned successfully.`);
  lines.push(`- **${cleanCount}/${okCount}** successful endpoints have zero extras (fully typed).`);
  lines.push(`- **${errorCount}/${results.length}** endpoints errored — see per-endpoint report.`);
  lines.push('');
  lines.push('See `results/audit/<endpoint>.md` for per-endpoint detail.');
  lines.push('');
  return lines.join('\n');
}

async function main(): Promise<void> {
  const apiKey = process.env.BGG_API_KEY;
  if (!apiKey) {
    console.error(
      'BGG_API_KEY is not set in .env. Add it (no quotes around the value) and re-run.',
    );
    process.exit(1);
  }
  const cookie = process.env.BGG_COOKIE || undefined;
  const masked = '*'.repeat(Math.min(8, apiKey.length));
  console.log(`Loaded BGG_API_KEY (masked: ${masked}). Cookie auth: ${cookie ? 'yes' : 'no'}.`);

  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const onlyList = onlyArg ? onlyArg.slice('--only='.length).split(',') : null;
  if (process.argv.includes('--notfound')) {
    await recordNotFound(apiKey, cookie, onlyList);
    return;
  }
  const selected = onlyList
    ? ENDPOINTS.filter((e) => onlyList.includes(e.name))
    : ENDPOINTS;

  if (selected.length === 0) {
    console.error('No endpoints selected. Available: ' + ENDPOINTS.map((e) => e.name).join(', '));
    process.exit(1);
  }

  const root = path.join(process.cwd(), 'results');
  const outDirs = {
    raw: path.join(root, 'raw'),
    parsed: path.join(root, 'parsed'),
    audit: path.join(root, 'audit'),
  };
  mkdirp(outDirs.raw);
  mkdirp(outDirs.parsed);
  mkdirp(outDirs.audit);

  const inner = new TextFetcher({ apiKey, cookie });
  const fetcher = new RetryingFetcher(inner, resolveRetryOptions(undefined));
  const xmlParser = new XmlResponseParser();

  const results: EndpointResult[] = [];
  for (const spec of selected) {
    process.stdout.write(`→ ${spec.name} … `);
    const t0 = Date.now();
    const r = await runOne(fetcher, xmlParser, spec, outDirs);
    const dt = Date.now() - t0;
    if (r.status === 'ok') {
      console.log(
        `ok (${r.itemCount} items, ${r.rawBytes}B, ${r.extrasKeys.length} extras) in ${dt}ms`,
      );
    } else {
      console.log(`ERROR in ${dt}ms — ${r.error}`);
    }
    results.push(r);
  }

  const summary = renderSummary(results);
  safeWrite(path.join(root, 'AUDIT.md'), summary);
  console.log(`\nWrote ${path.join(root, 'AUDIT.md')}`);
}

main().catch((e) => {
  console.error('Fatal:', e);
  process.exit(1);
});
