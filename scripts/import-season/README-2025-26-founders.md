# Dream League Founders — 2025/26

Inactive **final** season for community **Dream League Founders** (`dream-league-founders`).

Source workbook: `data-2025-26-founders/DL25-26.xlsx`  
Extracts: `data-2025-26-founders/*.json`  
Seed: `seed_2025_26_founders.sql`

## Locked notes

| Item | Value |
|------|--------|
| League | Dream League Founders / `dream-league-founders` |
| Season | `2025/2026` **inactive** (`2025-08-01` → `2026-05-31`) |
| Teams | 13 (table) |
| Champions | **CRÈME D'ADVOCAAT** |
| Cup winners | **WOODEN SPOON ARMY** |
| Bryn’s franchise | **DYNAMO DURHAM** (kept as-is; not `DURHAM DYNAMO`) |
| Continuity | **BETTER TOGETHER** → EDINBURGH STEALERS chain |
| Transfer dates | Stats “Effective Date” on TRANSFER rows; prior same-position stint closed on TRANSFER (even if SOLD omitted) |
| Date corrections | Effective dates before `starts_on` are bumped +1 year when that lands in-season (e.g. Sesko `2025-01-12` → `2026-01-12`) |
| Cup scores | Cells `x (y-z)` → weekend net `x`, GF `y`, GA `z` |

Does **not** touch live `dream-league` or Founders active `2026/2027`.

## Regenerate

```bash
pip install openpyxl   # once
python3 scripts/import-season/extract_and_seed_2025_26_founders.py
```

## Load in Supabase

1. Multi-league + cup_ties migrations already applied.
2. Prefer franchise continuity map live first (KING'S / PHOENIX / MUNTERS / #HOLYF**K / EDINBURGH chains).
3. SQL Editor → run **`seed_2025_26_founders.sql`** (replaces Founders `2025/2026` only; `is_active = false`).
4. Browse Founders history:
   - `/l/dream-league-founders/dream-league-history/season-archive`
   - `/l/dream-league-founders/dream-league-history/cup-history`
   - `/l/dream-league-founders/dream-league-history/all-time-table`

Stats↔Table reconcile is exact (13/13).
