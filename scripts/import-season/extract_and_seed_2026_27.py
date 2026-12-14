#!/usr/bin/env python3
"""Extract Dream League (live) 2026/27 from DreamLeague26-27.xlsx.

Writes scripts/import-season/data/*.json and seed_2026_27.sql.
Skips I ROBOT. Expands FOR/AGAINST into goal_events in the SQL seed.
"""

from __future__ import annotations

import json
import re
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
OUT = ROOT / "seed_2026_27.sql"
XLSX = DATA / "DreamLeague26-27.xlsx"

SEASON = "2026/2027"
SEASON_START = "2026-08-01"
SEASON_END = "2027-05-31"
SOURCE_FILE = "DreamLeague26-27.xlsx"
LEAGUE_SLUG = "dream-league"
LEAGUE_NAME = "Dream League"
SKIP_TEAMS = {"I ROBOT"}

POS_MAP = {
  "GOALKEEPER": "GK",
  "DEFENDER": "DEF",
  "MIDFIELDER": "MID",
  "FORWARD": "FWD",
}

PLAYER_NAME_ALIASES = {
  "SAM SZMODICS": "SAMMIE SZMODICS",
}


def norm_name(value: object) -> str:
  text = str(value or "").strip().upper()
  return re.sub(r"\s+", " ", text)


def norm_player_name(value: object) -> str:
  text = norm_name(value)
  return PLAYER_NAME_ALIASES.get(text, text)


def sql_str(value: str | None) -> str:
  if value is None:
    return "null"
  return "'" + str(value).replace("'", "''") + "'"


def write_json(name: str, payload: object) -> None:
  DATA.mkdir(parents=True, exist_ok=True)
  (DATA / name).write_text(json.dumps(payload, indent=2) + "\n")


def excel_date(value: object) -> str | None:
  if value is None or value == "":
    return None
  if isinstance(value, datetime):
    return value.date().isoformat()
  if isinstance(value, date):
    return value.isoformat()
  text = str(value).strip()
  if not text:
    return None
  if re.match(r"^\d{4}-\d{2}-\d{2}", text):
    return text[:10]
  return None


def is_transfer_cost(cost_raw: object) -> bool:
  text = str(cost_raw).strip().upper() if cost_raw is not None else ""
  # Workbook typo seen: TARNSFER
  return text in {"TRANSFER", "TARNSFER"}


def split_managers(owner: str) -> list[str]:
  """Prefer explicit multi-person seats; fall back to the combined owner string."""
  known = {
    "ADAM, NATHAN & DYLAN": ["ADAM", "NATHAN", "DYLAN"],
    "TAMIKO & MAX": ["TAMIKO", "MAX"],
    "JAMIE & MIKE": ["JAMIE", "MIKE"],
    "CHARLIE, ELIO & DAVE": ["CHARLIE", "ELIO", "DAVE"],
    "CHRIS MCD, JIMBO & ADG": ["CHRIS MCD", "JIMBO", "ADG"],
  }
  if owner in known:
    return known[owner]
  return [owner]


def parse_table(ws) -> list[dict]:
  """Dream League Table: B=pos C=owner D=team E=pts F=GF G=GA."""
  rows: list[dict] = []
  for row in ws.iter_rows(values_only=True):
    vals = list(row)
    pos = vals[1] if len(vals) > 1 else None
    owner = vals[2] if len(vals) > 2 else None
    team = vals[3] if len(vals) > 3 else None
    points = vals[4] if len(vals) > 4 else None
    gf = vals[5] if len(vals) > 5 else None
    ga = vals[6] if len(vals) > 6 else None
    if not isinstance(pos, (int, float)) or not team:
      continue
    team_name = norm_name(team)
    if team_name in SKIP_TEAMS:
      continue
    rows.append(
      {
        "position": int(pos),
        "manager": norm_name(owner),
        "team": team_name,
        "points": int(points),
        "goals_for": int(gf),
        "goals_against": int(ga),
        "season": SEASON,
      }
    )
  return rows


