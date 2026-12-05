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
| Undated transfers | Adjacent Stats `SOLD`→`TRANSFER` pairs → Franchise History (date unknown) |
| Cup scores | Cells `x (y-z)` → weekend net `x`, GF `y`, GA `z` |

## Regenerate

```bash
python3 scripts/import-season/extract_and_seed_2018_19_founders.py
```

Requires `xlrd` (e.g. `pip install xlrd==1.2.0`).

## Load in Supabase

1. Apply multi-league migrations (including `seasons` unique per league).
2. SQL Editor → run **`seed_2018_19_founders.sql`** (creates Founders league if missing; only deletes Founders’ `2018/2019`).
3. Browse Founders history:
   - `/l/dream-league-founders/dream-league-history/season-archive`
   - `/l/dream-league-founders/dream-league-history/cup-history`
   - `/l/dream-league-founders/dream-league-history/franchise-history`
   Live `/l/dream-league/…` stays untouched.

Re-run step 2 after regenerating the seed if squad rows looked duplicated
(e.g. Firmino twice). That came from joining multiple `public.players` rows
left by spelling merges; the seed now picks one player id per identity.

If Player Profile ownership still doubles after a re-seed, run
`cleanup_founders_2018_19_player_dupes.sql` (or re-seed again). The profile
loader also collapses identical stints across spelling-merge peer ids.

Do **not** set this season `is_active = true` for the test.