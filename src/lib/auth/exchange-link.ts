import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Marks a session that came from a password-reset email (see /auth/callback and /reset-password). */
export const RECOVERY_COOKIE = "nudge_recovery";
export const RECOVERY_COOKIE_MAX_AGE = 15 * 60; // seconds

/** Only same-site relative paths, to prevent open redirects. */
export function safeNextPath(value: string | null | undefined, fallback = "/dashboard") {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : fallback;
}

/**
 * Turn a Supabase email link into a session, using the server client (sets auth cookies).
 * Handles the PKCE `?code=` format (default templates) and `?token_hash=&type=` (custom templates).
 */
export async function exchangeAuthLink(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(searchParams.get("next"));

  const supabase = await createClient();
  let ok = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) console.error("Auth link exchange failed:", error.message);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) console.error("Auth link verification failed:", error.message);
    ok = !error;
  }

  return { ok, next, type };
}

/**
 * Exchange the link, then redirect: password resets to /reset-password (with the recovery marker),
 * everything else to `?next=`. A failed reset goes back to /forgot-password with a friendly message.
 */
export async function finishAuthLink(request: NextRequest, { reset = false }: { reset?: boolean } = {}) {
  const { ok, next, type } = await exchangeAuthLink(request);
  const isReset = reset || type === "recovery" || next === "/reset-password";

  const url = request.nextUrl.clone();
  url.search = "";

  if (!ok) {
    url.pathname = isReset ? "/forgot-password" : "/login";
    url.searchParams.set("error", isReset ? "link_expired" : "confirm_failed");
    return NextResponse.redirect(url);
  }

  url.pathname = isReset ? "/reset-password" : next;
  const response = NextResponse.redirect(url);
  if (isReset) {
    response.cookies.set(RECOVERY_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: RECOVERY_COOKIE_MAX_AGE,
    });
  }
  return response;
}
