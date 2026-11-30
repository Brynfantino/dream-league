/** Shared round key / order inference for Cup Centre + Cup History. */

export function inferRoundOrder(roundName: string): number {
  const n = roundName.toLowerCase().replace(/\breplays?\b/g, "").trim();
  if (n.includes("bye")) return -1;
  if (n.includes("qualif") || n.includes("1st round")) return 0;
  if (/\b2nd\b|\bsecond\b/.test(n)) return 2;
  if (n.includes("round of 16") || n.includes("r16")) return 2;
  if (n.includes("quarter") || n.includes("qtr") || n.includes("qf")) return 4;
  if (n.includes("semi")) return 6;
  if (n.includes("final") && !n.includes("semi") && !n.includes("quarter")) {
    return 8;
  }
  return 40;
}

export function inferRoundKey(roundName: string): string {
  const n = roundName.toLowerCase();
  if (n.includes("bye")) return "bye";
  if (n.includes("qualif") || n.includes("1st round")) return "preliminary";
  if (/\b2nd\b|\bsecond\b/.test(n)) return "second_round";
  if (n.includes("round of 16")) return "round_of_16";
  if (n.includes("quarter") || n.includes("qtr")) return "quarter_final";
  if (n.includes("semi")) return "semi_final";
  if (n.includes("final")) return "final";
  return "preliminary";
}

export function primaryRoundName(roundName: string): string {
  return roundName
    .replace(/\s*replays?\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}
