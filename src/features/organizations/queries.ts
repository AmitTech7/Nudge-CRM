import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser, type CurrentUser } from "@/features/auth/get-current-user";
import type { MemberRole } from "@/types";
import { parseLabels, wordsFrom, type Labels, type Words } from "@/lib/labels";

export type Membership = {
  role: MemberRole;
  organization: {
    id: string;
    name: string;
    industry: string;
    themePreset: string;
    themeColor: string | null;
    /** Storage path inside the private org-logos bucket, or null. */
    logoPath: string | null;
    /** ISO 4217 code used to show deal values. */
    currency: string;
    /** Digits added to local phone numbers for WhatsApp links (e.g. "91"), or null. */
    whatsappCountryCode: string | null;
    /** "Words we use": the workspace's names for contacts, companies and deals. */
    labels: Labels;
  };
};

/**
 * The signed-in user's organization (first membership by join date), or null.
 * RLS guarantees only the user's own memberships are visible.
 */
export async function getCurrentMembership(userId: string): Promise<Membership | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .select("role, organization:organizations(id, name, industry, theme_preset, theme_color, logo_path, currency, whatsapp_country_code, labels)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Could not load your organization: ${error.message}`);
  if (!data?.organization) return null;

  const org = data.organization;
  return {
    role: data.role === "admin" ? "admin" : "staff",
    organization: {
      id: org.id,
      name: org.name,
      industry: org.industry,
      themePreset: org.theme_preset,
      themeColor: org.theme_color,
      logoPath: org.logo_path,
      currency: org.currency,
      whatsappCountryCode: org.whatsapp_country_code,
      labels: parseLabels(org.labels),
    },
  };
}

export type OrgContext = { userId: string; organizationId: string; role: MemberRole; words: Words };

/**
 * For Server Actions: the verified user + their organization, or null.
 * Never trust an organization id sent by the client — use this instead.
 */
export async function getOrgContext(): Promise<OrgContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const membership = await getCurrentMembership(user.id);
  if (!membership) return null;
  return {
    userId: user.id,
    organizationId: membership.organization.id,
    role: membership.role,
    words: wordsFrom(membership.organization.labels),
  };
}

export type OrgMember = { userId: string; role: MemberRole; name: string; email: string };

/** Members of the organization (for owner pickers and owner names). */
export async function listOrgMembers(organizationId: string): Promise<OrgMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_org_members", { org_id: organizationId });
  if (error) throw new Error(`Could not load team members: ${error.message}`);
  return (data ?? []).map((m) => ({
    userId: m.user_id,
    role: m.role === "admin" ? "admin" : "staff",
    name: m.full_name,
    email: m.email,
  }));
}

/**
 * For every page inside the app: verifies the user and their organization.
 * Signed out → /login. No organization yet → /onboarding.
 * Deduplicated per request with React cache(), so layout + page share one lookup.
 * Reads cookies → call it inside a <Suspense> boundary.
 */
export const requireOrganization = cache(
  async (): Promise<{ user: CurrentUser; logoUrl: string | null } & Membership> => {
    const user = await requireUser();
    const membership = await getCurrentMembership(user.id);
    if (!membership) redirect("/onboarding");
    const logoUrl = await signedLogoUrl(membership.organization.logoPath);
    return { user, logoUrl, ...membership };
  }
);

export const LOGO_BUCKET = "org-logos";

/**
 * Short-lived URL for the private logo. Created with the user's own session, so
 * Storage RLS only allows it for members of that organization.
 */
async function signedLogoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(LOGO_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) {
    console.error("Could not sign logo URL", error.message);
    return null;
  }
  return data.signedUrl;
}

/**
 * The workspace's words ("Client" instead of "Contact", …) for Server Components.
 * Reads cookies → call it inside a <Suspense> boundary. Client Components use `useWords()`.
 */
export const getWords = cache(async (): Promise<Words> => wordsFrom((await requireOrganization()).organization.labels));
