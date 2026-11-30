/**
 * Canonical player names for identity merge / display.
 * Spreadsheet imports occasionally introduce spelling typos.
 *
 * Only merge spellings of the **same** person.
 */

const PLAYER_ALIASES: Record<string, string> = {
  // Davis Keillor-Dunn — hyphen + "Keillor" (not Kellior / space)
  "DAVIS KEILLOR-DUNN": "DAVIS KEILLOR-DUNN",
  "DAVIS KELLIOR-DUNN": "DAVIS KEILLOR-DUNN",
  "DAVIS KEILLOR DUNN": "DAVIS KEILLOR-DUNN",

  // Mohamed Salah — one "m" in Mohamed (not Mohammed)
  "MOHAMED SALAH": "MOHAMED SALAH",
  "MOHAMMED SALAH": "MOHAMED SALAH",
};

/** Uppercase + collapse whitespace, then apply alias map. */
export function canonicalizePlayerName(
  name: string | null | undefined,
): string {
  if (name == null) return "";
  const key = name.trim().replace(/\s+/g, " ").toUpperCase();
  if (!key) return "";
  return PLAYER_ALIASES[key] ?? key;
}

/**
 * All known source spellings that map to the same canonical name,
 * including the canonical form itself. Used for peer-row DB lookups.
 */
export function playerNameVariants(canonicalOrRaw: string): string[] {
  const canonical = canonicalizePlayerName(canonicalOrRaw);
  if (!canonical) return [];
  const variants = new Set<string>([canonical]);
  for (const [alias, target] of Object.entries(PLAYER_ALIASES)) {
    if (target === canonical) variants.add(alias);
  }
  return [...variants];
}
