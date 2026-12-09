import { z } from "zod";
import { idSchema, optionalText } from "@/lib/validation";
import { customValuesSchema } from "@/features/custom-fields/schemas";

/** Picker value: "" until chosen, then a uuid. */
const requiredId = (message: string) => z.string().min(1, { error: message }).pipe(idSchema);

export const dealSchema = z.object({
  title: z.string().trim().min(1, { error: "Give it a name" }).max(120, { error: "Keep it under 120 characters" }),
  contactId: requiredId("Choose who it's for"),
  companyId: idSchema.nullable(),
  stageId: requiredId("Choose a stage"),
  /** Kept as text in the form; "" = no value. Stored as numeric(14,2). */
  value: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v.replace(/,/g, "")), {
      error: "Enter an amount like 12500 or 12500.50",
    }),
  /** "" or YYYY-MM-DD (from <input type="date">). */
  expectedCloseDate: z
    .string()
    .refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), {
      error: "Enter a valid date",
    }),
  ownerId: idSchema.nullable(),
  notes: optionalText(2000),
  /** Custom field values (checked against the workspace's fields in the form and the action). */
  custom: customValuesSchema.optional(),
});

export type DealInput = z.infer<typeof dealSchema>;

export const emptyDeal: DealInput = {
  title: "",
  contactId: "",
  companyId: null,
  stageId: "",
  value: "",
  expectedCloseDate: "",
  ownerId: null,
  notes: "",
};

/** "12,500.50" → 12500.5; "" → null. */
export const parseMoney = (v: string) => {
  const t = v.replace(/,/g, "").trim();
  return t ? Number(t) : null;
};
