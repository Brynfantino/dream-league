#!/usr/bin/env python3
"""Extract Dream League Founders 2025/26 (inactive / final) from DL25-26.xlsx.

Community: dream-league-founders. Franchise DYNAMO DURHAM kept as workbook
name (distinct from live DURHAM DYNAMO). BETTER TOGETHER is the 2025/26 name
for the Edinburgh Stealers / Perfidious Stirling continuity chain.
Season is inserted is_active=false — does not touch Founders 2026/27 active.
Cup cells use form "x (y-z)" — x = weekend net (GF−GA), y = GF, z = GA.
"""

from __future__ import annotations

import json
import re
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data-2025-26-founders"
OUT = ROOT / "seed_2025_26_founders.sql"
XLSX = DATA / "DL25-26.xlsx"

SEASON = "2025/2026"
SEASON_LABEL = "25/26"
SEASON_START = "2025-08-01"
SEASON_END = "2026-05-31"
SOURCE_FILE = "DL25-26.xlsx"
LEAGUE_SLUG = "dream-league-founders"
LEAGUE_NAME = "Dream League Founders"

POS_MAP = {
  "GOALKEEPER": "GK",
  "DEFENDER": "DEF",
  "MIDFIELDER": "MID",
  "FORWARD": "FWD",
}

CUP_SCORE_RE = re.compile(
  r"^(-?\d+)\s*\(\s*(\d+)\s*-\s*(\d+)\s*\)\s*$"
)


def norm_name(value: object) -> str:
  text = str(value or "").strip().upper()
  text = re.sub(r"\s+", " ", text)
  return text


def sql_str(value: str | None) -> str:
  if value is None:
    return "null"
  return "'" + str(value).replace("'", "''") + "'"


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


def normalize_season_date(value: str | None) -> str | None:
  """Keep dates inside the season window.

  Workbooks sometimes store Jan–May with the wrong calendar year
  (e.g. 2025-01-12 during a 2025/26 season that starts 2025-08-01).
  When year+1 lands in-season, prefer that correction.
  """
  if not value:
    return None
  if SEASON_START <= value <= SEASON_END:
    return value
  try:
    year_s, month_s, day_s = value.split("-", 2)
    bumped = f"{int(year_s) + 1:04d}-{month_s}-{day_s}"
  except ValueError:
    return None
  if SEASON_START <= bumped <= SEASON_END:
    return bumped
  return None


