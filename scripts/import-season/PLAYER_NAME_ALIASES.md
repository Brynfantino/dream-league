# Player name aliases

Spreadsheet imports occasionally introduce spelling typos. App identity merge
(Player Profile, search, Records, Insights) uses
`src/lib/league/player-aliases.ts`.

## Locked merges

| Variants in source | Canonical |
|--------------------|-----------|
| `DAVIS KELLIOR-DUNN`, `DAVIS KEILLOR DUNN`, `DAVIS KEILLOR-DUNN` | **DAVIS KEILLOR-DUNN** |
| `MOHAMMED SALAH`, `MOHAMED SALAH` | **MOHAMED SALAH** |

Historical seed SQL/JSON and a Supabase data migration also rewrite these
variants to the canonical spelling so re-imports and live DB rows stay aligned.