def parse_stats(ws) -> list[dict]:
  teams: list[dict] = []
  current: dict | None = None

  for r_idx, row in enumerate(ws.iter_rows(max_col=14, values_only=True), 1):
    vals = list(row)
    pos_raw = norm_name(vals[1] if len(vals) > 1 else None)
    col_c = norm_name(vals[2] if len(vals) > 2 else None)
    col_d = norm_name(vals[3] if len(vals) > 3 else None)
    cost_raw = vals[4] if len(vals) > 4 else None

    if (
      col_c
      and col_d
      and not pos_raw
      and col_c not in {"PLAYER", "POSITION"}
      and "DREAM LEAGUE" not in col_c
      and cost_raw is None
    ):
      if current and current["players"]:
        teams.append(current)
      current = {"team": col_c, "owner": col_d, "players": []}
      continue

    if not current or pos_raw not in POS_MAP:
      continue

    position = POS_MAP[pos_raw]
    player = norm_player_name(vals[2] if len(vals) > 2 else None)
    club = norm_name(vals[3] if len(vals) > 3 else None)
    if position == "GK":
      if not club:
        continue
      player = club  # GK identity is the club
    elif not player:
      continue

    is_transfer = is_transfer_cost(cost_raw)
    try:
      fa = float(vals[5] or 0)
    except (TypeError, ValueError):
      fa = 0.0

    flag6 = vals[6] if len(vals) > 6 else None
    flag7 = vals[7] if len(vals) > 7 else None
    sold = False
    acquired_date = None
    sold_date = None

    if is_transfer:
      acquired_date = excel_date(flag6)
      sold_date = excel_date(flag7)
      sold = sold_date is not None
    elif norm_name(flag6) == "SOLD":
      sold = True
      sold_date = excel_date(flag7)
    else:
      # Rare: sold marker elsewhere
      if norm_name(flag6) == "SOLD" or norm_name(flag7) == "SOLD":
        sold = True

    auction_cost = None
    if not is_transfer:
      try:
        auction_cost = float(cost_raw) if cost_raw is not None else None
      except (TypeError, ValueError):
        auction_cost = None

    current["players"].append(
      {
        "position": position,
        "player_name": player,
        "club": club,
        "auction_cost": auction_cost,
        "acquired_how": "transfer" if is_transfer else "auction",
        "goals": fa,
        "sold": sold,
        "acquired_date": acquired_date if is_transfer else None,
        "sold_date": sold_date,
        "source_row": r_idx,
      }
    )

  if current and current["players"]:
    teams.append(current)
  return [t for t in teams if t["team"] not in SKIP_TEAMS]


def apply_transfer_sold_dates(squad_blocks: list[dict]) -> None:
  for block in squad_blocks:
    players = block["players"]
    for i, incoming in enumerate(players):
      if incoming["acquired_how"] != "transfer":
        continue
      sold_date = incoming.get("acquired_date")
      if not sold_date:
        continue
      outgoing = None
      for j in range(i - 1, -1, -1):
        prior = players[j]
        if prior["position"] != incoming["position"]:
          continue
        if prior.get("sold_date"):
          break
        outgoing = prior
        break
      if outgoing is None:
        continue
      outgoing_start = outgoing.get("acquired_date") or SEASON_START
      if sold_date >= outgoing_start:
        outgoing["sold_date"] = sold_date
        outgoing["sold"] = True


def sql_join_one_player(indent: str = "") -> list[str]:
  return [
    f"{indent}join lateral (",
    f"{indent}  select p.id",
    f"{indent}  from public.players p",
    f"{indent}  where p.name = v.player_name",
    f"{indent}    and p.position = v.position::public.player_position",
    f"{indent}    and p.club is not distinct from v.club",
    f"{indent}  order by p.created_at asc, p.id asc",
    f"{indent}  limit 1",
    f"{indent}) p on true",
  ]


def seed_released_date(mem: dict) -> str | None:
  if mem.get("sold_date"):
    return mem["sold_date"]
  if mem.get("status") in {"sold", "transferred_out"}:
    return SEASON_END
  return None


