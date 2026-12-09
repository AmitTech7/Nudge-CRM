"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck } from "lucide-react";

import { Field, RequiredLegend } from "@/components/shared/field";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { submitLead } from "../actions";
import { emptyLead, leadSchema, type LeadInput } from "../schemas";

/** The form visitors fill in. On success it's replaced by the thank-you message. */
export function PublicLeadForm({ formKey, askMessage, thankYou }: { formKey: string; askMessage: boolean; thankYou: string }) {
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LeadInput>({ resolver: zodResolver(leadSchema), ...formBehavior, defaultValues: emptyLead });

  const onSubmit = async (values: LeadInput) => {
    setProblem(null);
    const result = await submitLead(formKey, values);
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof LeadInput, { message: msgs[0] });
    }
    if (!result.ok) return setProblem(result.message);
    setSent(true);
  };

  if (sent) {
    return (
      <div role="status" className="grid justify-items-center gap-3 py-8 text-center">
        <CircleCheck className="size-12 text-primary" aria-hidden />
        <p className="text-lg font-medium">Sent!</p>
        <p className="max-w-sm whitespace-pre-line text-muted-foreground">{thankYou}</p>
      </div>
    );
  }

  const err = (name: keyof LeadInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="firstName" label="First name" required error={errors.firstName?.message}>
          <Input id="firstName" className="h-10" autoComplete="given-name" aria-invalid={!!errors.firstName} aria-describedby={err("firstName")} {...register("firstName")} />
        </Field>
        <Field id="lastName" label="Last name" error={errors.lastName?.message}>
          <Input id="lastName" className="h-10" autoComplete="family-name" aria-invalid={!!errors.lastName} aria-describedby={err("lastName")} {...register("lastName")} />
        </Field>
      </div>
      <Field id="email" label="Email" required error={errors.email?.message}>
        <Input id="email" type="email" className="h-10" autoComplete="email" aria-invalid={!!errors.email} aria-describedby={err("email")} {...register("email")} />
      </Field>
      <Field id="phone" label="Phone" required error={errors.phone?.message}>
        <Input id="phone" type="tel" className="h-10" autoComplete="tel" placeholder="+91 98765 43210" aria-invalid={!!errors.phone} aria-describedby={err("phone")} {...register("phone")} />
      </Field>
      {askMessage ? (
        <Field id="message" label="Message" error={errors.message?.message}>
          <Textarea id="message" rows={4} placeholder="What can we help you with?" aria-invalid={!!errors.message} aria-describedby={err("message")} {...register("message")} />
        </Field>
      ) : null}

      {/* Spam trap: invisible to people and screen readers; bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      {problem ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {problem}
        </p>
      ) : null}

      <SubmitButton pending={isSubmitting}>Send</SubmitButton>
    </form>
  );
}
