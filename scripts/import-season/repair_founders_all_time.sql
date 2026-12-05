-- Repair Dream League Founders all-time totals.
--
-- Symptom: some franchises show ~0 GF (2026-only sides), others look far too
-- high for ~1.5 seasons (inflated 2018/19 goal_events from duplicate player
-- joins / partial re-imports).
--
-- Fix: wipe and re-seed both Founders seasons from the checked-in seed files
-- (they delete the season by name+league_id, cascading goal_events, then
-- rebuild with LIMIT-1 player joins).
--
-- In the Supabase SQL editor, run IN ORDER:
--   1) scripts/import-season/seed_2018_19_founders.sql
--   2) scripts/import-season/seed_2026_27_founders.sql
--
-- Expected after repair (from workbook snapshots) + franchise continuity map:
--   GLENS all-time GF ≈ 171 + 34 = 205
--   Continuity chains (current name carries history):
--     KING'S XI ← QUEEN'S XI
--     PHOENIX FLYERS ← CHOULLY SHUFFLERS
--     MUNTERS UNITED ← ROBSON ROVERS
--     #HOLYF**K ← #SHAGCITY
--     EDINBURGH STEALERS ← PERFIDIOUS STIRLING ALBION ← BETTER TOGETHER
--   Unrenamed sides still show combined season totals where they appear
--
-- Diagnostic only (safe read):

select s.name as season,
       t.name as team,
       count(*) filter (where ge.event_type = 'outfield_goal') as gf_events,
       count(*) filter (where ge.event_type = 'gk_conceded') as ga_events
from public.goal_events ge
join public.seasons s on s.id = ge.season_id
join public.leagues l on l.id = s.league_id
join public.teams t on t.id = ge.team_id
where l.slug = 'dream-league-founders'
group by s.name, t.name
order by s.name, gf_events desc;
