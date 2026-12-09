import { z } from "zod";
import { capitalise, type Term } from "@/lib/labels";

/** Optional free text: "" allowed in the form; actions store it as null. */
export const optionalText = (max: number) =>
  z.string().trim().max(max, { error: `Keep it under ${max} characters` });

export const optionalEmail = optionalText(255).refine(
  (v) => v === "" || z.email().safeParse(v).success,
  { error: "Enter a valid email address" }
);

export const requiredEmail = z
  .string()
  .trim()
  .min(1, { error: "Enter an email address" })
  .max(255, { error: "Keep it under 255 characters" })
  .refine((v) => z.email().safeParse(v).success, { error: "Enter a valid email address" });

/** Digits only — matches the database's `phone_digits` column used for uniqueness. */
export const phoneDigits = (v: string) => v.replace(/\D/g, "");

export const requiredPhone = z
  .string()
  .trim()
  .min(1, { error: "Enter a phone number" })
  .max(40, { error: "Keep it under 40 characters" })
  .refine((v) => {
    const n = phoneDigits(v).length;
    return n >= 7 && n <= 15;
  }, { error: "Enter a valid phone number (7–15 digits)" });

export const tagsSchema = z
  .array(z.string().trim().min(1).max(30, { error: "Tags must be under 30 characters" }))
  .max(10, { error: "Use at most 10 tags" });

export const idSchema = z.uuid({ error: "Invalid id" });

/** "" / whitespace → null for nullable DB columns. */
export const emptyToNull = (v: string | null | undefined) => {
  const t = v?.trim();
  return t ? t : null;
};

type DbError = { code?: string; message?: string } | null;

/**
 * Turn a database error into an action result. Duplicate email/phone (unique index
 * `<table>_org_email_key` / `<table>_org_phone_key`) becomes a field error so the
 * form highlights the exact input.
 */
export function dbErrorToResult(error: DbError, noun: Term, fallback: string) {
  if (error?.code === "23505") {
    const msg = error.message ?? "";
    if (msg.includes("_org_email_key")) {
      return { ok: false as const, message: `This email is already used by another ${noun.oneLower}.`, fieldErrors: { email: [`${capitalise(noun.aOne)} with this email already exists`] } };
    }
    if (msg.includes("_org_phone_key")) {
      return { ok: false as const, message: `This phone number is already used by another ${noun.oneLower}.`, fieldErrors: { phone: [`${capitalise(noun.aOne)} with this phone number already exists`] } };
    }
  }
  return { ok: false as const, message: friendlyDbError(error, fallback) };
}

/** Map Postgres/PostgREST errors to friendly messages for action results. */
export function friendlyDbError(error: DbError, fallback: string) {
  switch (error?.code) {
    case "42501":
      return "You don't have permission to do that.";
    case "23503":
      return "A linked record no longer exists. Refresh and try again.";
    case "23514":
      return "Some values are invalid. Check the form and try again.";
    default:
      return fallback;
  }
}
