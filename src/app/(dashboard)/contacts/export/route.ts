import type { NextRequest } from "next/server";
import { exportContacts } from "@/features/export/exports";

/** CSV of the contacts list (admins), with the same filters as the page: /contacts/export?q=… */
export async function GET(request: NextRequest) {
  return exportContacts(Object.fromEntries(request.nextUrl.searchParams));
}
