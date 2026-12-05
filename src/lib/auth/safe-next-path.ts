const DEFAULT_NEXT = "/select-franchise";

/**
 * Only same-origin relative paths. Rejects protocol-relative (`//…`),
 * backslash tricks, and absolute URLs so post-login redirects stay on-site.
 */
export function safeAuthNextPath(nextRaw: string | null): string {
  if (!nextRaw) return DEFAULT_NEXT;
  if (!nextRaw.startsWith("/")) return DEFAULT_NEXT;
  if (nextRaw.startsWith("//") || nextRaw.startsWith("/\\")) return DEFAULT_NEXT;
  if (nextRaw.includes("\\") || nextRaw.includes("@")) return DEFAULT_NEXT;

  try {
    const parsed = new URL(nextRaw, "http://local.invalid");
    if (parsed.origin !== "http://local.invalid") return DEFAULT_NEXT;
    if (parsed.username || parsed.password) return DEFAULT_NEXT;
    return `${parsed.pathname}${parsed.search}${parsed.hash}` || DEFAULT_NEXT;
  } catch {
    return DEFAULT_NEXT;
  }
}
