/**
 * Probe whether expected env vars are present in .env. Never prints values.
 * Run: yarn ts-node --transpile-only --project tsconfig.scripts.json scripts/audit/probe-env.ts
 */
import 'dotenv/config';

const expected = ['BGG_API_KEY', 'BGG_COOKIE', 'BGG_USERNAME'];

for (const key of expected) {
  const v = process.env[key];
  if (v && v.length > 0) {
    console.log(`${key}: present (length ${v.length})`);
  } else {
    console.log(`${key}: missing`);
  }
}
