import type { NextRequest } from "next/server";
import { exportCompanies } from "@/features/export/exports";

/** CSV of the companies list (admins), with the same filters as the page: /companies/export?q=… */
export async function GET(request: NextRequest) {
  return exportCompanies(Object.fromEntries(request.nextUrl.searchParams));
}
