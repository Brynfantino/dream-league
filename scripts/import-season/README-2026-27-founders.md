# Dream League Founders — 2026/27 (active)

Active season for community **Dream League Founders** (`dream-league-founders`).

Source workbook: `data-2026-27-founders/DL26-27.xlsx`  
Extracts: `data-2026-27-founders/*.json`  
Seed: `seed_2026_27_founders.sql`

## Locked notes

| Item | Value |
|------|--------|
| League | Dream League Founders / `dream-league-founders` |
| Season | `2026/2027` **active** (`2026-08-01` → `2027-05-31`) |
| Teams | 13 (table) |
| Bryn’s franchise | **DYNAMO DURHAM** (kept as-is; not `DURHAM DYNAMO`) |
| Cup | Round labels only — no ties inserted |
| Transfer dates | Stats “Effective Date” on TRANSFER rows; prior same-position stint closed even when SOLD omitted (e.g. Reid→Donley) |
| Name aliases | `SAM SZMODICS` → `SAMMIE SZMODICS` (matches historical + live spelling) |

Does **not** touch live `dream-league` `2026/2027`.

## Regenerate

```bash
pip install openpyxl   # once
python3 scripts/import-season/extract_and_seed_2026_27_founders.py
```

## Load in Supabase

1. Multi-league migrations already applied.
2. SQL Editor → run **`seed_2026_27_founders.sql`**.
   - Creates/ensures Founders league
   - Deactivates any other Founders active season
   - Replaces Founders `2026/2027` only
   - Links `bryn.coombe@hotmail.com` → **DYNAMO DURHAM**
3. Sign in → **My Franchises** should show:
   - Durham Dynamo (Dream League)
   - Dynamo Durham (Dream League Founders)

## Browse

- `/l/dream-league-founders/dashboard` (after selecting Dynamo Durham)
- History still includes inactive Founders `2018/2019` under the same league slug
