#!/usr/bin/env python3
"""Extract Dream League Founders historical seasons 2011/12–2024/25.

Inactive seasons only — does not touch Founders 2026/27 active or live
dream-league. Supports .xls (xlrd) and .xlsx (openpyxl).

Table layouts:
  A) POSITION, OWNER, TEAM, POINTS, FOR, AGAINST  (2011–24 workbooks)
  B) POSITION, OWNER, blank/#VALUE!, TEAM, POINTS, FOR, AGAINST (2025/26+)

2019/20 cup is null and void (COVID) — early-round ties kept, no Cup Winners.
Early cups may use a blank "Winners" row; winner is inferred from Final/Replay.

Run all:
  python3 scripts/import-season/extract_and_seed_founders_historical.py

One season:
  python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2011/2012
"""

from __future__ import annotations

import argparse
import json
import re
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent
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


@dataclass(frozen=True)
class SeasonSpec:
  season: str
  label: str
  starts_on: str
  ends_on: str
  data_dir: str
  workbook: str
  kind: str  # xls | xlsx
  cup_void: bool = False
  emit_undated: bool = False


SEASONS: list[SeasonSpec] = [
  SeasonSpec(
    "2011/2012",
    "11/12",
    "2011-08-01",
    "2012-05-31",
    "data-2011-12-founders",
    "DL11-12.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2012/2013",
    "12/13",
    "2012-08-01",
    "2013-05-31",
    "data-2012-13-founders",
    "DL12-13.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2013/2014",
    "13/14",
    "2013-08-01",
    "2014-05-31",
    "data-2013-14-founders",
    "DL13-14.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2014/2015",
    "14/15",
    "2014-08-01",
    "2015-05-31",
    "data-2014-15-founders",
    "DL14-15.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2015/2016",
    "15/16",
    "2015-08-01",
    "2016-05-31",
    "data-2015-16-founders",
    "DL15-16.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2016/2017",
    "16/17",
    "2016-08-01",
    "2017-05-31",
    "data-2016-17-founders",
    "DL16-17.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2017/2018",
    "17/18",
    "2017-08-01",
    "2018-05-31",
    "data-2017-18-founders",
    "DL17-18.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2019/2020",
    "19/20",
    "2019-08-01",
    "2020-05-31",
    "data-2019-20-founders",
    "DL19-20.xls",
    "xls",
    cup_void=True,
    emit_undated=True,
  ),
  SeasonSpec(
    "2020/2021",
    "20/21",
    "2020-08-01",
    "2021-05-31",
    "data-2020-21-founders",
    "DL20-21.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2021/2022",
    "21/22",
    "2021-08-01",
    "2022-05-31",
    "data-2021-22-founders",
    "DL21-22.xls",
    "xls",
    emit_undated=True,
  ),
  SeasonSpec(
    "2022/2023",
    "22/23",
    "2022-08-01",
    "2023-05-31",
    "data-2022-23-founders",
    "DL22-23.xlsx",
    "xlsx",
    emit_undated=True,
  ),
  SeasonSpec(
    "2023/2024",
    "23/24",
    "2023-08-01",
    "2024-05-31",
    "data-2023-24-founders",
    "DL23-24.xlsx",
    "xlsx",
    emit_undated=True,
  ),
  SeasonSpec(
    "2024/2025",
    "24/25",
    "2024-08-01",
    "2025-05-31",
    "data-2024-25-founders",
    "DL24-25.xlsx",
    "xlsx",
    # Has Effective Dates on Stats — Franchise History derives dated transfers.
  ),
]


# Workbook typos / casing variants → table team name.
TEAM_NAME_FIXES = {
  "QUEENS'S XI": "QUEEN'S XI",
  "QUEENS XI": "QUEEN'S XI",
  "CREME D'ADVOCAAT": "CRÈME D'ADVOCAAT",
  "CRÈME D'ADVOCAAT": "CRÈME D'ADVOCAAT",
}

