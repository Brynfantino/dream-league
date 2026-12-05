import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import pg from "pg";

/**
 * Matchday feed storage for the published app.
 *
 * Uses DATABASE_URL (app Postgres) when set; otherwise in-memory PGlite for
 * local/dev only. In production, memory mode means each instance has its own
 * feed — goals appear then "vanish" on reload when the request hits another
 * isolate. Webhook ingest refuses memory mode in production.
 *
 * Republishing can still leave Postgres empty until new webhooks arrive —
 * that wipe is expected; mid-session vanish/reappear is not.
 *
 * Read DATABASE_URL on each call (not at module load). Grok Build injects the
 * app Postgres URL at runtime; a build-time empty capture would lock Matchday
 * into memory mode and fail when PGlite is unavailable on the host.
 *
 * PGlite is loaded only for memory mode (dynamic import) so Matchday pages
 * can compile/run with DATABASE_URL even if `@electric-sql/pglite` is not
 * present in node_modules yet.
 */

type MatchdayLocalDb = {
  query: <T>(
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: T[] }>;
  exec: (sql: string) => Promise<unknown>;
};

type GlobalMatchdayDb = {
  pool?: pg.Pool;
  local?: Promise<MatchdayLocalDb>;
};

const globalStore = globalThis as typeof globalThis & {
  __dreamLeagueMatchdayDb?: GlobalMatchdayDb;
};

function store(): GlobalMatchdayDb {
  globalStore.__dreamLeagueMatchdayDb ??= {};
  return globalStore.__dreamLeagueMatchdayDb;
}

/** Runtime Postgres URL for Matchday (empty → memory / PGlite). */
export function matchdayDatabaseUrl(): string {
  return process.env.DATABASE_URL?.trim() ?? "";
}

/** `postgres` when DATABASE_URL is set; otherwise ephemeral in-process memory. */
export function matchdayStorageMode(): "postgres" | "memory" {
  return matchdayDatabaseUrl() !== "" ? "postgres" : "memory";
}

/** True when Matchday writes survive across instances/reloads. */
export function matchdayStorageIsDurable(): boolean {
  return matchdayStorageMode() === "postgres";
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const databaseUrl = matchdayDatabaseUrl();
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

/**
 * Local Matchday uses PGlite with only the live-event migrations (001_…sql).
 * Supabase/platform schema lives under `supabase/migrations/` and must not
 * be applied here — those files reference auth/profiles.
 */
export function isMatchdayLocalMigration(file: string): boolean {
  return /^\d{3}_.+\.sql$/.test(file);
}

async function loadPGlite(): Promise<new () => MatchdayLocalDb> {
  try {
    const mod = await import(
      /* webpackIgnore: true */
      /* turbopackIgnore: true */
      "@electric-sql/pglite"
    );
    return mod.PGlite as unknown as new () => MatchdayLocalDb;
  } catch (error) {
    throw new Error(
      "Matchday memory mode requires @electric-sql/pglite. Run `npm install`, or set DATABASE_URL to use Postgres.",
      { cause: error },
    );
  }
}

async function startLocal(): Promise<MatchdayLocalDb> {
  const PGlite = await loadPGlite();
  const db = new PGlite();
  const dir = join(process.cwd(), "migrations");
  const files = (await readdir(dir).catch(() => []))
    .filter(isMatchdayLocalMigration)
    .sort();
  for (const file of files) {
    await db.exec(await readFile(join(dir, file), "utf8"));
  }
  return db;
}