def build_extracts(ws_table, ws_stats) -> dict:
  standings = parse_table(ws_table)
  squad_blocks = parse_stats(ws_stats)
  apply_transfer_sold_dates(squad_blocks)

  teams = []
  managers = []
  for row in standings:
    mgrs = split_managers(row["manager"])
    teams.append(
      {
        "team": row["team"],
        "manager": row["manager"],
        "managers": mgrs,
        "placeholder": False,
        "in_league_table": True,
      }
    )
    for display_name in mgrs:
      managers.append({"display_name": display_name, "teams": [row["team"]]})

  by_team = {t["team"]: t for t in squad_blocks}
  players: dict[tuple[str, str, str], dict] = {}
  gk_clubs: dict[str, dict] = {}
  squad_memberships: list[dict] = []
  gk_memberships: list[dict] = []

  for block in squad_blocks:
    team = block["team"]
    owner = block["owner"]
    for p in block["players"]:
      sold_date = p.get("sold_date")
      status = "sold" if p["sold"] else "active"
      if p["position"] == "GK":
        club = p["club"]
        gk_clubs[club] = {"name": club}
        if p["acquired_how"] == "transfer" and sold_date:
          status = "transferred_out"
        gk_memberships.append(
          {
            "id": f"{team}::GK::{club}::r{p['source_row']}",
            "team": team,
            "manager": owner,
            "goalkeeper_club": club,
            "acquired_how": p["acquired_how"],
            "auction_cost": p["auction_cost"],
            "status": status,
            "acquired_date": p.get("acquired_date"),
            "sold_date": sold_date,
            "goals_against_while_owned": int(p["goals"]),
            "col_i_flag": None,
            "source_row": p["source_row"],
          }
        )
      else:
        key = (p["player_name"], p["club"], p["position"])
        players[key] = {
          "key": f"{p['player_name']}::{p['club']}",
          "name": p["player_name"],
          "club": p["club"],
          "position": p["position"],
        }
        squad_memberships.append(
          {
            "id": (
              f"{team}::{p['player_name']}::{p['club']}::r{p['source_row']}"
            ),
            "team": team,
            "manager": owner,
            "player_key": f"{p['player_name']}::{p['club']}",
            "player_name": p["player_name"],
            "club": p["club"],
            "position": p["position"],
            "acquired_how": p["acquired_how"],
            "auction_cost": p["auction_cost"],
            "status": status,
            "acquired_date": p.get("acquired_date"),
            "sold_date": sold_date,
            "goals_for_while_owned": int(p["goals"]),
            "col_i_flag": None,
            "source_row": p["source_row"],
          }
        )

  bad = []
  for row in standings:
    block = by_team.get(row["team"])
    if not block:
      bad.append({"team": row["team"], "reason": "missing_stats_block"})
      continue
    gf = sum(int(p["goals"]) for p in block["players"] if p["position"] != "GK")
    ga = sum(int(p["goals"]) for p in block["players"] if p["position"] == "GK")
    if gf != row["goals_for"] or ga != row["goals_against"]:
      bad.append(
        {
          "team": row["team"],
          "stats_gf": gf,
          "table_gf": row["goals_for"],
          "stats_ga": ga,
          "table_ga": row["goals_against"],
        }
      )

  season = {
    "name": SEASON,
    "label": "26/27",
    "league_slug": LEAGUE_SLUG,
    "league_name": LEAGUE_NAME,
    "starts_on": SEASON_START,
    "ends_on": SEASON_END,
    "is_active": True,
    "source_file": SOURCE_FILE,
    "as_of": "2026-12-14 catch-up (workbook through Sunday 13 Dec)",
    "team_count_in_table": len(standings),
    "notes": [
      "Community: Dream League (slug dream-league).",
      "Catch-up extract through Sunday 13 Dec 2026 before Goal API cutover.",
      "Skipped I ROBOT.",
      "Cup empty until February.",
    ],
    "verification": {
      "all_table_rows_match_summed_membership_stats": len(bad) == 0,
      "ok": len(standings) - len(bad),
      "bad": bad,
    },
    "outfield_membership_count": len(squad_memberships),
    "goalkeeper_membership_count": len(gk_memberships),
    "goal_events_estimate": sum(
      int(m["goals_for_while_owned"] or 0) for m in squad_memberships
    )
    + sum(int(m["goals_against_while_owned"] or 0) for m in gk_memberships),
  }

  write_json("season.json", season)
  write_json("teams.json", {"season": SEASON, "count": len(teams), "teams": teams})
  write_json(
    "managers.json",
    {
      "season": SEASON,
      "rule": "One login per person; a team may have multiple managers.",
      "count": len(managers),
      "managers": managers,
    },
  )
  write_json(
    "table_snapshot.json",
    {
      "season": SEASON,
      "as_of": "2026-12-14 catch-up (workbook through Sunday 13 Dec)",
      "standings": standings,
    },
  )
  write_json(
    "players.json",
    {
      "season": SEASON,
      "count": len(players),
      "players": sorted(
        players.values(), key=lambda p: (p["position"], p["name"], p["club"])
      ),
    },
  )
  write_json(
    "goalkeeper_clubs.json",
    {
      "season": SEASON,
      "count": len(gk_clubs),
      "clubs": sorted(gk_clubs.values(), key=lambda c: c["name"]),
    },
  )
  write_json(
    "squad_memberships.json",
    {
      "season": SEASON,
      "note": "Outfield squad_memberships only.",
      "count": len(squad_memberships),
      "memberships": squad_memberships,
    },
  )
  write_json(
    "goalkeeper_memberships.json",
    {
      "season": SEASON,
      "note": "goalkeeper_memberships (PRD §4).",
      "count": len(gk_memberships),
      "memberships": gk_memberships,
    },
  )

  active_outfield = [m for m in squad_memberships if m["status"] == "active"]
  active_gk = [m for m in gk_memberships if m["status"] == "active"]
  write_json(
    "active_squads.json",
    {
      "season": SEASON,
      "outfield": active_outfield,
      "goalkeepers": active_gk,
    },
  )

  if bad:
    raise SystemExit(f"Stats↔Table mismatch: {bad}")

  return {
    "season": season,
    "teams": teams,
    "players": sorted(
      players.values(), key=lambda p: (p["position"], p["name"], p["club"])
    ),
    "gk_clubs": sorted(gk_clubs.values(), key=lambda c: c["name"]),
    "squad": squad_memberships,
    "gk_mems": gk_memberships,
  }