# Locked Stats↔Table GF patches when the sheet is internally inconsistent.
# Applied to an active outfield stint so derived points match the Table.
STATS_GF_ADJUSTMENTS: dict[tuple[str, str], int] = {
  # 2013/14 Surreal Madrid: Table FOR=100, Stats sum=99.
  ("2013/2014", "SURREAL MADRID"): 1,
}


def norm_name(value: object) -> str:
  text = str(value or "").strip().upper()
  text = re.sub(r"\s+", " ", text)
  return TEAM_NAME_FIXES.get(text, text)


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


def excel_date(value: object, *, xls_datemode: int | None = None) -> str | None:
  if value is None or value == "":
    return None
  if isinstance(value, datetime):
    return value.date().isoformat()
  if isinstance(value, date):
    return value.isoformat()
  if isinstance(value, (int, float)) and xls_datemode is not None:
    import xlrd

    try:
      return xlrd.xldate_as_datetime(float(value), xls_datemode).date().isoformat()
    except Exception:
      return None
  text = str(value).strip()
  if not text or text.upper() == "EFFECTIVE DATE":
    return None
  if re.match(r"^\d{4}-\d{2}-\d{2}", text):
    return text[:10]
  return None


def normalize_season_date(
  value: str | None, *, season_start: str, season_end: str
) -> str | None:
  if not value:
    return None
  if season_start <= value <= season_end:
    return value
  try:
    year_s, month_s, day_s = value.split("-", 2)
    bumped = f"{int(year_s) + 1:04d}-{month_s}-{day_s}"
  except ValueError:
    return None
  if season_start <= bumped <= season_end:
    return bumped
  return None


def looks_like_team(value: object) -> bool:
  text = norm_name(value)
  if not text or text in {"TEAM", "POSITION", "TEAM OWNER", "POINTS"}:
    return False
  if text.replace(".", "", 1).isdigit():
    return False
  return True


def parse_table_rows(rows: list[list[object]]) -> list[dict]:
  out: list[dict] = []
  for vals in rows:
    if len(vals) < 6:
      continue
    pos = vals[1] if len(vals) > 1 else None
    if not isinstance(pos, (int, float)):
      continue
    owner = vals[2] if len(vals) > 2 else None
    # Layout A: team @3 points @4; Layout B: team @4 points @5
    if looks_like_team(vals[3]) and isinstance(vals[4], (int, float)):
      team, points, gf, ga = vals[3], vals[4], vals[5], vals[6]
    elif looks_like_team(vals[4]) and isinstance(vals[5], (int, float)):
      team, points, gf, ga = vals[4], vals[5], vals[6], vals[7]
    else:
      continue
    out.append(
      {
        "position": int(pos),
        "owner": norm_name(owner),
        "team": norm_name(team),
        "points": int(points),
        "goals_for": int(gf),
        "goals_against": int(ga),
      }
    )
  return out


def parse_stats_rows(
  rows: list[tuple[int, list[object]]],
  *,
  season_start: str,
  season_end: str,
  xls_datemode: int | None = None,
) -> list[dict]:
  teams: list[dict] = []
  current: dict | None = None

  for r_idx, vals in rows:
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
      and (cost_raw is None or cost_raw == "")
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
    cost_text = str(cost_raw).strip().upper() if cost_raw not in (None, "") else ""
    is_transfer = cost_text == "TRANSFER"
    try:
      fa = float(vals[5] or 0)
    except (TypeError, ValueError):
      fa = 0.0
    sold = norm_name(vals[6] if len(vals) > 6 else None) == "SOLD"
    acquired_date = normalize_season_date(
      excel_date(vals[7] if len(vals) > 7 else None, xls_datemode=xls_datemode),
      season_start=season_start,
      season_end=season_end,
    )

    auction_cost = None
    if not is_transfer:
      try:
        auction_cost = float(cost_raw) if cost_raw not in (None, "") else None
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


def apply_transfer_sold_dates(
  squad_blocks: list[dict], *, season_start: str, season_end: str
) -> None:
  for block in squad_blocks:
    players = block["players"]
    for i, incoming in enumerate(players):
      if incoming["acquired_how"] != "transfer":
        continue
      sold_date = normalize_season_date(
        incoming.get("acquired_date"),
        season_start=season_start,
        season_end=season_end,
      )
      # Undated transfers: still close prior stint at season end later via status.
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
      outgoing["sold"] = True
      if sold_date:
        outgoing_start = outgoing.get("acquired_date") or season_start
        outgoing["sold_date"] = sold_date if sold_date >= outgoing_start else None
      else:
        outgoing["sold_date"] = None


