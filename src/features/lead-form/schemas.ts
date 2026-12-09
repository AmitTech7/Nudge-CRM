import { z } from "zod";
import { idSchema, optionalText, requiredEmail, requiredPhone } from "@/lib/validation";

/** What a visitor fills in on the public form. Same rules as the contact form. */
export const leadSchema = z.object({
  firstName: z.string().trim().min(1, { error: "Enter your first name" }).max(60, { error: "Keep it under 60 characters" }),
  lastName: optionalText(60),
  email: requiredEmail,
  phone: requiredPhone,
  message: optionalText(2000),
  /** Spam trap: hidden from people, so only bots fill it in. */
  website: z.string().max(200),
});

export type LeadInput = z.infer<typeof leadSchema>;

export const emptyLead: LeadInput = { firstName: "", lastName: "", email: "", phone: "", message: "", website: "" };

/** Lead form settings (admins). */
export const leadFormSettingsSchema = z.object({
  enabled: z.boolean(),
  heading: z.string().trim().min(1, { error: "Enter a heading" }).max(80, { error: "Keep it under 80 characters" }),
  intro: optionalText(300),
  thankYou: z.string().trim().min(1, { error: "Enter a thank-you message" }).max(300, { error: "Keep it under 300 characters" }),
  askMessage: z.boolean(),
  ownerId: idSchema.nullable(),
});

export type LeadFormSettingsInput = z.infer<typeof leadFormSettingsSchema>;

export const defaultLeadFormSettings: LeadFormSettingsInput = {
  enabled: false,
  heading: "Get in touch",
  intro: "",
  thankYou: "Thanks! We'll get back to you soon.",
  askMessage: true,
  ownerId: null,
};

/** Public link path for a form key. */
export const leadFormPath = (key: string) => `/f/${key}`;
