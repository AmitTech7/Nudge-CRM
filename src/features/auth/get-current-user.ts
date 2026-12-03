import { redirect } from "next/navigation";
import { authService } from "@/lib/auth/auth-service";
import { industryIds, type IndustryId } from "@/lib/site-config";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  /** Details typed at sign-up (user metadata) — only used to prefill onboarding. */
  signup: { businessName: string; industry: IndustryId | undefined };
};

const isIndustryId = (v: unknown): v is IndustryId =>
  typeof v === "string" && (industryIds as readonly string[]).includes(v);

/**
 * Verifies the session with Supabase (getUser hits the Auth server) and
 * returns a UI-safe shape. Redirects to /login when signed out.
 * Reads cookies → call it inside a <Suspense> boundary.
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await authService.getUser();
  if (!user) redirect("/login");

  const meta: Record<string, unknown> = user.user_metadata ?? {};
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  return {
    id: user.id,
    email: user.email ?? "",
    fullName: str(meta.full_name) || user.email || "there",
    signup: {
      businessName: str(meta.business_name),
      industry: isIndustryId(meta.industry) ? meta.industry : undefined,
    },
  };
}