def parse_cup_score_cell(
  value: object,
) -> tuple[int | None, int | None, int | None]:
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


def infer_cup_winner_from_ties(ties: list[dict]) -> str | None:
  """When the Winner cell is blank, use the last Final / Final Replay by net then GF."""
  finals = []
  for t in ties:
    name = str(t.get("round_name") or "").strip().lower()
    # Exclude Semi-Finals; keep Final and post-final Replay rows.
    if name == "final" or name in {"replay", "final replay"}:
      finals.append(t)
  if not finals:
    return None

  def sort_key(t: dict) -> tuple[int, int]:
    name = str(t.get("round_name") or "").lower()
    # Prefer Replay after Final when both exist.
    is_replay = 1 if "replay" in name else 0
    return (is_replay, int(t.get("source_row") or 0))

  last = sorted(finals, key=sort_key)[-1]
  hs, as_ = last.get("home_score"), last.get("away_score")
  if hs is None or as_ is None:
    return None
  if hs > as_:
    return last["home_name"]
  if as_ > hs:
    return last["away_name"]
  hgf, agf = last.get("home_gf"), last.get("away_gf")
  if hgf is not None and agf is not None:
    if hgf > agf:
      return last["home_name"]
    if agf > hgf:
      return last["away_name"]
  return None


def parse_cup_rows(rows: list[tuple[int, list[object]]]) -> tuple[list[dict], str | None]:
  ties: list[dict] = []
  round_name = "Unknown"
  game_n = 0
  winner: str | None = None
  expect_winner = False

  for r_idx, vals in rows:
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
      if label.lower() in {"winner", "winners"}:
        expect_winner = True
        continue
      # COVID void marker on Founders 2019/20 Cup sheet.
      if "null and void" in label.lower() or "covid" in label.lower():
        round_name = label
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

  if not winner:
    winner = infer_cup_winner_from_ties(ties)
  return ties, winner


def load_workbook_rows(spec: SeasonSpec, path: Path) -> tuple[
  list[list[object]],
  list[tuple[int, list[object]]],
  list[tuple[int, list[object]]],
  int | None,
]:
  if spec.kind == "xls":
    import xlrd

    book = xlrd.open_workbook(str(path))
    table = book.sheet_by_name("Table")
    stats = book.sheet_by_name("Stats")
    cup = book.sheet_by_name("Cup")
    table_rows = [
      [table.cell_value(r, c) for c in range(table.ncols)]
      for r in range(table.nrows)
    ]
    stats_rows = [
      (r + 1, [stats.cell_value(r, c) for c in range(stats.ncols)])
      for r in range(stats.nrows)
    ]
    cup_rows = [
      (r + 1, [cup.cell_value(r, c) for c in range(cup.ncols)])
      for r in range(cup.nrows)
    ]
    return table_rows, stats_rows, cup_rows, book.datemode

  wb = load_workbook(path, read_only=True, data_only=True)
  table_rows = [list(row) for row in wb["Table"].iter_rows(values_only=True)]
  stats_rows = [
    (i, list(row))
    for i, row in enumerate(wb["Stats"].iter_rows(values_only=True), 1)
  ]
  cup_rows = [
    (i, list(row))
    for i, row in enumerate(wb["Cup"].iter_rows(values_only=True), 1)
  ]
  wb.close()
  return table_rows, stats_rows, cup_rows, None


def seed_released_date(mem: dict, season_end: str) -> str | None:
  if mem.get("sold_date"):
    return mem["sold_date"]
  if mem.get("status") == "sold":
    return season_end
  return None


