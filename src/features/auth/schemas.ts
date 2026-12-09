import { z } from "zod";
import { industryIds } from "@/lib/site-config";

/** Single source of truth for password strength — used by the schemas and the live checklist. */
export const passwordRules = [
  { id: "length", label: "At least 8 characters", test: (v: string) => v.length >= 8 },
  { id: "letter", label: "One letter", test: (v: string) => /[A-Za-z]/.test(v) },
  { id: "number", label: "One number", test: (v: string) => /\d/.test(v) },
  { id: "special", label: "One special character (!@#$…)", test: (v: string) => /[^A-Za-z0-9]/.test(v) },
] as const;

/** New password + confirmation fields (register and reset password share these rules). */
const newPasswordFields = {
  password: z.string().refine((v) => passwordRules.every((r) => r.test(v)), {
    error: "Password doesn't meet all the requirements",
  }),
  confirmPassword: z.string().min(1, { error: "Confirm your password" }),
};

/** Object-level "passwords match" check, shown under the confirm field. */
const passwordsMatch = {
  error: "Passwords do not match",
  path: ["confirmPassword"],
  // Zod skips object-level checks when any field is invalid; run this one
  // as long as both password fields are present, so the mismatch shows while typing.
  when: (payload: { value: unknown }) => {
    const v = payload.value as { password?: unknown; confirmPassword?: unknown };
    return typeof v.password === "string" && typeof v.confirmPassword === "string" && v.confirmPassword.length > 0;
  },
};

export const loginSchema = z.object({
  email: z.email({ error: "Enter a valid email address" }),
  password: z.string().min(1, { error: "Password is required" }),
});

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, { error: "Enter your full name" })
      .max(80),
    businessName: z
      .string()
      .trim()
      .min(2, { error: "Enter your business name" })
      .max(120),
    industry: z.enum(industryIds, { error: "Select your industry" }),
    email: z.email({ error: "Enter a valid email address" }),
    ...newPasswordFields,
    acceptTerms: z
      .boolean()
      .refine((v) => v, { error: "You must accept the terms" }),
  })
  .refine((d) => d.password === d.confirmPassword, passwordsMatch);

/** Sign-up from a team invite: no business details (they join the inviter's workspace). */
export const memberRegisterSchema = z
  .object({
    fullName: z.string().trim().min(2, { error: "Enter your full name" }).max(80),
    email: z.email({ error: "Enter a valid email address" }),
    ...newPasswordFields,
    acceptTerms: z.boolean().refine((v) => v, { error: "You must accept the terms" }),
  })
  .refine((d) => d.password === d.confirmPassword, passwordsMatch);

export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, { error: "Enter your email address" }).pipe(
    z.email({ error: "Enter a valid email address" })
  ),
});

export const resetPasswordSchema = z
  .object(newPasswordFields)
  .refine((d) => d.password === d.confirmPassword, passwordsMatch);

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type MemberRegisterInput = z.infer<typeof memberRegisterSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
