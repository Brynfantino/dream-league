/**
 * League-aware helpers for historical season imports.
 * Seasons always belong to a league; deletes never wipe another league's season.
 *
 * Naming (product):
 * - Platform brand: Dream League
 * - Live community in the app: slug `dream-league`
 * - Second community: slug `dream-league-founders` ("Dream League Founders")
 */

import type { SupabaseClient } from "@supabase/supabase-js";

/** Known communities for historical bootstrap (platform brand is not a league row). */
export const KNOWN_LEAGUE_COMMUNITIES = {
  live: {
    slug: "dream-league",
    name: "Dream League",
  },
  founders: {
    slug: "dream-league-founders",
    name: "Dream League Founders",
  },
} as const;

export type ImportCliFlags = {
  apply: boolean;
  dryRun: boolean;
  skipGoalEvents: boolean;
  leagueSlug: string;
  createLeague: boolean;
  leagueName: string | null;
};

export function parseImportFlags(argv: string[]): ImportCliFlags {
  const args = new Set(argv);
  const apply = args.has("--apply");
  const leagueSlug = readFlagValue(argv, "--league-slug") ?? "dream-league";
  const leagueName = readFlagValue(argv, "--league-name");
  return {
    apply,
    dryRun: !apply,
    skipGoalEvents: args.has("--skip-goal-events"),
    leagueSlug,
    createLeague: args.has("--create-league"),
    leagueName,
  };
}

function readFlagValue(argv: string[], flag: string): string | null {
  const idx = argv.indexOf(flag);
  if (idx < 0) return null;
  const value = argv[idx + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value`);
  }
  return value.trim();
}

export function titleCaseSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export type LeagueRow = { id: string; slug: string; name: string };

export async function resolveOrCreateLeague(
  supabase: SupabaseClient,
  opts: {
    slug: string;
    createLeague: boolean;
    leagueName?: string | null;
  },
): Promise<LeagueRow> {
  const { data: existing, error: readError } = await supabase
    .from("leagues")
    .select("id, slug, name")
    .eq("slug", opts.slug)
    .maybeSingle();

  if (readError) {
    throw new Error(
      `Could not read leagues (has multi-league migration been applied?): ${readError.message}`,
    );
  }

  if (existing) {
    return {
      id: String(existing.id),
      slug: String(existing.slug),
      name: String(existing.name),
    };
  }

  if (!opts.createLeague) {
    throw new Error(
      `League slug "${opts.slug}" not found. Re-run with --create-league ` +
        `(and optional --league-name "Display Name"), or insert the league row first.`,
    );
  }

  const name = opts.leagueName?.trim() || titleCaseSlug(opts.slug);
  const { data: created, error: createError } = await supabase
    .from("leagues")
    .insert({ slug: opts.slug, name })
    .select("id, slug, name")
    .single();

  if (createError || !created) {
    throw new Error(
      `Could not create league "${opts.slug}": ${createError?.message ?? "unknown error"}`,
    );
  }

  console.log(`Created league ${created.slug} (${created.name})`);
  return {
    id: String(created.id),
    slug: String(created.slug),
    name: String(created.name),
  };
}

/**
 * Delete this league's season by name (cascade children), then insert a fresh row.
 * Never deletes another league's season with the same name.
 */
export async function replaceSeasonInLeague(
  supabase: SupabaseClient,
  opts: {
    leagueId: string;
    name: string;
    startsOn: string;
    endsOn: string;
    isActive: boolean;
  },
): Promise<string> {
  const { data: existing, error: findError } = await supabase
    .from("seasons")
    .select("id")
    .eq("league_id", opts.leagueId)
    .eq("name", opts.name);

  if (findError) throw findError;

  if (existing?.length) {
    const { error: deleteError } = await supabase
      .from("seasons")
      .delete()
      .eq("league_id", opts.leagueId)
      .eq("name", opts.name);
    if (deleteError) throw deleteError;
    console.log(
      `Deleted prior season ${opts.name} in league_id=${opts.leagueId} (${existing.length} row)`,
    );
  }

  const { data: season, error: insertError } = await supabase
    .from("seasons")
    .insert({
      league_id: opts.leagueId,
      name: opts.name,
      starts_on: opts.startsOn,
      ends_on: opts.endsOn,
      is_active: opts.isActive,
    })
    .select("id")
    .single();

  if (insertError || !season) {
    throw insertError ?? new Error("Season insert returned no row");
  }

  return String(season.id);
}

export function printLeaguePlan(flags: ImportCliFlags, seasonName: string) {
  console.log("League slug:", flags.leagueSlug);
  console.log(
    "Create league if missing:",
    flags.createLeague
      ? `yes (${flags.leagueName ?? titleCaseSlug(flags.leagueSlug)})`
      : "no",
  );
  console.log("Season name:", seasonName);
  console.log(
    "Safety: delete/insert only for this league_id + season name (never global name wipe).",
  );
}
