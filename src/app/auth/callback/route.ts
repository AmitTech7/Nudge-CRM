import type { NextRequest } from "next/server";
import { finishAuthLink } from "@/lib/auth/exchange-link";

/**
 * Landing point for Supabase email links (magic links, and reset links already sent before /auth/reset).
 * Exchanges the link for a session, then redirects to `?next=`.
 * Password-reset links (`?next=/reset-password` or `type=recovery`) go to the reset page.
 */
export async function GET(request: NextRequest) {
  return finishAuthLink(request);
}
