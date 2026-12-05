/**
 * Rewrite a historical seed_*.sql file so season delete/insert/joins are
 * scoped to a league slug. Safe for SQL Editor uploads of Dream League history
 * into dream-league, or a second league's history into another slug.
 *
 *   npx tsx scripts/import-season/rewrite-seed-sql.ts \
 *     --in seed_2024_25.sql \
 *     --out seed_2024_25.dream-league.sql \
 *     --league-slug dream-league
 *
 *   npx tsx scripts/import-season/rewrite-seed-sql.ts \
 *     --in seed_2024_25.sql \
 *     --out seed_2024_25.other-league.sql \
 *     --league-slug other-league \
 *     --create-league \
 *     --league-name "Other League"
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { titleCaseSlug } from "./league-scope";

const __dirname = dirname(fileURLToPath(import.meta.url));

function readFlag(argv: string[], flag: string): string | null {
  const idx = argv.indexOf(flag);
  if (idx < 0) return null;
  const value = argv[idx + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value`);
  }
  return value;
}

function sqlStringLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * Transform seed SQL to scope seasons by league slug.
 * Exported for unit tests.
 */
export function rewriteSeedSql(
  source: string,
  opts: {
    leagueSlug: string;
    createLeague: boolean;
    leagueName: string;
  },
): string {
  const slugLit = sqlStringLiteral(opts.leagueSlug);
  const nameLit = sqlStringLiteral(opts.leagueName);
  const leagueIdExpr = `(select id from public.leagues where slug = ${slugLit})`;

  let out = source;

  // Scoped delete: never wipe another league's same-named season.
  out = out.replace(
    /delete\s+from\s+public\.seasons\s+where\s+name\s*=\s*'([^']+)'\s*;/gi,
    (_m, seasonName: string) =>
      `delete from public.seasons\n` +
      `where name = '${seasonName}'\n` +
      `  and league_id = ${leagueIdExpr};`,
  );

  // Insert season with league_id.
  out = out.replace(
    /insert\s+into\s+public\.seasons\s*\(\s*name\s*,\s*starts_on\s*,\s*ends_on\s*,\s*is_active\s*\)\s*values\s*\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(true|false)\s*\)\s*;/gi,
    (
      _m,
      seasonName: string,
      startsOn: string,
      endsOn: string,
      isActive: string,
    ) =>
      `insert into public.seasons (league_id, name, starts_on, ends_on, is_active)\n` +
      `select id, '${seasonName}', '${startsOn}', '${endsOn}', ${isActive}\n` +
      `from public.leagues\n` +
      `where slug = ${slugLit};`,
  );

  // Qualify season name filters with league_id (idempotent-ish).
  out = out.replace(
    /\bs\.name\s*=\s*'([^']+)'(?!\s+and\s+s\.league_id)/gi,
    (_m, seasonName: string) =>
      `s.name = '${seasonName}' and s.league_id = ${leagueIdExpr}`,
  );

  const preamble = [
    "-- League-scoped rewrite (rewrite-seed-sql.ts)",
    `-- Target league slug: ${opts.leagueSlug}`,
    opts.createLeague
      ? `insert into public.leagues (slug, name)\nvalues (${slugLit}, ${nameLit})\non conflict (slug) do nothing;\n`
      : `-- Assumes league ${opts.leagueSlug} already exists.`,
    "",
  ].join("\n");

  if (!/^\s*begin\s*;/i.test(out)) {
    return `${preamble}${out}`;
  }

  return out.replace(/^\s*begin\s*;/i, `begin;\n\n${preamble}`);
}

function main() {
  const argv = process.argv.slice(2);
  const input = readFlag(argv, "--in");
  const output = readFlag(argv, "--out");
  const leagueSlug = readFlag(argv, "--league-slug") ?? "dream-league";
  const createLeague = argv.includes("--create-league");
  const leagueName =
    readFlag(argv, "--league-name") ?? titleCaseSlug(leagueSlug);

  if (!input || !output) {
    console.error(
      "Usage: rewrite-seed-sql.ts --in seed_YYYY_YY.sql --out path.sql --league-slug <slug> [--create-league] [--league-name \"Name\"]",
    );
    process.exit(1);
  }

  const inPath = resolve(__dirname, input);
  const outPath = resolve(__dirname, output);
  const source = readFileSync(inPath, "utf8");
  const rewritten = rewriteSeedSql(source, {
    leagueSlug,
    createLeague,
    leagueName,
  });

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, rewritten, "utf8");
  console.log(`Wrote ${outPath}`);
  console.log(`League: ${leagueSlug}${createLeague ? " (ensure/create)" : ""}`);
}

const isDirectRun =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main();
}
