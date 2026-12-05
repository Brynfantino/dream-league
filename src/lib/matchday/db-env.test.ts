/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/matchday/db-env.test.ts
 */
import assert from "node:assert/strict";

import {
  matchdayDatabaseUrl,
  matchdayStorageMode,
} from "@/lib/matchday/db";

const previous = process.env.DATABASE_URL;

try {
  process.env.DATABASE_URL = "";
  assert.equal(matchdayDatabaseUrl(), "");
  assert.equal(matchdayStorageMode(), "memory");

  process.env.DATABASE_URL = "  postgres://runtime-example  ";
  assert.equal(matchdayDatabaseUrl(), "postgres://runtime-example");
  assert.equal(matchdayStorageMode(), "postgres");
} finally {
  if (previous === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = previous;
  }
}

console.log("db-env.test.ts: ok");
