import { createClient } from "@/lib/supabase/server";
import { LOGO_BUCKET } from "@/features/organizations/queries";

export type LeadFormSettings = {
  publicKey: string;
  enabled: boolean;
  heading: string;
  intro: string | null;
  thankYou: string;
  askMessage: boolean;
  ownerId: string | null;
};

/** The workspace's lead form (members can read it), or null if it was never set up. */
export async function getLeadFormSettings(organizationId: string): Promise<LeadFormSettings | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lead_forms")
    .select("public_key, enabled, heading, intro, thank_you, ask_message, owner_id")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the lead form: ${error.message}`);
  if (!data) return null;
  return {
    publicKey: data.public_key,
    enabled: data.enabled,
    heading: data.heading,
    intro: data.intro,
    thankYou: data.thank_you,
    askMessage: data.ask_message,
    ownerId: data.owner_id,
  };
}

export type PublicLeadForm = {
  businessName: string;
  heading: string;
  intro: string | null;
  thankYou: string;
  askMessage: boolean;
  themePreset: string;
  themeColor: string | null;
  logoUrl: string | null;
};

/** Plausible form key (keeps junk out of the database call). */
const KEY_RE = /^[A-Za-z0-9_-]{16,40}$/;

/**
 * What the public form page shows, or null if the key is wrong or the form is off.
 * Works without a session: get_lead_form only returns forms that are on.
 */
export async function getPublicLeadForm(key: string): Promise<PublicLeadForm | null> {
  if (!KEY_RE.test(key)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_lead_form", { p_key: key });
  if (error) throw new Error(`Could not load the form: ${error.message}`);
  const form = data?.[0];
  if (!form) return null;

  let logoUrl: string | null = null;
  if (form.logo_path) {
    const signed = await supabase.storage.from(LOGO_BUCKET).createSignedUrl(form.logo_path, 60 * 60);
    logoUrl = signed.data?.signedUrl ?? null;
  }

  return {
    businessName: form.business_name,
    heading: form.heading,
    intro: form.intro,
    thankYou: form.thank_you,
    askMessage: form.ask_message,
    themePreset: form.theme_preset,
    themeColor: form.theme_color,
    logoUrl,
  };
}
