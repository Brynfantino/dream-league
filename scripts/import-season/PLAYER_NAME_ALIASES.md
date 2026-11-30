# Player name aliases

Spreadsheet imports occasionally introduce spelling typos, nickname forms, and
inconsistent hyphenation. App identity merge (Player Profile, search, Records,
Insights) uses `src/lib/league/player-aliases.ts`.

Historical seed SQL/JSON/CSV and a Supabase data migration also rewrite these
variants to the canonical spelling so re-imports and live DB rows stay aligned.

## Locked merges

| Variants in source | Canonical |
|--------------------|-----------|
| `DAVIS KELLIOR-DUNN`, `DAVIS KEILLOR DUNN` | **DAVIS KEILLOR-DUNN** |
| `MOHAMMED SALAH` | **MOHAMED SALAH** |
| `GABRIEL MAGAELHAES` | **GABRIEL MAGALHAES** |
| `KELECHI IHEANCHO` | **KELECHI IHEANACHO** |
| `ROBERTO FIRMINIO` | **ROBERTO FIRMINO** |
| `NICHOLAS JACKSON` | **NICOLAS JACKSON** |
| `GEORGINO RUTTER` | **GEORGINIO RUTTER** |
| `MAXWELL CORNET` | **MAXWEL CORNET** |
| `RIYADH MAHREZ` | **RIYAD MAHREZ** |
| `ADAM PHILIPS` | **ADAM PHILLIPS** |
| `YOANNE WISSA` | **YOANE WISSA** |
| `MALIK WILKS` | **MALLIK WILKS** |
| `KYLE WOOTON` | **KYLE WOOTTON** |
| `ALEXSANDER MITROVIC` | **ALEKSANDER MITROVIC** |
| `ALEKSANDER ISAK`, `ALEXSANDER ISAK` | **ALEXANDER ISAK** |
| `VIRGIL VAN DJIK` | **VIRGIL VAN DIJK** |
| `SAID BENRHAMA` | **SAID BENRAHMA** |
| `KEIFFER MOORE` | **KIEFFER MOORE** |
| `RAUL JIMINEZ` | **RAUL JIMENEZ** |
| `BRYAN MBUEMO` | **BRYAN MBEUMO** |
| `BUKAYA SAKA` | **BUKAYO SAKA** |
| `DIEGO JOTA` | **DIOGO JOTA** |
| `DANIEL ORSI` | **DANILO ORSI** |
| `ALEXIS MACALLISTER`, `ALEX MAC ALLISTER` | **ALEXIS MAC ALLISTER** |
| `BRANDON THOMAS ASANTE` | **BRANDON THOMAS-ASANTE** |
| `DOMINIC CALVERT LEWIN` | **DOMINIC CALVERT-LEWIN** |
| `HEUNG MIN SON`, `HEUNG MIN-SON`, `HEUNG-MIN SON` | **SON HEUNG-MIN** |
| `JEAN PHILIPPE MATETA` | **JEAN-PHILIPPE MATETA** |
| `JONSON CLARKE HARRIS` | **JONSON CLARKE-HARRIS** |
| `KIERNAN DEWSBURY HALL` | **KIERNAN DEWSBURY-HALL** |
| `KI JANA HOEVER` | **KI-JANA HOEVER** |
| `PIERRE EMERICK AUBAMEYANG` | **PIERRE-EMERICK AUBAMEYANG** |
| `RICKY JADE-JONES` | **RICKY-JADE JONES** |
| `MATTY GODDEN` | **MATT GODDEN** |
| `ELLIOTT LEE` | **ELLIOT LEE** |
| `ELLIOTT NEVITT` | **ELLIOT NEVITT** |
| `JOEY TAYLOR` | **JOE TAYLOR** |

## Do not merge

| Names | Why |
|-------|-----|
| JOHN STONES vs JOSH STONES | Different players |
