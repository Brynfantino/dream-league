import assert from "node:assert/strict";

import {
  KNOWN_LEAGUE_COMMUNITIES,
  parseImportFlags,
  titleCaseSlug,
} from "./league-scope";
import { rewriteSeedSql } from "./rewrite-seed-sql";

assert.equal(titleCaseSlug("dream-league"), "Dream League");
assert.equal(titleCaseSlug("north-ridings"), "North Ridings");
assert.equal(KNOWN_LEAGUE_COMMUNITIES.founders.slug, "dream-league-founders");
assert.equal(
  KNOWN_LEAGUE_COMMUNITIES.founders.name,
  "Dream League Founders",
);

const flags = parseImportFlags([
  "--league-slug",
  "other-league",
  "--create-league",
  "--league-name",
  "Other League",
  "--apply",
  "--skip-goal-events",
]);
assert.equal(flags.leagueSlug, "other-league");
assert.equal(flags.createLeague, true);
assert.equal(flags.leagueName, "Other League");
assert.equal(flags.apply, true);
assert.equal(flags.dryRun, false);
assert.equal(flags.skipGoalEvents, true);

const dry = parseImportFlags(["--league-slug", "dream-league"]);
assert.equal(dry.apply, false);
assert.equal(dry.dryRun, true);
assert.equal(dry.createLeague, false);

const sample = `
begin;

delete from public.seasons where name = '2024/2025';

insert into public.seasons (name, starts_on, ends_on, is_active)
values ('2024/2025', '2024-08-01', '2025-05-31', false);

insert into public.teams (season_id, name)
select s.id, v.team_name
from public.seasons s
cross join (values ('DURHAM DYNAMO')) as v(team_name)
where s.name = '2024/2025';
`;

const rewritten = rewriteSeedSql(sample, {
  leagueSlug: "other-league",
  createLeague: true,
  leagueName: "Other League",
});

assert.match(rewritten, /insert into public\.leagues/);
assert.match(
  rewritten,
  /delete from public\.seasons[\s\S]*league_id = \(select id from public\.leagues where slug = 'other-league'\)/,
);
assert.match(
  rewritten,
  /insert into public\.seasons \(league_id, name, starts_on, ends_on, is_active\)/,
);
assert.match(
  rewritten,
  /s\.name = '2024\/2025' and s\.league_id = \(select id from public\.leagues where slug = 'other-league'\)/,
);
assert.doesNotMatch(rewritten, /delete from public\.seasons where name = '2024\/2025';\s*$/m);

console.log("league-scope / rewrite-seed-sql tests passed");
