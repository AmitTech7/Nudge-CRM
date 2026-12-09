"use server";

import { can } from "@/lib/permissions";
import { z } from "zod";
import { authService } from "@/lib/auth/auth-service";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types";
import { revalidatePath } from "next/cache";
import { currencySchema } from "@/lib/currencies";
import { labelsSchema, labelsToStore } from "@/lib/labels";
import { themeSchema } from "@/lib/themes";
import { friendlyDbError } from "@/lib/validation";
import { getCurrentMembership, getOrgContext, LOGO_BUCKET } from "./queries";
import { onboardingSchema } from "./schemas";

export async function createOrganizationAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const user = await authService.getUser();
  if (!user) return { ok: false, message: "Your session expired. Please log in again.", redirectTo: "/login" };

  // One workspace per user for now — don't create a second one on double submit.
  const existing = await getCurrentMembership(user.id);
  if (existing) {
    return { ok: true, message: "Your workspace is ready.", redirectTo: "/dashboard" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_organization", {
    org_name: parsed.data.name,
    org_industry: parsed.data.industry,
  });

  if (error || !data) {
    return { ok: false, message: "We couldn't create your workspace. Please try again." };
  }

  return {
    ok: true,
    message: "Workspace created — now make it yours.",
    data: { id: data },
    redirectTo: "/onboarding/theme",
  };
}

/** Admins change the workspace theme (preset or custom brand colour). */
export async function updateThemeAction(input: unknown): Promise<ActionResult> {
  const parsed = themeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: "Your session expired. Please log in again.", redirectTo: "/login" };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: "Only admins can change the theme." };

  const { preset, color } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ theme_preset: preset, theme_color: preset === "custom" ? color : null })
    .eq("id", ctx.organizationId)
    .select("id");
  if (error) {
    console.error("updateThemeAction: update failed", error);
    return { ok: false, message: friendlyDbError(error, "Couldn't save the theme. Try again.") };
  }
  if (!data.length) return { ok: false, message: "Only admins can change the theme." };

  revalidatePath("/", "layout");
  return { ok: true, message: "Theme saved" };
}

const ADMIN_ONLY_LOGO = "Only admins can change the logo.";

/** Save the logo the admin just uploaded (from the browser) and remove the previous file. */
export async function setLogoAction(path: unknown): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: "Your session expired. Please log in again.", redirectTo: "/login" };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: ADMIN_ONLY_LOGO };

  // Only accept a file inside this organization's own folder.
  const pathRe = new RegExp(String.raw`^${ctx.organizationId}/logo-\d+\.(png|jpe?g|webp)$`);
  const parsed = z.string().regex(pathRe).safeParse(path);
  if (!parsed.success) return { ok: false, message: "That upload isn't valid. Please try again." };

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("organizations")
    .select("logo_path")
    .eq("id", ctx.organizationId)
    .single();

  const { data, error } = await supabase
    .from("organizations")
    .update({ logo_path: parsed.data })
    .eq("id", ctx.organizationId)
    .select("id");
  if (error) {
    console.error("setLogoAction: update failed", error);
    return { ok: false, message: friendlyDbError(error, "Couldn't save the logo. Try again.") };
  }
  if (!data.length) return { ok: false, message: ADMIN_ONLY_LOGO };

  // Best effort: remove the old file so storage doesn't fill up with unused logos.
  if (current?.logo_path && current.logo_path !== parsed.data) {
    await supabase.storage.from(LOGO_BUCKET).remove([current.logo_path]);
  }

  revalidatePath("/", "layout");
  return { ok: true, message: "Logo updated" };
}

/** Remove the workspace logo (the app falls back to the Nudge logo). */
export async function removeLogoAction(): Promise<ActionResult> {
  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: "Your session expired. Please log in again.", redirectTo: "/login" };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: ADMIN_ONLY_LOGO };

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("organizations")
    .select("logo_path")
    .eq("id", ctx.organizationId)
    .single();

  const { error } = await supabase
    .from("organizations")
    .update({ logo_path: null })
    .eq("id", ctx.organizationId);
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't remove the logo. Try again.") };

  if (current?.logo_path) await supabase.storage.from(LOGO_BUCKET).remove([current.logo_path]);

  revalidatePath("/", "layout");
  return { ok: true, message: "Logo removed" };
}

/** Admins change the currency used to show deal values across the workspace. */
export async function updateCurrencyAction(input: unknown): Promise<ActionResult> {
  const parsed = currencySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: "Your session expired. Please log in again.", redirectTo: "/login" };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: "Only admins can change the currency." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ currency: parsed.data.currency })
    .eq("id", ctx.organizationId)
    .select("id");
  if (error) return { ok: false, message: friendlyDbError(error, "Couldn't save the currency. Try again.") };
  if (!data.length) return { ok: false, message: "Only admins can change the currency." };

  revalidatePath("/", "layout");
  return { ok: true, message: "Currency saved" };
}

/** Admins rename Contact / Company / Deal for the whole workspace ("Words we use"). */
export async function updateLabelsAction(input: unknown): Promise<ActionResult> {
  const parsed = labelsSchema.safeParse(input);
  if (!parsed.success) {
    // Nested paths ("contact.one") so the form can show each error under its own box.
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fieldErrors[issue.path.join(".")] ??= []).push(issue.message);
    return { ok: false, message: "Please fix the highlighted fields.", fieldErrors };
  }

  const ctx = await getOrgContext();
  if (!ctx) return { ok: false, message: "Your session expired. Please log in again.", redirectTo: "/login" };
  if (!can(ctx.role, "update", "workspace")) return { ok: false, message: "Only admins can change these words." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({ labels: labelsToStore(parsed.data) })
    .eq("id", ctx.organizationId)
    .select("id");
  if (error) {
    console.error("updateLabelsAction: update failed", error);
    return { ok: false, message: friendlyDbError(error, "Couldn't save the words. Try again.") };
  }
  if (!data.length) return { ok: false, message: "Only admins can change these words." };

  revalidatePath("/", "layout");
  return { ok: true, message: "Words saved. Everyone in your workspace now sees them." };
}
