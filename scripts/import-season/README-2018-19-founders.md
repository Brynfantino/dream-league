# Dream League Founders — 2018/19

Inactive historical season for community **Dream League Founders** (`dream-league-founders`).

Source workbook: `data-2018-19-founders/DL18-19.xls`  
Extracts: `data-2018-19-founders/*.json`  
Seed: `seed_2018_19_founders.sql`

## Locked notes

| Item | Value |
|------|--------|
| League | Dream League Founders / `dream-league-founders` |
| Season | `2018/2019` inactive (`2018-08-01` → `2019-05-31`) |
| Champions | **GLENS** |
| Cup winners | **PERFIDIOUS STIRLING ALBION** (workbook Winner) |
| Bryn’s franchise | **DYNAMO DURHAM** (kept as-is; not `DURHAM DYNAMO`) |
| Transfer dates | Unknown — null in extracts; sold stints closed at `ends_on` in SQL only |
| Cup scores | Weekend net from cells like `1 (1-0)` |

## Regenerate

```bash
python3 scripts/import-season/extract_and_seed_2018_19_founders.py
```

Requires `xlrd` (e.g. `pip install xlrd==1.2.0`).

## Load in Supabase

1. Apply multi-league migrations (including `seasons` unique per league).
2. SQL Editor → run **`seed_2018_19_founders.sql`** (creates Founders league if missing; only deletes Founders’ `2018/2019`).
3. Browse `/l/dream-league-founders/dream-league-history/season-archive` (and related history). Live `/l/dream-league/…` stays untouched.

Do **not** set this season `is_active = true` for the test.