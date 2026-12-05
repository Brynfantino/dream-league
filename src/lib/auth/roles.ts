import type { UserRole } from "@/types/database";

export function canAccessCommissionerConsole(
  role: UserRole | null | undefined,
): boolean {
  return role === "commissioner" || role === "platform_admin";
}

export function canAccessPlatformAdministration(
  role: UserRole | null | undefined,
): boolean {
  return role === "platform_admin";
}

/** Blueprint-facing labels for the platform hub and account surfaces. */
export function roleDisplayName(
  role: UserRole | null | undefined,
): string {
  switch (role) {
    case "manager":
      return "Manager";
    case "commissioner":
      return "League Owner";
    case "platform_admin":
      return "Platform Administrator";
    case "visitor":
      return "Visitor";
    default:
      return "Visitor";
  }
}

/** Visitors become managers when linked; elevated roles stay put. */
export function roleAfterManagerLink(current: UserRole): UserRole {
  if (current === "visitor") return "manager";
  return current;
}

/** Managers with no remaining seats drop back to visitor. */
export function roleAfterManagerUnlink(
  current: UserRole,
  remainingLinks: number,
): UserRole {
  if (current === "manager" && remainingLinks <= 0) return "visitor";
  return current;
}