def build_undated_transfers(squad_blocks: list[dict], season: str) -> dict:
  """Pair adjacent Stats rows: SOLD then TRANSFER within the same position.

  Used when the workbook has no Transfers / Effective Dates. Franchise History
  lists these as completed moves with transferred_on null.
  """
  outfield: list[dict] = []
  goalkeeper: list[dict] = []

  for block in squad_blocks:
    players = block["players"]
    for i, sold in enumerate(players):
      if not sold["sold"]:
        continue
      if i + 1 >= len(players):
        continue
      incoming = players[i + 1]
      if incoming["position"] != sold["position"]:
        continue
      if incoming["acquired_how"] != "transfer":
        continue
      if sold["position"] == "GK":
        goalkeeper.append(
          {
            "team": block["team"],
            "club_out_name": sold["club"],
            "club_in_name": incoming["club"],
            "out_source_row": sold["source_row"],
            "in_source_row": incoming["source_row"],
            "transferred_on": None,
            "pairing_ambiguous": False,
          }
        )
      else:
        outfield.append(
          {
            "team": block["team"],
            "position": sold["position"],
            "player_out_name": sold["player_name"],
            "player_out_club": sold["club"],
            "player_in_name": incoming["player_name"],
            "player_in_club": incoming["club"],
            "out_source_row": sold["source_row"],
            "in_source_row": incoming["source_row"],
            "transferred_on": None,
            "pairing_ambiguous": False,
          }
        )

  return {
    "season": season,
    "league_slug": LEAGUE_SLUG,
    "note": (
      "Undated mid-season moves from Stats adjacent SOLD→TRANSFER rows. "
      "No Transfers sheet — show as completed with date unknown in "
      "Franchise History."
    ),
    "outfield": outfield,
    "goalkeeper": goalkeeper,
  }


