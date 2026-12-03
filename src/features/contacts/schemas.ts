import { z } from "zod";
import { idSchema, optionalText, requiredEmail, requiredPhone, tagsSchema } from "@/lib/validation";

export const contactSources = [
  { value: "website", label: "Website" },
  { value: "referral", label: "Referral" },
  { value: "walk_in", label: "Walk-in" },
  { value: "phone", label: "Phone call" },
  { value: "social", label: "Social media" },
  { value: "ads", label: "Ads" },
  { value: "other", label: "Other" },
] as const;

const sourceIds = contactSources.map((s) => s.value) as [
  (typeof contactSources)[number]["value"],
  ...(typeof contactSources)[number]["value"][],
];

export const contactSchema = z.object({
  firstName: z.string().trim().min(1, { error: "Enter a first name" }).max(60, { error: "Keep it under 60 characters" }),
  lastName: optionalText(60),
  email: requiredEmail,
  phone: requiredPhone,
  companyId: idSchema.nullable(),
  source: z.enum(sourceIds).nullable(),
  tags: tagsSchema,
  ownerId: idSchema.nullable(),
});

export type ContactInput = z.infer<typeof contactSchema>;

export const emptyContact: ContactInput = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  companyId: null,
  source: null,
  tags: [],
  ownerId: null,
};

export const sourceLabel = (v: string | null) =>
  contactSources.find((s) => s.value === v)?.label ?? null;
