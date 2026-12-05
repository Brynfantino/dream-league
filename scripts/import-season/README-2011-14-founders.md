# Dream League Founders — 2011/12–2013/14

Inactive seasons for community **Dream League Founders** (`dream-league-founders`).

| Season | Champions | Cup winners | Seed |
|--------|-----------|-------------|------|
| 2011/2012 | GLENS | WOODEN SPOON ARMY | `seed_2011_12_founders.sql` |
| 2012/2013 | CRÈME D'ADVOCAAT | DYNAMO DURHAM | `seed_2012_13_founders.sql` |
| 2013/2014 | WOODEN SPOON ARMY | ALTERNATIVE ULSTERMEN | `seed_2013_14_founders.sql` |

## Locked notes

- `is_active = false`; league-scoped deletes only.
- **2011/12** includes one-season franchise **AINGARTH ATHLETIC** (Rob Murray) and Bryn as **EXCELLENT QUESTION** (continuity → DYNAMO DURHAM).
- **2012/13** and **2013/14** Cup sheets leave the Winners cell blank — winners inferred from Final / Replay nets.
- **2013/14** Surreal Madrid Stats FOR sum is 99 vs Table 100 — locked +1 GF on Nahki Wells so derived points match the Table.
- No Transfers sheet — sold stints closed at `ends_on`; `undated_transfers.json` for Franchise History.
- Stats↔Table GF/GA exact after the Surreal patch.

## Regenerate

```bash
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2011/2012
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2012/2013
python3 scripts/import-season/extract_and_seed_founders_historical.py --season 2013/2014
```

## Load in Supabase

1. `scripts/import-season/seed_2011_12_founders.sql`
2. `scripts/import-season/seed_2012_13_founders.sql`
3. `scripts/import-season/seed_2013_14_founders.sql`
