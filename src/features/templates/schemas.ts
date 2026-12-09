import { z } from "zod";
import { optionalText } from "@/lib/validation";

export const templateChannels = [
  { value: "both", label: "WhatsApp and email" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
] as const;

export type TemplateChannel = (typeof templateChannels)[number]["value"];
const channelValues = templateChannels.map((c) => c.value) as [TemplateChannel, ...TemplateChannel[]];

export const toTemplateChannel = (v: string): TemplateChannel =>
  (channelValues as readonly string[]).includes(v) ? (v as TemplateChannel) : "both";

export const channelLabel = (v: TemplateChannel) => templateChannels.find((c) => c.value === v)?.label ?? v;

/** Can this template be used for that channel? */
export const fitsChannel = (template: TemplateChannel, channel: "whatsapp" | "email") => template === "both" || template === channel;

export const templateSchema = z.object({
  name: z.string().trim().min(1, { error: "Give the template a name" }).max(80, { error: "Keep it under 80 characters" }),
  channel: z.enum(channelValues, { error: "Choose where it's used" }),
  /** Email only; "" = use the template name. */
  subject: optionalText(200),
  body: z.string().trim().min(1, { error: "Write the message" }).max(2000, { error: "Keep it under 2000 characters" }),
});

export type TemplateInput = z.infer<typeof templateSchema>;

export const emptyTemplate: TemplateInput = { name: "", channel: "both", subject: "", body: "" };

/** Default WhatsApp country code (digits only, as stored). "" clears it. */
export const countryCodeSchema = z.object({
  countryCode: z
    .string()
    .trim()
    .transform((v) => v.replace(/^(\+|00)/, ""))
    .refine((v) => v === "" || /^[1-9]\d{0,3}$/.test(v), { error: "Enter a country code like +91 or +44" }),
});

export type CountryCodeInput = z.input<typeof countryCodeSchema>;
