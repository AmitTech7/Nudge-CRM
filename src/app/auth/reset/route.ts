import type { NextRequest } from "next/server";
import { finishAuthLink } from "@/lib/auth/exchange-link";

/**
 * Landing point for password-reset emails. Always a reset, whichever link format the email template uses
 * (`?token_hash=…&type=recovery` or `?code=…`), so it never needs a `?next=` that Supabase might drop.
 */
export async function GET(request: NextRequest) {
  return finishAuthLink(request, { reset: true });
}
