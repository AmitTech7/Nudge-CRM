import { type NextRequest, NextResponse } from "next/server";
import { exchangeAuthLink, RECOVERY_COOKIE, RECOVERY_COOKIE_MAX_AGE } from "@/lib/auth/exchange-link";

/**
 * Landing point for Supabase email links (password reset, and any future magic links).
 * Exchanges the link for a session, then redirects to `?next=`.
 * Password-reset links also get a short-lived recovery marker so only they can open /reset-password.
 */
export async function GET(request: NextRequest) {
  const { ok, next } = await exchangeAuthLink(request);
  const isReset = next === "/reset-password";

  const url = request.nextUrl.clone();
  url.search = "";

  if (!ok) {
    url.pathname = isReset ? "/forgot-password" : "/login";
    url.searchParams.set("error", isReset ? "link_expired" : "confirm_failed");
    return NextResponse.redirect(url);
  }

  url.pathname = next;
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
