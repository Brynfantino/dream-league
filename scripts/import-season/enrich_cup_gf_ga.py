#!/usr/bin/env python3
"""
Backfill home_gf/home_ga/away_gf/away_ga on archived cup_dream_league.json ties.

Source: Cup sheet dumps from DreamLeague season Excel (Team | Points | (GF-GA) per
side; column order of points vs paren string varies by season).

DUMPS are the verified Game rows; re-run after updating DUMPS when workbooks change.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent

PAREN = re.compile(r"\(\s*(\d+)\s*-\s*(\d+)\s*\)")


def parse_gf_ga(val) -> tuple[int, int] | None:
  if val is None:
    return None
  if isinstance(val, (int, float)):
    return None
  m = PAREN.search(str(val))
  if not m:
    return None
  return int(m.group(1)), int(m.group(2))


# Raw Game rows: (slot, home, home_a, home_b, away, away_a, away_b)
# home_a/home_b are the two score cells (order varies); we pick paren + net.
DUMPS: dict[str, list[tuple]] = {
  # Variant C: home | '(gf-ga) net' | '(gf-ga) net' | away
  "2020-21": [
    ("Game 1", "Robs Rovers", "(3-0) 3", "(0-1) -1", "Rash in the Attic", None, None),
    ("Game 2", "Shefspanyol", "(2-0) 2", "(0-1) -1", "Show me the Mane", None, None),
    ("Game 3", "Erimus", "(1-0) 1", "(1-0) 1", "Shefspanyol", None, None),
    ("Game 4", "Amalga Santos", "(2-0) 2", "(2-1) 1", "FC Wales", None, None),
    ("Game 5", "Los Borrachos", "(0-0) 0", "(2-2) 0", "Yorkshire Pirlo", None, None),
    ("Game 6", "Durham Dynamo", "(6-0) 6", "(3-2) 1", "Robs Rovers", None, None),
    # Sheet row 13: unlabeled 2nd Round Replay (prior extract skipped — inserted below)
    ("Game 3 Replay", "Erimus", "(2-1) 1", "(0-1) -1", "Shefspanyol", None, None),
    ("Game 7", "Erimus", "(3-0) 3", "(3-3) 0", "Amalga Santos", None, None),
    ("Game 8", "Yorkshire Pirlo", "(2-3) -1", "(2-2) 0", "Durham Dynamo", None, None),
    ("Game 9", "Erimus", "(3-2) 1", "(4-1) 3", "Durham Dynamo", None, None),
  ],
  # Variant B: home | net | (GF-GA) | away | net | (GF-GA)
  "2021-22": [
    ("Game 1", "ERIMUS", 3, "(3-0)", "ROBS ROVERS", 4, "(4-0)"),
    ("Game 2", "ALPEN FLAGE", 0, "(0-0)", "DREAMVILLE", 1, "(2-1)"),
    ("Game 3", "HALF A HARPER FC", 1, "(1-0)", "RASH IN THE ATTIC", 0, "(0-0)"),
    ("Game 4", "SPORTING HOOF", 3, "(4-1)", "SHEFSPANYOL", 2, "(4-2)"),
    ("Game 5", "MICHU IN DE GEA BAR", 1, "(1-0)", "NUTMEG UTD", 4, "(4-0)"),
    ("Game 6", "DREAMVILLE", 1, "(5-4)", "DYNAMO DURHAM", 0, "(2-2)"),
    ("Game 7", "HALF A HARPER FC", 0, "(2-2)", "ROBS ROVERS", 1, "(2-1)"),
    ("Game 8", "ROBS ROVERS", 6, "(6-0)", "SPORTING HOOF", 0, "(0-0)"),
    ("Game 9", "DREAMVILLE", 0, "(1-1)", "NUTMEG UTD", 1, "(2-1)"),
    ("Game 10", "ROBS ROVERS", 0, "(1-1)", "NUTMEG UTD", -1, "(0-1)"),
  ],
  # Variant A: home | (GF-GA) | net | away | (GF-GA) | net
  "2022-23": [
    ("Game 1", "MICHU IN DE GEA BAR", "(4 - 1)", 3, "NUTMEG UTD", "(3 - 0)", 3),
    ("Game 2", "TIKI TAKA FC", "(0 - 0)", 0, "SHEFSPANYOL", "(1 - 1)", 0),
    ("Game 3", "HALF-A-HARPER FC", "(1 - 0)", 1, "DURHAM DYNAMO", "(6 - 1)", 5),
    ("Game 4", "SPORTING HOOF", "(1 - 0)", 1, "DUGGAN'S DREAMERS", "(1 - 1)", 0),
    ("Game 5", "RASH IN THE ATTIC", "(1 - 2)", -1, "ALPENFLAGE", "(1 - 0)", 1),
    ("Game 6", "ALPENFLAGE", "(0 - 0)", 0, "ROBS ROVERS", "(1 - 1)", 0),
    ("Game 7", "SPORTING HOOF", "(5 - 1)", 4, "SHEFSPANYOL", "(4 - 2)", 2),
    ("Game 8", "DREAMVILLE", "(2 - 0)", 2, "ERIMUS", "(2 - 0)", 2),
    ("Game 9", "MICHU IN DE GEA BAR", "(3 - 2)", 1, "DURHAM DYNAMO", "(6 - 0)", 6),
    ("Game 10", "ERIMUS", "(3 - 2)", 1, "DREAMVILLE", "(8 - 1)", 7),
    ("Game 11", "ROBS ROVERS", "(2 - 1)", 1, "DYNAMO DURHAM", "(5 - 3)", 2),
    ("Game 12", "SPORTING HOOF", "(4 - 4)", 0, "DREAMVILLE", "(3 - 1)", 2),
    ("Game 13", "DYNAMO DURHAM", "(4 - 2)", 2, "DREAMVILLE", "(3 - 0)", 3),
  ],
  "2023-24": [
    ("Game 1", "DREAMVILLE", "(0 - 1)", -1, "ONE AND A HALF HARPER FC", "(2 - 4)", -2),
    ("Game 2", "SHEFSPANYOL", "(5 - 0)", 5, "DUGGANS DREAMERS", "(2 - 2)", 0),
    ("Game 3", "NUTMEG UTD", "(1 - 0)", 1, "ERIMUS", "(4 - 2)", 2),
    ("Game 4", "MICHU IN DE GEA BAR", "(3 - 1)", 2, "TIKI TAKA FC", "(3 - 1)", 2),
    ("Game 5", "RASH IN THE ATTIC", "(3 - 0)", 3, "DURHAM DYNAMO", "(2 - 2)", 0),
    ("Game 6", "CHARLIE'S ANGELS", "(1 - 2)", -1, "SPORTING HOOF", "(1 - 0)", 1),
    ("Game 7", "MICHU IN DE GEA BAR", "(3 - 0)", 3, "TIKI TAKA FC", "(0 - 0)", 0),
    ("Game 8", "CASEMIGOS", "(0 - 0)", 0, "ERIMUS", "(2 - 2)", 0),
    ("Game 9", "SHEFSPANYOL", "(5 - 0)", 5, "RASH IN THE ATTIC", "(1 - 0)", 1),
    ("Game 10", "DREAMVILLE", "(2 - 2)", 0, "SPORTING HOOF", "(3 - 1)", 2),
    ("Game 11", "MICHU IN DE GEA BAR", "(3 - 1)", 2, "ROBS ROVERS", "(2 - 0)", 2),
    ("Game 12", "ERIMUS", "(1 - 1)", 0, "MICHU IN DE GEA BAR", "(0 - 1)", -1),
    ("Game 13", "SHEFSPANYOL", "(4 - 1)", 3, "SPORTING HOOF", "(2 - 2)", 0),
    ("Game 14", "ERIMUS", "(0 - 1)", -1, "SHEFSPANYOL", "(1 - 1)", 0),
  ],
  "2024-25": [
    ("Game 1", "ONE AND A HALF A HARPER FC", "(2 - 0)", 2, "DYNAMO DURHAM", "(0 - 0)", 0),
    ("Game 2", "NUTMEG UTD", "(1 - 1)", 0, "SHEFSPANYOL", "(2 - 4)", -2),
    ("Game 3", "MIDDLESBROTHERS", "(2 - 2)", 0, "DUGGAN'S DREAMERS", "(1 - 1)", 0),
    ("Game 4", "CASEMIGOS", "(2 - 1)", 1, "TIKI TAKA FC", "(3 - 0)", 3),
    ("Game 5", "SPORTING HOPE", "(3 - 0)", 3, "ROBS ROVERS", "(0 - 1)", -1),
    ("Game 6", "CHARLIE'S ANGELS", "(3 - 0)", 3, "MICHU IN DE GEA BAR", "(4 - 0)", 4),
    ("Game 7", "MICHU IN DE GEA BAR", "(1 - 1)", 0, "RASH IN THE ATTIC", "(0 - 0)", 0),
    ("Game 8", "ERIMUS", "(1 - 0)", 1, "TIKI TAKA FC", "(1 - 0)", 1),
    ("Game 9", "SPORTING HOPE", "(2 - 0)", 2, "NUTMEG UTD", "(2 - 1)", 1),
    ("Game 10", "MIDDLESBROTHERS", "(1 - 1)", 0, "ONE AND A HALF A HARPER FC", "(3 - 0)", 3),
    ("Game 11", "ERIMUS", "(3 - 2)", 1, "TIKI TAKA FC", "(3 - 1)", 2),
    ("Game 12", "MICHU IN DE GEA BAR", "(1 - 2)", -1, "TIKI TAKA FC", "(3 - 0)", 3),
    ("Game 13", "SPORTING HOPE", "(3 - 2)", 1, "ONE AND A HALF A HARPER FC", "(1 - 1)", 0),
    ("Game 14", "TIKI TAKA FC", "(3-2)", 1, "SPORTING HOPE", "(1-0)", 1),
  ],
  "2025-26": [
    ("Game 1", "LE HARPRE", 2, "(2 - 0)", "ATLETICO DEC", -2, "(0 - 2)"),
    ("Game 2", "SHEFSPANYOL", 3, "(5 - 2)", "WENGER BOYS", 3, "(5 - 2)"),
    ("Game 3", "NUTMEG UTD", 2, "(2 - 0)", "NEWELL'S OLD TIKI TAKA", 3, "(3 - 0)"),
    ("Game 4", "CF CALA ALCAUFAR", 0, "(1 - 1)", "MIDDLESBROTHERS", -1, "(2 - 3)"),
    ("Game 5", "SPORTING HOOF", 1, "(2 - 1)", "NATHS ROVERS", 4, "(4 - 0)"),
    ("Game 6", "DURHAM DYNAMO", 1, "(1 - 0)", "ERIMUS", -2, "(0 - 2)"),
    ("Game 7", "WENGER BOYS", 0, "(3 - 3)", "SHEFSPANYOL", 2, "(2 - 0)"),
    ("Game 8", "NEWELL'S OLD TIKI TAKA", 1, "(1 - 0)", "LE HARPRE", 1, "(1 - 0)"),
    ("Game 9", "SHEFSPANYOL", 2, "(2 - 0)", "NATH'S ROVERS", 1, "(3 - 2)"),
    ("Game 10", "DREAMERS DREGS", 2, "(3 - 1)", "RASH IN THE ATTIC", 3, "(5 - 2)"),
    ("Game 11", "DURHAM DYNAMO", 0, "(1 - 1)", "CF CALA ALCAUFAR", -1, "(0 - 1)"),
    ("Game 12", "LE HARPRE", 0, "(1 - 1)", "NEWELL'S OLD TIKI TAKA", -1, "(0 - 1)"),
    ("Game 13", "LE HARPRE", 2, "(2 - 0)", "RASH IN THE ATTIC", 0, "(1 - 1)"),
    ("Game 14", "SHEFSPANYOL", 0, "(1 - 1)", "DURHAM DYNAMO", 0, "(1 - 1)"),
    ("Game 15", "DURHAM DYNAMO", 1, "(1 - 0)", "SHEFSPANYOL", 0, "(2 - 2)"),
    ("Game 16", "LE HARPRE", 3, "(3 - 0)", "DURHAM DYNAMO", 1, "(2 - 1)"),
  ],
}

BFL_DUMPS: list[tuple] = []  # filled below from transcript if needed


def side_scores(a, b) -> tuple[tuple[int, int] | None, int | None]:
  """Return ((gf, ga), net) from the two cells on one side."""
  gfga = parse_gf_ga(a) or parse_gf_ga(b)
  net = None
  for v in (a, b):
    if isinstance(v, (int, float)):
      net = int(v)
      break
    if isinstance(v, str):
      # combined '(3-0) 3'
      m = re.search(r"\)\s*([+-]?\d+)\s*$", v.strip())
      if m:
        net = int(m.group(1))
        break
  if net is None and gfga is not None:
    net = gfga[0] - gfga[1]
  return gfga, net


def dump_index(rows: list[tuple]) -> dict[str, dict]:
  out: dict[str, dict] = {}
  for row in rows:
    slot, home, ha, hb, away, aa, ab = row
    # Variant C: home | '(gf-ga) net' | '(gf-ga) net' | away | None | None
    if aa is None and ab is None and isinstance(hb, str) and parse_gf_ga(hb):
      h_gfga, h_net = side_scores(ha, None)
      a_gfga, a_net = side_scores(hb, None)
    else:
      h_gfga, h_net = side_scores(ha, hb)
      a_gfga, a_net = side_scores(aa, ab)
    out[slot] = {
      "home": home,
      "away": away,
      "home_gf": h_gfga[0] if h_gfga else None,
      "home_ga": h_gfga[1] if h_gfga else None,
      "away_gf": a_gfga[0] if a_gfga else None,
      "away_ga": a_gfga[1] if a_gfga else None,
      "home_net": h_net,
      "away_net": a_net,
    }
  return out


def ensure_2020_21_replay(data: dict) -> None:
  """Prior extract skipped the unlabeled 2nd Round Replay row on the Cup sheet."""
  if any(t.get("slot") == "Game 3 Replay" for t in data["ties"]):
    return
  info = dump_index(DUMPS["2020-21"])["Game 3 Replay"]
  replay = {
    "competition": "dream_league_cup",
    "round_name": "2nd Round Replay",
    "slot": "Game 3 Replay",
    "home_team": "ERIMUS",
    "away_team": "SHEFSPANYOL",
    "home_name": "ERIMUS",
    "away_name": "SHEFSPANYOL",
    "home_score": info["home_net"],
    "away_score": info["away_net"],
    "home_gf": info["home_gf"],
    "home_ga": info["home_ga"],
    "away_gf": info["away_gf"],
    "away_ga": info["away_ga"],
    "played_on": None,
    "source_row": 13,
  }
  # Insert after last 2nd Round tie (before Semi-Finals).
  insert_at = next(
    (
      i + 1
      for i, t in enumerate(data["ties"])
      if t.get("round_name") == "2nd Round" and t.get("slot") == "Game 6"
    ),
    len(data["ties"]),
  )
  data["ties"].insert(insert_at, replay)
  data["count"] = len(data["ties"])


def enrich_file(path: Path, dumps: list[tuple]) -> tuple[int, int]:
  data = json.loads(path.read_text())
  if path.parent.name == "data-2020-21":
    ensure_2020_21_replay(data)
  by_slot = dump_index(dumps)
  matched = 0
  for tie in data["ties"]:
    slot = tie.get("slot")
    # Slot-only match — same home/away can replay, so never fuzzy by names.
    info = by_slot.get(slot) if slot else None
    if not info:
      continue
    if info["home_gf"] is None or info["away_gf"] is None:
      continue
    # sanity: nets should match archive when both present
    if tie.get("home_score") is not None and info["home_net"] is not None:
      if int(tie["home_score"]) != int(info["home_net"]):
        raise SystemExit(
          f"{path}: {slot} home net mismatch archive={tie['home_score']} dump={info['home_net']}"
        )
    if tie.get("away_score") is not None and info["away_net"] is not None:
      if int(tie["away_score"]) != int(info["away_net"]):
        raise SystemExit(
          f"{path}: {slot} away net mismatch archive={tie['away_score']} dump={info['away_net']}"
        )
    tie["home_gf"] = info["home_gf"]
    tie["home_ga"] = info["home_ga"]
    tie["away_gf"] = info["away_gf"]
    tie["away_ga"] = info["away_ga"]
    matched += 1
  data["score_semantics"] = (
    "home_score/away_score = weekend net points (GF−GA); "
    "home_gf/home_ga/away_gf/away_ga = Cup tab (GF-GA) from Excel"
  )
  path.write_text(json.dumps(data, indent=2) + "\n")
  return matched, len(data["ties"])


def main() -> None:
  total_m = total_t = 0
  for slug, rows in DUMPS.items():
    path = ROOT / f"data-{slug}" / "cup_dream_league.json"
    if not path.exists():
      print("skip missing", path)
      continue
    m, t = enrich_file(path, rows)
    print(f"{slug}: enriched {m}/{t}")
    total_m += m
    total_t += t
  print(f"done {total_m} ties enriched across {total_t} archive ties")


if __name__ == "__main__":
  main()
