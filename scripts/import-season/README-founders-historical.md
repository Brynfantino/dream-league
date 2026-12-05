# Dream League Founders — historical seasons 2019/20–2024/25

Inactive seasons for community **Dream League Founders** (`dream-league-founders`).

| Season | Workbook | Champions | Cup winners | Seed |
|--------|----------|-----------|-------------|------|
| 2019/2020 | `data-2019-20-founders/DL19-20.xls` | GLENS | **Null & void (COVID)** | `seed_2019_20_founders.sql` |
| 2020/2021 | `data-2020-21-founders/DL20-21.xls` | WOODHALL SPA WHITES | CRÈME D'ADVOCAAT | `seed_2020_21_founders.sql` |
| 2021/2022 | `data-2021-22-founders/DL21-22.xls` | GLENS | ROBSON ROVERS | `seed_2021_22_founders.sql` |
| 2022/2023 | `data-2022-23-founders/DL22-23.xlsx` | GLENS | SURREAL MADRID | `seed_2022_23_founders.sql` |
| 2023/2024 | `data-2023-24-founders/DL23-24.xlsx` | ALTERNATIVE ULSTERMEN | WOODEN SPOON ARMY | `seed_2023_24_founders.sql` |
| 2024/2025 | `data-2024-25-founders/DL24-25.xlsx` | ALTERNATIVE ULSTERMEN | BETTER TOGETHER | `seed_2024_25_founders.sql` |

Also already loaded separately: `2018/2019`, `2025/2026`, active `2026/2027`.

See [`README-2019-20-founders.md`](./README-2019-20-founders.md) for COVID cup details.

## Locked notes

- All of these seeds set `is_active = false` and only delete/replace that season inside `dream-league-founders`.
- **2019/20** cup is null and void (COVID); early-round ties kept; no Cup Winners honour.
- **2022/23** workbook Table title wrongly says `2021/2022` — season name is forced to `2022/2023` from the filename/config.
- Transfer Effective Dates exist on **2024/25** only; earlier seasons close sold stints at `ends_on`.
- Franchise continuity (map): QUEEN'S→KING'S, ROBSON→MUNTERS, #SHAGCITY→#HOLYF**K, PERFIDIOUS/BETTER TOGETHER→EDINBURGH STEALERS, CHOULLY→PHOENIX.
- Stats↔Table GF/GA reconcile is exact for all seasons in this block.

## Regenerate

```bash
pip install xlrd==1.2.0 openpyxl
python3 scripts/import-season/extract_and_seed_founders_historical.py
# or one season:
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2019/2020
```

## Load in Supabase (SQL Editor, in order)

1. `seed_2019_20_founders.sql`
2. `seed_2020_21_founders.sql`
3. `seed_2021_22_founders.sql`
4. `seed_2022_23_founders.sql`
5. `seed_2023_24_founders.sql`
6. `seed_2024_25_founders.sql`

Safe to re-run any one file; it only replaces that Founders season. If 2020–25 are already loaded, only run `seed_2019_20_founders.sql`.
