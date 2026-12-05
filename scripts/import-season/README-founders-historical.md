# Dream League Founders — historical seasons 2014/15–2024/25

Inactive seasons for community **Dream League Founders** (`dream-league-founders`).

| Season | Workbook | Champions | Cup winners | Seed |
|--------|----------|-----------|-------------|------|
| 2014/2015 | `data-2014-15-founders/DL14-15.xls` | WOODEN SPOON ARMY | NEWQUAY HORNETS | `seed_2014_15_founders.sql` |
| 2015/2016 | `data-2015-16-founders/DL15-16.xls` | CRÈME D'ADVOCAAT | NEWQUAY HORNETS | `seed_2015_16_founders.sql` |
| 2016/2017 | — | **missing workbook** | — | — |
| 2017/2018 | `data-2017-18-founders/DL17-18.xls` | GLENS | WOODEN SPOON ARMY | `seed_2017_18_founders.sql` |
| 2018/2019 | (separate) | — | — | `seed_2018_19_founders.sql` |
| 2019/2020 | `data-2019-20-founders/DL19-20.xls` | GLENS | **Null & void (COVID)** | `seed_2019_20_founders.sql` |
| 2020/2021 | `data-2020-21-founders/DL20-21.xls` | WOODHALL SPA WHITES | CRÈME D'ADVOCAAT | `seed_2020_21_founders.sql` |
| 2021/2022 | `data-2021-22-founders/DL21-22.xls` | GLENS | ROBSON ROVERS | `seed_2021_22_founders.sql` |
| 2022/2023 | `data-2022-23-founders/DL22-23.xlsx` | GLENS | SURREAL MADRID | `seed_2022_23_founders.sql` |
| 2023/2024 | `data-2023-24-founders/DL23-24.xlsx` | ALTERNATIVE ULSTERMEN | WOODEN SPOON ARMY | `seed_2023_24_founders.sql` |
| 2024/2025 | `data-2024-25-founders/DL24-25.xlsx` | ALTERNATIVE ULSTERMEN | BETTER TOGETHER | `seed_2024_25_founders.sql` |

Also already loaded separately: `2025/2026`, active `2026/2027`.

See [`README-2019-20-founders.md`](./README-2019-20-founders.md) for COVID cup details.

## Locked notes

- All of these seeds set `is_active = false` and only delete/replace that season inside `dream-league-founders`.
- **2016/17** is not imported yet — upload when available.
- **2019/20** cup is null and void (COVID); early-round ties kept; no Cup Winners honour.
- **2022/23** workbook Table title wrongly says `2021/2022` — season name is forced to `2022/2023` from the filename/config.
- Transfer Effective Dates exist on **2024/25** only; earlier seasons close sold stints at `ends_on` and emit `undated_transfers.json` where wired.
- Franchise continuity (map): ARKANSAS→WOODHALL, QUEEN'S→KING'S, ROBSON→MUNTERS, SHAG CITY/#SHAGCITY→#HOLYF**K, LISBON LIONS/PERFIDIOUS/BETTER TOGETHER→EDINBURGH STEALERS, CHOULLY→PHOENIX.
- Stats↔Table GF/GA reconcile is exact for all seasons in this extractor.

## Regenerate

```bash
pip install xlrd==1.2.0 openpyxl
python3 scripts/import-season/extract_and_seed_founders_historical.py
# or one season:
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2014/2015
```

## Load in Supabase (SQL Editor)

If only loading the new early seasons (later ones already applied):

1. `seed_2014_15_founders.sql`
2. `seed_2015_16_founders.sql`
3. `seed_2017_18_founders.sql`

Full historical block order (when rebuilding):

1. `seed_2014_15_founders.sql`
2. `seed_2015_16_founders.sql`
3. `seed_2017_18_founders.sql`
4. `seed_2018_19_founders.sql` (separate script)
5. `seed_2019_20_founders.sql` … `seed_2024_25_founders.sql`

Safe to re-run any one file; it only replaces that Founders season.