def generate_seed(payload: dict) -> None:
  season = payload["season"]
  teams = payload["teams"]
  players = payload["players"]
  gk_clubs = payload["gk_clubs"]
  squad = payload["squad"]
  gk_mems = payload["gk_mems"]

  lines: list[str] = []
  a = lines.append
  league_id_expr = (
    f"(select id from public.leagues where slug = {sql_str(LEAGUE_SLUG)})"
  )

  a("-- Auto-generated seed for Dream League 2026/2027 (ACTIVE)")
  a("-- Community slug: dream-league")
  a("-- Source: DreamLeague26-27.xlsx catch-up through Sunday 13 Dec 2026")
  a("-- Apply AFTER multi-league foundation migrations.")
  a("-- goal_events expanded from spreadsheet FOR/AGAINST (not match-dated).")
  a("-- Skips I ROBOT. Empty cup.")
  a("")
  a("begin;")
  a("")
  a("insert into public.leagues (slug, name)")
  a(f"values ({sql_str(LEAGUE_SLUG)}, {sql_str(LEAGUE_NAME)})")
  a("on conflict (slug) do nothing;")
  a("")
  a("update public.seasons")
  a("set is_active = false")
  a(f"where league_id = {league_id_expr}")
  a("  and is_active = true;")
  a("")
  a("delete from public.seasons")
  a(f"where name = {sql_str(SEASON)}")
  a(f"  and league_id = {league_id_expr};")
  a("")
  a("insert into public.seasons (league_id, name, starts_on, ends_on, is_active)")
  a(
    f"select id, {sql_str(SEASON)}, {sql_str(season['starts_on'])}, "
    f"{sql_str(season['ends_on'])}, true"
  )
  a("from public.leagues")
  a(f"where slug = {sql_str(LEAGUE_SLUG)};")
  a("")

  a("insert into public.teams (season_id, name)")
  a("select s.id, v.team_name")
  a("from public.seasons s")
  a("cross join (values")
  for i, team in enumerate(teams):
    comma = "," if i < len(teams) - 1 else ""
    a(f"  ({sql_str(team['team'])}){comma}")
  a(") as v(team_name)")
  a(f"where s.name = {sql_str(SEASON)} and s.league_id = {league_id_expr};")
  a("")

  mgr_rows: list[tuple[str, str]] = []
  for team in teams:
    for manager in team["managers"]:
      mgr_rows.append((team["team"], manager))

  a("insert into public.team_managers (team_id, profile_id, display_name)")
  a("select t.id, null, v.display_name")
  a("from public.teams t")
  a(
    "join public.seasons s on s.id = t.season_id "
    f"and s.name = {sql_str(SEASON)} and s.league_id = {league_id_expr}"
  )
  a("join (values")
  for i, (team_name, display_name) in enumerate(mgr_rows):
    comma = "," if i < len(mgr_rows) - 1 else ""
    a(f"  ({sql_str(team_name)}, {sql_str(display_name)}){comma}")
  a(") as v(team_name, display_name) on v.team_name = t.name;")
  a("")

  a("insert into public.goalkeeper_clubs (name)")
  a("select club_name from (values")
  for i, club in enumerate(gk_clubs):
    comma = "," if i < len(gk_clubs) - 1 else ""
    a(f"  ({sql_str(club['name'])}){comma}")
  a(") as v(club_name)")
  a("on conflict (name) do nothing;")
  a("")

  a("insert into public.players (name, club, position)")
  a("select v.name, v.club, v.position::public.player_position")
  a("from (values")
  for i, player in enumerate(players):
    comma = "," if i < len(players) - 1 else ""
    a(
      f"  ({sql_str(player['name'])}, {sql_str(player['club'])}, "
      f"{sql_str(player['position'])}){comma}"
    )
  a(") as v(name, club, position)")
  a("where not exists (")
  a("  select 1 from public.players p")
  a("  where p.name = v.name")
  a("    and p.position = v.position::public.player_position")
  a("    and p.club is not distinct from v.club")
  a(");")
  a("")

  a("insert into public.squad_memberships (")
  a("  season_id, team_id, player_id, acquired_at, released_at")
  a(")")
  a("select s.id, t.id, p.id,")
  a(
    f"  (coalesce(v.acquired_date, {sql_str(SEASON_START)}) "
    f"|| 'T00:00:00.000Z')::timestamptz,"
  )
  a("  case")
  a("    when v.sold_date is null then null")
  a("    else (v.sold_date || 'T23:59:59.000Z')::timestamptz")
  a("  end")
  a("from public.seasons s")
  a(
    f"join public.teams t on t.season_id = s.id and s.name = {sql_str(SEASON)} "
    f"and s.league_id = {league_id_expr}"
  )
  a("join (values")
  for i, mem in enumerate(squad):
    comma = "," if i < len(squad) - 1 else ""
    a(
      f"  ({sql_str(mem['team'])}, {sql_str(mem['player_name'])}, "
      f"{sql_str(mem['club'])}, {sql_str(mem['position'])}, "
      f"{sql_str(mem['acquired_date'])}, "
      f"{sql_str(seed_released_date(mem))}){comma}"
    )
  a(
    ") as v(team_name, player_name, club, position, acquired_date, sold_date)"
  )
  a("  on v.team_name = t.name")
  for line in sql_join_one_player():
    a(line)
  a(";")
  a("")

  a("insert into public.goalkeeper_memberships (")
  a("  season_id, team_id, goalkeeper_club_id, acquired_at, released_at")
  a(")")
  a("select s.id, t.id, g.id,")
  a(
    f"  (coalesce(v.acquired_date, {sql_str(SEASON_START)}) "
    f"|| 'T00:00:00.000Z')::timestamptz,"
  )
  a("  case")
  a("    when v.sold_date is null then null")
  a("    else (v.sold_date || 'T23:59:59.000Z')::timestamptz")
  a("  end")
  a("from public.seasons s")
  a(
    f"join public.teams t on t.season_id = s.id and s.name = {sql_str(SEASON)} "
    f"and s.league_id = {league_id_expr}"
  )
  a("join (values")
  for i, mem in enumerate(gk_mems):
    comma = "," if i < len(gk_mems) - 1 else ""
    a(
      f"  ({sql_str(mem['team'])}, {sql_str(mem['goalkeeper_club'])}, "
      f"{sql_str(mem['acquired_date'])}, "
      f"{sql_str(seed_released_date(mem))}){comma}"
    )
  a(") as v(team_name, club_name, acquired_date, sold_date)")
  a("  on v.team_name = t.name")
  a("join public.goalkeeper_clubs g on g.name = v.club_name;")
  a("")

  outfield_goal_rows: list[tuple] = []
  for mem in squad:
    gf = int(mem["goals_for_while_owned"] or 0)
    for _ in range(gf):
      outfield_goal_rows.append(
        (
          mem["team"],
          mem["player_name"],
          mem["club"],
          mem["position"],
          mem["acquired_date"],
        )
      )

  a("insert into public.goal_events (")
  a(
    "  season_id, team_id, event_type, player_id, goalkeeper_club_id, "
    "occurred_on, notes, source"
  )
  a(")")
  a("select s.id, t.id, 'outfield_goal'::public.goal_event_type, p.id, null,")
  a(f"  coalesce(v.acquired_date, {sql_str(SEASON_START)})::date,")
  a(
    "  'import: expanded from spreadsheet cumulative FOR (ownership stint)',"
  )
  a("  'import'::public.goal_event_source")
  a("from public.seasons s")
  a(
    f"join public.teams t on t.season_id = s.id and s.name = {sql_str(SEASON)} "
    f"and s.league_id = {league_id_expr}"
  )
  a("join (values")
  for i, row in enumerate(outfield_goal_rows):
    comma = "," if i < len(outfield_goal_rows) - 1 else ""
    team, name, club, position, acquired = row
    a(
      f"  ({sql_str(team)}, {sql_str(name)}, {sql_str(club)}, "
      f"{sql_str(position)}, {sql_str(acquired)}){comma}"
    )
  a(") as v(team_name, player_name, club, position, acquired_date)")
  a("  on v.team_name = t.name")
  for line in sql_join_one_player():
    a(line)
  a(";")
  a("")

  gk_goal_rows: list[tuple] = []
  for mem in gk_mems:
    ga = int(mem["goals_against_while_owned"] or 0)
    for _ in range(ga):
      gk_goal_rows.append(
        (mem["team"], mem["goalkeeper_club"], mem["acquired_date"])
      )

  a("insert into public.goal_events (")
  a(
    "  season_id, team_id, event_type, player_id, goalkeeper_club_id, "
    "occurred_on, notes, source"
  )
  a(")")
  a("select s.id, t.id, 'gk_conceded'::public.goal_event_type, null, g.id,")
  a(f"  coalesce(v.acquired_date, {sql_str(SEASON_START)})::date,")
  a(
    "  'import: expanded from spreadsheet cumulative AGAINST "
    "(GK ownership stint)',"
  )
  a("  'import'::public.goal_event_source")
  a("from public.seasons s")
  a(
    f"join public.teams t on t.season_id = s.id and s.name = {sql_str(SEASON)} "
    f"and s.league_id = {league_id_expr}"
  )
  a("join (values")
  for i, row in enumerate(gk_goal_rows):
    comma = "," if i < len(gk_goal_rows) - 1 else ""
    team, club, acquired = row
    a(f"  ({sql_str(team)}, {sql_str(club)}, {sql_str(acquired)}){comma}")
  a(") as v(team_name, club_name, acquired_date)")
  a("  on v.team_name = t.name")
  a("join public.goalkeeper_clubs g on g.name = v.club_name;")
  a("")

  a(
    "-- Re-link Bryn → DURHAM DYNAMO after catch-up recreate "
    "(profile_id starts null)."
  )
  a("update public.team_managers tm")
  a("set profile_id = u.id")
  a("from public.teams t")
  a("join public.seasons s on s.id = t.season_id")
  a("join public.leagues l on l.id = s.league_id")
  a("join auth.users u on lower(u.email) = lower('bryn.coombe@hotmail.com')")
  a("where tm.team_id = t.id")
  a("  and t.name = 'DURHAM DYNAMO'")
  a(f"  and l.slug = {sql_str(LEAGUE_SLUG)}")
  a(f"  and s.name = {sql_str(SEASON)}")
  a("  and tm.display_name = 'BRYN COOMBE';")
  a("")

  a("commit;")
  a("")
  a(
    f"-- Expected: {len(teams)} teams, {len(squad)} outfield memberships, "
    f"{len(gk_mems)} GK memberships,"
  )
  a(
    f"-- {len(outfield_goal_rows)} outfield + {len(gk_goal_rows)} GK "
    f"goal_events. Cup empty. Season ACTIVE."
  )

  OUT.write_text("\n".join(lines) + "\n")
  print(
    f"Wrote extracts → {DATA} and {OUT} ({len(lines)} lines); "
    f"events={len(outfield_goal_rows) + len(gk_goal_rows)}"
  )


def main() -> None:
  if not XLSX.exists():
    raise SystemExit(f"Missing workbook: {XLSX}")
  wb = load_workbook(XLSX, read_only=True, data_only=True)
  payload = build_extracts(wb["Table"], wb["Stats"])
  generate_seed(payload)
  print(
    "Table top:",
    payload["teams"][0]["team"] if payload["teams"] else None,
  )


if __name__ == "__main__":
  main()
