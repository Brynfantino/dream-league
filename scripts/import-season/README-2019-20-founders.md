# Dream League Founders — 2019/20 (COVID, cup null & void)

Inactive season for community **Dream League Founders** (`dream-league-founders`).

| | |
|--|--|
| Workbook | `data-2019-20-founders/DL19-20.xls` |
| Champions | **GLENS** |
| Cup | **Null and void (COVID-19)** — 1st/2nd round ties kept; no Cup Winners honour |
| Seed | `seed_2019_20_founders.sql` |
| Dates | `2019-08-01` → `2020-05-31`, `is_active = false` |

## Locked notes

- Cup sheet marks semis as `NULL AND VOID - COVID-19`; Winner blank.
- No Transfers sheet / Effective Dates — sold stints closed at `ends_on` in seed SQL.
- Mid-season SOLD→TRANSFER adjacency is captured in `undated_transfers.json` for Franchise History (date unknown).
- Stats↔Table GF/GA reconcile exact (13/13).
- Franchise names match later Founders continuity (QUEEN'S, ROBSON, #shagcity, PERFIDIOUS, DYNAMO DURHAM, etc.).

## Regenerate

```bash
pip install xlrd==1.2.0
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2019/2020
```

## Load in Supabase

Run after Founders 2018/19 (and before 2020/21 if reloading the block):

`scripts/import-season/seed_2019_20_founders.sql`

Safe to re-run; deletes/replaces only Founders `2019/2020`.
