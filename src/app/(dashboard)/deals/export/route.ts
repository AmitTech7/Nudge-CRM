import type { NextRequest } from "next/server";
import { exportDeals } from "@/features/export/exports";

/** CSV of the deals list (admins), with the same filters as the page: /deals/export?q=… */
export async function GET(request: NextRequest) {
  return exportDeals(Object.fromEntries(request.nextUrl.searchParams));
}