def build_and_write(spec: SeasonSpec) -> None:
  data = ROOT / spec.data_dir
  seed_names = {
    "2011/2012": "seed_2011_12_founders.sql",
    "2012/2013": "seed_2012_13_founders.sql",
    "2013/2014": "seed_2013_14_founders.sql",
    "2014/2015": "seed_2014_15_founders.sql",
    "2015/2016": "seed_2015_16_founders.sql",
    "2016/2017": "seed_2016_17_founders.sql",
    "2017/2018": "seed_2017_18_founders.sql",
    "2019/2020": "seed_2019_20_founders.sql",
    "2020/2021": "seed_2020_21_founders.sql",
    "2021/2022": "seed_2021_22_founders.sql",
    "2022/2023": "seed_2022_23_founders.sql",
    "2023/2024": "seed_2023_24_founders.sql",
    "2024/2025": "seed_2024_25_founders.sql",
  }
  out = ROOT / seed_names[spec.season]
  path = data / spec.workbook
  if not path.exists():
    raise SystemExit(f"Missing workbook: {path}")

  table_rows, stats_rows, cup_rows, datemode = load_workbook_rows(spec, path)
  standings = parse_table_rows(table_rows)
  squad_blocks = parse_stats_rows(
    stats_rows,
    season_start=spec.starts_on,
    season_end=spec.ends_on,
    xls_datemode=datemode,
  )
  apply_transfer_sold_dates(
    squad_blocks, season_start=spec.starts_on, season_end=spec.ends_on
  )
  cup_ties, cup_winner = parse_cup_rows(cup_rows)

  if not standings:
    raise SystemExit(f"{spec.season}: empty table")
  if spec.cup_void:
    cup_winner = None
    if not cup_ties:
      raise SystemExit(f"{spec.season}: cup void but no early-round ties")
  elif not cup_winner or not cup_ties:
    raise SystemExit(f"{spec.season}: cup incomplete")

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

  for (adj_season, adj_team), delta in STATS_GF_ADJUSTMENTS.items():
    if adj_season != spec.season or delta == 0:
      continue
    block = by_team.get(adj_team)
    if not block:
      raise SystemExit(f"{spec.season}: GF adjust team missing: {adj_team}")
    # Prefer an active outfield stint with the most goals.
    candidates = [
      p
      for p in block["players"]
      if p["position"] != "GK" and not p.get("sold")
    ]
    if not candidates:
      candidates = [p for p in block["players"] if p["position"] != "GK"]
    if not candidates:
      raise SystemExit(f"{spec.season}: no outfield to apply GF adjust")
    target = max(candidates, key=lambda p: int(p["goals"]))
    target["goals"] = int(target["goals"]) + delta
    print(
      f"{spec.season}: applied Stats GF +{delta} to {adj_team} "
      f"via {target['player_name']} (sheet vs Table reconcile)"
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
  if bad:
    raise SystemExit(f"{spec.season} Stats↔Table mismatch: {bad}")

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
            "team": team,
            "manager": owner,
            "goalkeeper_club": club,
            "goalkeeper_player_name": p["player_name"],
            "acquired_how": p["acquired_how"],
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
            "team": team,
            "manager": owner,
            "player_name": p["player_name"],
            "club": p["club"],
            "position": p["position"],
            "acquired_how": p["acquired_how"],
            "status": "sold" if p["sold"] else "active",
            "acquired_date": p.get("acquired_date"),
            "sold_date": sold_date,
            "goals_for_while_owned": int(p["goals"]),
            "source_row": p["source_row"],
          }
        )

  # Active GK uniqueness
  active_gk: dict[str, int] = {}
  for m in gk_memberships:
    released = seed_released_date(m, spec.ends_on)
    if released is None:
      active_gk[m["team"]] = active_gk.get(m["team"], 0) + 1
  multi = {t: n for t, n in active_gk.items() if n > 1}
  if multi:
    raise SystemExit(f"{spec.season} multiple active GKs: {multi}")

  champion = standings[0]["team"]
  notes = [
    "Community: Dream League Founders (slug dream-league-founders).",
    "INACTIVE historical season.",
    "Franchise DYNAMO DURHAM kept as workbook name (not DURHAM DYNAMO).",
    "Cup scores from workbook x (y-z) cells.",
    "Transfer Effective Dates when present; otherwise sold closed at ends_on.",
    "Prior same-position stint closed on TRANSFER even if SOLD omitted.",
  ]
  if spec.cup_void:
    notes.insert(
      3,
      "Cup null and void (COVID-19): early-round ties kept; no Cup Winners honour.",
    )
  for (adj_season, adj_team), delta in STATS_GF_ADJUSTMENTS.items():
    if adj_season == spec.season and delta:
      notes.append(
        f"Stats GF adjusted +{delta} for {adj_team} to match Table FOR "
        "(sheet internally inconsistent)."
      )
  season_meta = {
    "name": spec.season,
    "label": f"Dream League Founders {spec.label}",
    "league_slug": LEAGUE_SLUG,
    "league_name": LEAGUE_NAME,
    "starts_on": spec.starts_on,
    "ends_on": spec.ends_on,
    "is_active": False,
    "source_file": spec.workbook,
    "team_count_in_table": len(standings),
    "champions": champion,
    "cup_winners": cup_winner,
    "cup_void": spec.cup_void,
    "notes": notes,
    "verification": {
      "all_table_rows_match_summed_membership_stats": True,
      "ok": len(standings),
      "bad": [],
    },
  }
  honours = [
    {
      "title": "League Champions",
      "team": champion,
      "season_label": spec.label,
    },
  ]
  if cup_winner and not spec.cup_void:
    honours.append(
      {
        "title": "Cup Winners",
        "team": cup_winner,
        "season_label": spec.label,
      }
    )

  data.mkdir(parents=True, exist_ok=True)

  def write_json(name: str, payload: object) -> None:
    (data / name).write_text(json.dumps(payload, indent=2) + "\n")

  write_json("season.json", season_meta)
  write_json("teams.json", {"season": spec.season, "teams": teams})
  write_json("managers.json", {"season": spec.season, "managers": managers})
  write_json(
    "table_snapshot.json", {"season": spec.season, "standings": standings}
  )
  write_json(
    "players.json",
    {
      "season": spec.season,
      "players": sorted(
        players.values(), key=lambda p: (p["position"], p["name"], p["club"])
      ),
    },
  )
  write_json(
    "goalkeeper_clubs.json",
    {
      "season": spec.season,
      "clubs": sorted(gk_clubs.values(), key=lambda c: c["name"]),
    },
  )
  write_json(
    "squad_memberships.json",
    {
      "season": spec.season,
      "count": len(squad_memberships),
      "memberships": squad_memberships,
    },
  )
  write_json(
    "goalkeeper_memberships.json",
    {
      "season": spec.season,
      "count": len(gk_memberships),
      "memberships": gk_memberships,
    },
  )
  if spec.cup_void:
    cup_payload = {
      "competition": "Dream League Cup",
      "season": spec.season,
      "status": "null_and_void_covid",
      "winner": None,
      "winner_source": "workbook: NULL AND VOID - COVID-19 (semis onward)",
      "ties": cup_ties,
    }
  else:
    cup_payload = {
      "competition": "Dream League Cup",
      "season": spec.season,
      "status": "complete",
      "winner": cup_winner,
      "winner_source": (
        "workbook Winner/Winners cell, else inferred from Final/Replay nets"
      ),
      "ties": cup_ties,
    }
  write_json("cup_dream_league.json", cup_payload)
  write_json("honours.json", {"season": spec.season, "honours": honours})

  # Seasons without Transfers / Effective Dates: recover mid-season moves
  # for Franchise History the same way as Founders 2018/19.
  if spec.emit_undated or spec.cup_void:
    undated = build_undated_transfers(squad_blocks, spec.season)
    write_json("undated_transfers.json", undated)
    write_json(
      "approved_transfer_pairings.json",
      {
        "season": spec.season,
        "league_slug": LEAGUE_SLUG,
        "note": (
          f"Transfer dates unavailable in {spec.season} workbook "
          "(no Transfers sheet / Effective Dates). No dated multi-swap "
          "approvals."
        ),
        "pairings": [],
      },
    )

  generate_seed(
    spec=spec,
    out=out,
    teams=teams,
    players=sorted(
      players.values(), key=lambda p: (p["position"], p["name"], p["club"])
    ),
    gk_clubs=sorted(gk_clubs.values(), key=lambda c: c["name"]),
    squad=squad_memberships,
    gk_mems=gk_memberships,
    cup=cup_ties,
    honours=honours,
  )


