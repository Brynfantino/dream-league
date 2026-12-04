"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "./auth";
import { createClient } from "./server";

export type ActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string };

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export async function updateDisplayNameAction(
  formData: FormData,
): Promise<ActionResult> {
  const auth = await requireUser();
  if (!auth.ok) return auth;

  const displayName = String(formData.get("display_name") ?? "").trim();
  if (displayName.length === 0) {
    return { ok: false, error: "Display name cannot be empty." };
  }
  if (displayName.length > 80) {
    return { ok: false, error: "Display name is too long." };
  }

  const { error } = await auth.supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", auth.user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/account-settings");
  return { ok: true, message: "Display name updated." };
}
