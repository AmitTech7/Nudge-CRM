import { type NextRequest, NextResponse } from "next/server";
import { exchangeAuthLink } from "@/lib/auth/exchange-link";

/**
 * Landing point for sign-up confirmation emails (kept so links already sent keep working).
 * Shares the exchange logic with /auth/callback.
 */
export async function GET(request: NextRequest) {
  const { ok, next } = await exchangeAuthLink(request);

  const url = request.nextUrl.clone();
  url.search = "";
  if (ok) {
    url.pathname = next;
  } else {
    url.pathname = "/login";
    url.searchParams.set("error", "confirm_failed");
  }
  return NextResponse.redirect(url);
}