def generate_seed(
  *,
  spec: SeasonSpec,
  out: Path,
  teams: list[dict],
  players: list[dict],
  gk_clubs: list[dict],
  squad: list[dict],
  gk_mems: list[dict],
  cup: list[dict],
  honours: list[dict],
) -> None:
  lines: list[str] = []
  a = lines.append
  league_id_expr = (
    f"(select id from public.leagues where slug = {sql_str(LEAGUE_SLUG)})"
  )
  season = spec.season

  a(f"-- Auto-generated seed for Dream League Founders {season} (INACTIVE)")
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
  a(f"where name = {sql_str(season)}")
  a(f"  and league_id = {league_id_expr};")
  a("")
  a("insert into public.seasons (league_id, name, starts_on, ends_on, is_active)")
  a(
    f"select id, {sql_str(season)}, {sql_str(spec.starts_on)}, "
    f"{sql_str(spec.ends_on)}, false"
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
  a(f"where s.name = {sql_str(season)} and s.league_id = {league_id_expr};")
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
    f"and s.name = {sql_str(season)} and s.league_id = {league_id_expr}"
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
    f"  (coalesce(v.acquired_date, {sql_str(spec.starts_on)}) "
    f"|| 'T00:00:00.000Z')::timestamptz,"
  )
  a("  case")
  a("    when v.sold_date is null then null")
  a("    else (v.sold_date || 'T23:59:59.000Z')::timestamptz")
  a("  end")
  a("from public.seasons s")
  a(
    f"join public.teams t on t.season_id = s.id and s.name = {sql_str(season)} "
    f"and s.league_id = {league_id_expr}"
  )
  a("join (values")
  for i, mem in enumerate(squad):
    comma = "," if i < len(squad) - 1 else ""
    a(
      f"  ({sql_str(mem['team'])}, {sql_str(mem['player_name'])}, "
      f"{sql_str(mem['club'])}, {sql_str(mem['position'])}, "
      f"{sql_str(mem['acquired_date'])}, "
      f"{sql_str(seed_released_date(mem, spec.ends_on))}){comma}"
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
    f"  (coalesce(v.acquired_date, {sql_str(spec.starts_on)}) "
    f"|| 'T00:00:00.000Z')::timestamptz,"
  )
  a("  case")
  a("    when v.sold_date is null then null")
  a("    else (v.sold_date || 'T23:59:59.000Z')::timestamptz")
  a("  end")
  a("from public.seasons s")
  a(
    f"join public.teams t on t.season_id = s.id and s.name = {sql_str(season)} "
    f"and s.league_id = {league_id_expr}"
  )
  a("join (values")
  for i, mem in enumerate(gk_mems):
    comma = "," if i < len(gk_mems) - 1 else ""
    a(
      f"  ({sql_str(mem['team'])}, {sql_str(mem['goalkeeper_club'])}, "
      f"{sql_str(mem['acquired_date'])}, "
      f"{sql_str(seed_released_date(mem, spec.ends_on))}){comma}"
    )
  a(") as v(team_name, club_name, acquired_date, sold_date)")
  a("  on v.team_name = t.name")
  a("join public.goalkeeper_clubs g on g.name = v.club_name;")
  a("")

  outfield_goal_rows: list[tuple] = []
  for mem in squad:
    for _ in range(int(mem["goals_for_while_owned"] or 0)):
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
  a(f"  coalesce(v.acquired_date, {sql_str(spec.starts_on)})::date,")
  a(
    "  'import: expanded from spreadsheet cumulative FOR (ownership stint)'"
  )
  a("from public.seasons s")
  a(
    f"join public.teams t on t.season_id = s.id and s.name = {sql_str(season)} "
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
    for _ in range(int(mem["goals_against_while_owned"] or 0)):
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
  a(f"  coalesce(v.acquired_date, {sql_str(spec.starts_on)})::date,")
  a(
    "  'import: expanded from spreadsheet cumulative AGAINST "
    "(GK ownership stint)'"
  )
  a("from public.seasons s")
  a(
    f"join public.teams t on t.season_id = s.id and s.name = {sql_str(season)} "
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

  if cup:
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
    a(f"  on s.name = {sql_str(season)} and s.league_id = {league_id_expr}")
    a("left join public.teams ht")
    a("  on ht.season_id = s.id and ht.name = v.home_team")
    a("left join public.teams at")
    a("  on at.season_id = s.id and at.name = v.away_team;")
    a("")
  elif spec.cup_void:
    a("-- Cup null and void (COVID): no cup_ties rows.")
    a("")

  if honours:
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
    a(f"  on s.name = {sql_str(season)} and s.league_id = {league_id_expr}")
    a("join public.teams t on t.season_id = s.id and t.name = v.team_name;")
    a("")

  a("commit;")
  a("")
  a(
    f"-- Expected: {len(teams)} teams, {len(squad)} outfield, "
    f"{len(gk_mems)} GK, {len(outfield_goal_rows)}+{len(gk_goal_rows)} events, "
    f"{len(cup)} cup ties, {len(honours)} honours. INACTIVE."
  )
  if spec.cup_void:
    a("-- Cup null and void (COVID-19): no Cup Winners honour.")

  out.write_text("\n".join(lines) + "\n")
  cupw = next((h["team"] for h in honours if h["title"] == "Cup Winners"), None)
  print(
    f"{spec.season}: wrote {out.name} "
    f"(events={len(outfield_goal_rows) + len(gk_goal_rows)} cup={len(cup)} "
    f"champ={honours[0]['team']} cupw={cupw or ('VOID' if spec.cup_void else '?')})"
  )


def main() -> None:
  parser = argparse.ArgumentParser()
  parser.add_argument(
    "--season",
    help="Only one season name, e.g. 2022/2023",
  )
  args = parser.parse_args()
  selected = SEASONS
  if args.season:
    selected = [s for s in SEASONS if s.season == args.season]
    if not selected:
      raise SystemExit(f"Unknown season {args.season}")
  for spec in selected:
    build_and_write(spec)


if __name__ == "__main__":
  main()