def parse_table(ws) -> list[dict]:
  rows: list[dict] = []
  for row in ws.iter_rows(values_only=True):
    vals = list(row)
    pos = vals[1] if len(vals) > 1 else None
    owner = vals[2] if len(vals) > 2 else None
    team = vals[4] if len(vals) > 4 else None
    points = vals[5] if len(vals) > 5 else None
    gf = vals[6] if len(vals) > 6 else None
    ga = vals[7] if len(vals) > 7 else None
    if not isinstance(pos, (int, float)) or not team:
      continue
    rows.append(
      {
        "position": int(pos),
        "owner": norm_name(owner),
        "team": norm_name(team),
        "points": int(points),
        "goals_for": int(gf),
        "goals_against": int(ga),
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
    player = norm_name(vals[2] if len(vals) > 2 else None)
    if not player:
      continue

    club = norm_name(vals[3] if len(vals) > 3 else None)
    cost_text = str(cost_raw).strip().upper() if cost_raw is not None else ""
    is_transfer = cost_text == "TRANSFER"
    try:
      fa = float(vals[5] or 0)
    except (TypeError, ValueError):
      fa = 0.0
    sold = norm_name(vals[6] if len(vals) > 6 else None) == "SOLD"
    acquired_date = normalize_season_date(
      excel_date(vals[7] if len(vals) > 7 else None)
    )

    auction_cost = None
    if not is_transfer:
      try:
        auction_cost = float(cost_raw) if cost_raw is not None else None
      except (TypeError, ValueError):
        auction_cost = None

    current["players"].append(
      {
        "position": POS_MAP[pos_raw],
        "player_name": player,
        "club": club,
        "auction_cost": auction_cost,
        "acquired_how": "transfer" if is_transfer else "auction",
        "goals": fa,
        "sold": sold,
        "acquired_date": acquired_date if is_transfer else None,
        "source_row": r_idx,
      }
    )

  if current and current["players"]:
    teams.append(current)
  return teams


def apply_transfer_sold_dates(squad_blocks: list[dict]) -> None:
  """Close the previous same-position stint when a TRANSFER arrives.

  Prefer an explicitly SOLD prior row; if the workbook omitted SOLD (common
  on chained GK transfers), still close the most recent open stint so we
  never leave two active goalkeepers on one team.
  """
  for block in squad_blocks:
    players = block["players"]
    for i, incoming in enumerate(players):
      if incoming["acquired_how"] != "transfer":
        continue
      sold_date = normalize_season_date(incoming.get("acquired_date"))
      if not sold_date:
        continue

      outgoing = None
      for j in range(i - 1, -1, -1):
        prior = players[j]
        if prior["position"] != incoming["position"]:
          continue
        if prior.get("sold_date"):
          # Already closed by an earlier transfer in the chain.
          break
        outgoing = prior
        break

      if outgoing is None:
        continue

      outgoing_start = outgoing.get("acquired_date") or SEASON_START
      if sold_date >= outgoing_start:
        outgoing["sold_date"] = sold_date
        outgoing["sold"] = True
      else:
        outgoing["sold_date"] = None


def parse_cup_score_cell(
  value: object,
) -> tuple[int | None, int | None, int | None]:
  """Parse 'x (y-z)' → (net points, goals for, goals against)."""
  if value == "" or value is None:
    return None, None, None
  if isinstance(value, (int, float)) and not isinstance(value, bool):
    return int(value), None, None
  text = str(value).strip()
  match = CUP_SCORE_RE.match(text)
  if match:
    return int(match.group(1)), int(match.group(2)), int(match.group(3))
  lead = re.match(r"^(-?\d+)", text)
  if lead:
    return int(lead.group(1)), None, None
  return None, None, None


def parse_cup(ws) -> tuple[list[dict], str | None]:
  ties: list[dict] = []
  round_name = "Unknown"
  game_n = 0
  winner: str | None = None
  expect_winner = False

  for r_idx, row in enumerate(ws.iter_rows(max_col=6, values_only=True), 1):
    vals = list(row)
    a = str(vals[0] or "").strip()
    b = vals[1] if len(vals) > 1 else None
    c = vals[2] if len(vals) > 2 else None
    d = str(vals[3] or "").strip() if len(vals) > 3 else ""

    if expect_winner and a and not d:
      winner = norm_name(a)
      expect_winner = False
      continue

    b_empty = b is None or b == ""
    c_empty = c is None or c == ""
    if a and not d and b_empty and c_empty:
      label = a.strip()
      if label.lower().startswith("dream league cup"):
        continue
      if label.lower() == "winner":
        expect_winner = True
        continue
      round_name = label
      continue

    if not a or not d:
      continue

    home = norm_name(a)
    away = norm_name(d)
    home_score, home_gf, home_ga = parse_cup_score_cell(b)
    away_score, away_gf, away_ga = parse_cup_score_cell(c)
    game_n += 1
    ties.append(
      {
        "competition": "dream_league_cup",
        "round_name": round_name,
        "slot": f"Game {game_n}",
        "home_team": home,
        "away_team": away,
        "home_name": home,
        "away_name": away,
        "home_score": home_score,
        "away_score": away_score,
        "home_gf": home_gf,
        "home_ga": home_ga,
        "away_gf": away_gf,
        "away_ga": away_ga,
        "played_on": None,
        "source_row": r_idx,
      }
    )
  return ties, winner


def build_extracts(ws_table, ws_stats, ws_cup) -> dict:
  standings = parse_table(ws_table)
  squad_blocks = parse_stats(ws_stats)
  apply_transfer_sold_dates(squad_blocks)
  cup_ties, cup_winner = parse_cup(ws_cup)

  teams = []
  managers = []
  for row in standings:
    teams.append(
      {
        "team": row["team"],
        "manager": row["owner"],
        "managers": [row["owner"]],
        "placeholder": False,
        "in_league_table": True,
      }
    )
    managers.append({"team": row["team"], "display_name": row["owner"]})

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
      if p["position"] == "GK":
        club = p["club"]
        gk_clubs[club] = {"name": club}
        gk_memberships.append(
          {
            "id": f"{team}::{club}::r{p['source_row']}",
            "team": team,
            "manager": owner,
            "goalkeeper_club": club,
            "goalkeeper_player_name": p["player_name"],
            "acquired_how": p["acquired_how"],
            "auction_cost": p["auction_cost"],
            "status": "sold" if p["sold"] else "active",
            "acquired_date": p.get("acquired_date"),
            "sold_date": sold_date,
            "goals_against_while_owned": int(p["goals"]),
            "source_row": p["source_row"],
          }
        )
      else:
        key = (p["player_name"], p["club"], p["position"])
        players[key] = {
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
            "status": "sold" if p["sold"] else "active",
            "acquired_date": p.get("acquired_date"),
            "sold_date": sold_date,
            "goals_for_while_owned": int(p["goals"]),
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

  if not cup_winner:
    raise SystemExit("Cup Winner cell missing")
  if not cup_ties:
    raise SystemExit("Cup ties missing")

  champion = standings[0]["team"] if standings else None
  if not champion:
    raise SystemExit("Empty table")

  season = {
    "name": SEASON,
    "label": "Dream League Founders 2025/26",
    "league_slug": LEAGUE_SLUG,
    "league_name": LEAGUE_NAME,
    "starts_on": SEASON_START,
    "ends_on": SEASON_END,
    "is_active": False,
    "source_file": SOURCE_FILE,
    "team_count_in_table": len(standings),
    "champions": champion,
    "cup_winners": cup_winner,
    "notes": [
      "Community: Dream League Founders (slug dream-league-founders).",
      "INACTIVE final season — does not change Founders 2026/2027 active.",
      "Franchise DYNAMO DURHAM kept as workbook name (not DURHAM DYNAMO).",
      "BETTER TOGETHER continues as EDINBURGH STEALERS / PERFIDIOUS STIRLING.",
      "Cup scores from workbook x (y-z) cells.",
      "Transfer acquired_date from Stats Effective Date; sold_date from "
      "adjacent same-position TRANSFER when present, else closed at ends_on "
      "in SQL for unique-active constraints.",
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

  honours = {
    "season": SEASON,
    "honours": [
      {
        "title": "League Champions",
        "team": champion,
        "season_label": SEASON_LABEL,
      },
      {
        "title": "Cup Winners",
        "team": cup_winner,
        "season_label": SEASON_LABEL,
      },
    ],
  }

  write_json("season.json", season)
  write_json("teams.json", {"season": SEASON, "teams": teams})
  write_json("managers.json", {"season": SEASON, "managers": managers})
  write_json("table_snapshot.json", {"season": SEASON, "standings": standings})
  write_json(
    "players.json",
    {
      "season": SEASON,
      "players": sorted(
        players.values(), key=lambda p: (p["position"], p["name"], p["club"])
      ),
    },
  )
  write_json(
    "goalkeeper_clubs.json",
    {
      "season": SEASON,
      "clubs": sorted(gk_clubs.values(), key=lambda c: c["name"]),
    },
  )
  write_json(
    "squad_memberships.json",
    {
      "season": SEASON,
      "count": len(squad_memberships),
      "memberships": squad_memberships,
    },
  )
  write_json(
    "goalkeeper_memberships.json",
    {
      "season": SEASON,
      "count": len(gk_memberships),
      "memberships": gk_memberships,
    },
  )
  write_json(
    "cup_dream_league.json",
    {
      "competition": "Dream League Cup",
      "season": SEASON,
      "status": "complete",
      "winner": cup_winner,
      "winner_source": "workbook Winner cell",
      "ties": cup_ties,
    },
  )
  write_json("honours.json", honours)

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
    "cup": cup_ties,
    "honours": honours["honours"],
  }


def seed_released_date(mem: dict) -> str | None:
  if mem.get("sold_date"):
    return mem["sold_date"]
  if mem.get("status") == "sold":
    return SEASON_END
  return None


def generate_seed(payload: dict) -> None:
  season = payload["season"]
  teams = payload["teams"]
  players = payload["players"]
  gk_clubs = payload["gk_clubs"]
  squad = payload["squad"]
  gk_mems = payload["gk_mems"]
  cup = payload["cup"]
  honours = payload["honours"]

  lines: list[str] = []
  a = lines.append
  league_id_expr = (
    f"(select id from public.leagues where slug = {sql_str(LEAGUE_SLUG)})"
  )

  a("-- Auto-generated seed for Dream League Founders 2025/2026 (INACTIVE)")
  a("-- Community slug: dream-league-founders")
  a("-- Apply AFTER multi-league foundation + cup_ties migrations.")
  a("-- DYNAMO DURHAM kept as workbook franchise name.")
  a("-- Does not touch live dream-league or Founders 2026/2027 active.")
  a("-- goal_events expanded from spreadsheet FOR/AGAINST (not match-dated).")
  a("-- Player joins use LIMIT 1 against spelling-merge peer ids.")
  a("")
  a("begin;")
  a("")
  a("insert into public.leagues (slug, name)")
  a(f"values ({sql_str(LEAGUE_SLUG)}, {sql_str(LEAGUE_NAME)})")
  a("on conflict (slug) do nothing;")
  a("")
  a("delete from public.seasons")
  a(f"where name = {sql_str(SEASON)}")
  a(f"  and league_id = {league_id_expr};")
  a("")
  a("insert into public.seasons (league_id, name, starts_on, ends_on, is_active)")
  a(
    f"select id, {sql_str(SEASON)}, {sql_str(season['starts_on'])}, "
    f"{sql_str(season['ends_on'])}, false"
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
    "occurred_on, notes"
  )
  a(")")
  a("select s.id, t.id, 'outfield_goal'::public.goal_event_type, p.id, null,")
  a(f"  coalesce(v.acquired_date, {sql_str(SEASON_START)})::date,")
  a(
    "  'import: expanded from spreadsheet cumulative FOR (ownership stint)'"
  )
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
    "occurred_on, notes"
  )
  a(")")
  a("select s.id, t.id, 'gk_conceded'::public.goal_event_type, null, g.id,")
  a(f"  coalesce(v.acquired_date, {sql_str(SEASON_START)})::date,")
  a(
    "  'import: expanded from spreadsheet cumulative AGAINST "
    "(GK ownership stint)'"
  )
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

  a("insert into public.cup_ties (")
  a(
    "  season_id, competition, round_name, home_team_id, away_team_id, "
    "home_name, away_name, home_score, away_score, "
    "home_gf, home_ga, away_gf, away_ga, played_on"
  )
  a(")")
  a("select s.id, v.competition, v.round_name,")
  a("  ht.id, at.id, v.home_name, v.away_name,")
  a("  v.home_score, v.away_score,")
  a("  v.home_gf, v.home_ga, v.away_gf, v.away_ga,")
  a("  v.played_on::date")
  a("from public.seasons s")
  a("join (values")
  for i, tie in enumerate(cup):
    comma = "," if i < len(cup) - 1 else ""
    a(
      "  ("
      f"{sql_str(tie['competition'])}, {sql_str(tie['round_name'])}, "
      f"{sql_str(tie['home_team'])}, {sql_str(tie['away_team'])}, "
      f"{sql_str(tie['home_name'])}, {sql_str(tie['away_name'])}, "
      f"{tie['home_score'] if tie['home_score'] is not None else 'null'}, "
      f"{tie['away_score'] if tie['away_score'] is not None else 'null'}, "
      f"{tie['home_gf'] if tie['home_gf'] is not None else 'null'}, "
      f"{tie['home_ga'] if tie['home_ga'] is not None else 'null'}, "
      f"{tie['away_gf'] if tie['away_gf'] is not None else 'null'}, "
      f"{tie['away_ga'] if tie['away_ga'] is not None else 'null'}, "
      f"{sql_str(tie.get('played_on'))}"
      f"){comma}"
    )
  a(
    ") as v(competition, round_name, home_team, away_team, "
    "home_name, away_name, home_score, away_score, "
    "home_gf, home_ga, away_gf, away_ga, played_on)"
  )
  a(f"  on s.name = {sql_str(SEASON)} and s.league_id = {league_id_expr}")
  a("left join public.teams ht")
  a("  on ht.season_id = s.id and ht.name = v.home_team")
  a("left join public.teams at")
  a("  on at.season_id = s.id and at.name = v.away_team;")
  a("")

  a("insert into public.honours (season_id, team_id, title, season_label)")
  a("select s.id, t.id, v.title, v.season_label")
  a("from public.seasons s")
  a("join (values")
  for i, honour in enumerate(honours):
    comma = "," if i < len(honours) - 1 else ""
    a(
      f"  ({sql_str(honour['team'])}, {sql_str(honour['title'])}, "
      f"{sql_str(honour['season_label'])}){comma}"
    )
  a(") as v(team_name, title, season_label)")
  a(f"  on s.name = {sql_str(SEASON)} and s.league_id = {league_id_expr}")
  a("join public.teams t on t.season_id = s.id and t.name = v.team_name;")
  a("")

  a("commit;")
  a("")
  a(
    f"-- Expected: {len(teams)} teams, {len(squad)} outfield memberships, "
    f"{len(gk_mems)} GK memberships,"
  )
  a(
    f"-- {len(outfield_goal_rows)} outfield + {len(gk_goal_rows)} GK "
    f"goal_events, {len(cup)} cup ties, {len(honours)} honours. "
    f"Season INACTIVE."
  )

  OUT.write_text("\n".join(lines) + "\n")
  print(
    f"Wrote extracts → {DATA} and {OUT} ({len(lines)} lines); "
    f"events={len(outfield_goal_rows) + len(gk_goal_rows)} "
    f"cup={len(cup)} honours={len(honours)}"
  )


def main() -> None:
  if not XLSX.exists():
    raise SystemExit(f"Missing workbook: {XLSX}")
  wb = load_workbook(XLSX, read_only=True, data_only=True)
  payload = build_extracts(wb["Table"], wb["Stats"], wb["Cup"])
  generate_seed(payload)


if __name__ == "__main__":
  main()
