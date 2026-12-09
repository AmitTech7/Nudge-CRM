import { z } from "zod";
import { idSchema, optionalText, requiredEmail, requiredPhone, tagsSchema } from "@/lib/validation";
import { customValuesSchema } from "@/features/custom-fields/schemas";

export const companySchema = z.object({
  name: z.string().trim().min(1, { error: "Enter the name" }).max(160),
  website: optionalText(255),
  email: requiredEmail,
  phone: requiredPhone,
  address: optionalText(500),
  tags: tagsSchema,
  ownerId: idSchema.nullable(),
  /** Custom field values (checked against the workspace's fields in the form and the action). */
  custom: customValuesSchema.optional(),
});

export type CompanyInput = z.infer<typeof companySchema>;

export const emptyCompany: CompanyInput = {
  name: "",
  website: "",
  email: "",
  phone: "",
  address: "",
  tags: [],
  ownerId: null,
};
