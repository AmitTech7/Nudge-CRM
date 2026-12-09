"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { formBehavior } from "@/lib/forms";
import { capitalise } from "@/lib/labels";
import { useWords } from "@/components/shared/words-provider";
import { whatsappNumber } from "@/lib/messages";
import { updateCountryCode } from "../actions";
import { countryCodeSchema, type CountryCodeInput } from "../schemas";

const SAMPLE = "098765 43210";

/** Default country code for WhatsApp links, with a live example. */
export function CountryCodeForm({ defaultValue }: { defaultValue: string | null }) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CountryCodeInput, unknown, { countryCode: string }>({
    resolver: zodResolver(countryCodeSchema),
    ...formBehavior,
    defaultValues: { countryCode: defaultValue ? `+${defaultValue}` : "" },
  });
  const w = useWords();
  const typed = useWatch({ control, name: "countryCode" }).trim().replace(/^(\+|00)/, "");
  const example = /^[1-9]\d{0,3}$/.test(typed) ? whatsappNumber(SAMPLE, typed) : null;

  const onSubmit = async (values: { countryCode: string }) => {
    const result = await updateCountryCode(values);
    if (result.fieldErrors?.countryCode?.[0]) setError("countryCode", { message: result.fieldErrors.countryCode[0] });
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid max-w-sm gap-4">
      <Field id="countryCode" label="Default country code" error={errors.countryCode?.message}>
        <Input
          id="countryCode"
          className="h-10 w-32"
          inputMode="tel"
          placeholder="+91"
          autoComplete="off"
          aria-invalid={!!errors.countryCode}
          aria-describedby={["countryCode-example", errors.countryCode ? "countryCode-error" : ""].filter(Boolean).join(" ")}
          {...register("countryCode")}
        />
        <p id="countryCode-example" className="text-xs text-muted-foreground">
          {example
            ? `${capitalise(w.contact.aOne)} saved as ${SAMPLE} gets WhatsApp link wa.me/${example}. Numbers saved with + stay as they are.`
            : "Added to numbers saved without a country code. Leave empty if your team always saves numbers with +."}
        </p>
      </Field>
      <SubmitButton pending={isSubmitting} className="w-fit px-6">Save country code</SubmitButton>
    </form>
  );
}
