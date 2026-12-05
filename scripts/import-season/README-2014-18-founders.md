# Dream League Founders — 2014/15–2017/18

Inactive seasons for community **Dream League Founders** (`dream-league-founders`).

| Season | Champions | Cup winners | Seed |
|--------|-----------|-------------|------|
| 2014/2015 | WOODEN SPOON ARMY | NEWQUAY HORNETS | `seed_2014_15_founders.sql` |
| 2015/2016 | CRÈME D'ADVOCAAT | NEWQUAY HORNETS | `seed_2015_16_founders.sql` |
| 2016/2017 | GLENS | SURREAL MADRID | `seed_2016_17_founders.sql` |
| 2017/2018 | GLENS | WOODEN SPOON ARMY | `seed_2017_18_founders.sql` |

## Locked notes

- `is_active = false`; league-scoped deletes only.
- Early franchise names kept as workbook text: **ARKANSAS WHITES**, **SHAG CITY**, **LISBON LIONS CELTIC**, **CHOULLY SHUFFLERS** — continuity aliases map them for All-time / Franchise History.
- No Transfers sheet — sold stints closed at `ends_on`; `undated_transfers.json` for Franchise History.
- Mixed-case Cup sheets (2016/17, 2017/18) and typo `Queens's XI` normalized to table names.
- Stats↔Table GF/GA exact for all four.

## Regenerate

```bash
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2014/2015
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2015/2016
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2016/2017
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2017/2018
```

## Load in Supabase

1. `scripts/import-season/seed_2014_15_founders.sql`
2. `scripts/import-season/seed_2015_16_founders.sql`
3. `scripts/import-season/seed_2016_17_founders.sql`
4. `scripts/import-season/seed_2017_18_founders.sql`
