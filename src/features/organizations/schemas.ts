import { z } from "zod";
import { industryIds } from "@/lib/site-config";

export const onboardingSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: "Enter your business name" })
    .max(120, { error: "Keep it under 120 characters" }),
  industry: z.enum(industryIds, { error: "Select your industry" }),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;
