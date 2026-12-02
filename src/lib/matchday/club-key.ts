import { canonicalizeClubName } from "@/lib/league/club-aliases";

/** Normalize API / seed club labels onto Dream League club keys. */
export function clubKey(raw: string | null | undefined): string {
  const upper = (raw ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  if (!upper) return "";
  const candidates = [
    upper,
    upper.replace(/\s+AFC$/, "").replace(/\s+FC$/, "").trim(),
    upper.replace(/\s+UNITED$/, " UTD").trim(),
    upper.replace(/\s+UTD$/, " UNITED").trim(),
  ];
  for (const c of candidates) {
    const canon = canonicalizeClubName(c);
    if (canon) return canon;
  }
  return canonicalizeClubName(upper) ?? upper;
}
