import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

type GlobalMatchdayDb = {
  pool?: pg.Pool;
  local?: Promise<PGlite>;
};

const globalStore = globalThis as typeof globalThis & {
  __dreamLeagueMatchdayDb?: GlobalMatchdayDb;
};

function store(): GlobalMatchdayDb {
  globalStore.__dreamLeagueMatchdayDb ??= {};
  return globalStore.__dreamLeagueMatchdayDb;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    const g = store();
    g.pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await g.pool.query(text, params)).rows as T[];
  }

  const g = store();
  g.local ??= startLocal().catch((error: unknown) => {
    g.local = undefined;
    throw error;
  });
  return (await (await g.local).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite();
  const dir = join(process.cwd(), "migrations");
  const files = (await readdir(dir).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(join(dir, file), "utf8"));
  }
  return db;
}
