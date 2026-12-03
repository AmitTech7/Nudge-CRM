import { cookies } from "next/headers";
import { connection } from "next/server";
import { TZ_COOKIE, todayIn } from "./dates";

/**
 * Today's date in the signed-in user's time zone (from the browser's cookie), so "overdue" and
 * "due today" match their wall clock rather than the server's UTC clock.
 * Server-only (reads cookies) → call inside <Suspense>.
 */
export async function getUserToday() {
  return todayIn(await getUserTimeZone());
}

/** The signed-in user's IANA time zone from the browser cookie (undefined → treat as UTC). */
export async function getUserTimeZone() {
  // Callers combine it with the clock, so this must run per request, never during prerender.
  await connection();
  const store = await cookies();
  const raw = store.get(TZ_COOKIE)?.value;
  try {
    return raw ? decodeURIComponent(raw) : undefined;
  } catch {
    return undefined;
  }
}
