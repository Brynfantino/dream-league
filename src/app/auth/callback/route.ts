import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * OAuth / magic-link callback — exchanges the auth code for a session cookie.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextRaw = url.searchParams.get("next") ?? "/account-settings";
  const next = nextRaw.startsWith("/") ? nextRaw : "/account-settings";

  if (code) {
    const supabase = await createClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        const fail = new URL("/login", url.origin);
        fail.searchParams.set("error", error.message);
        return NextResponse.redirect(fail);
      }
    }
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
