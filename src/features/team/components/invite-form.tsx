"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { formBehavior } from "@/lib/forms";
import { createInvite } from "../actions";
import { emptyInvite, inviteSchema, memberRoles, roleHint, type InviteInput } from "../schemas";
import { useWords } from "@/components/shared/words-provider";

/** Email + role → an invite link (handed to `onCreated` to show and copy). */
export function InviteForm({ onCreated }: { onCreated: (url: string, email: string) => void }) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InviteInput>({ resolver: zodResolver(inviteSchema), ...formBehavior, defaultValues: emptyInvite });

  const run = useRegionAction();
  const onSubmit = async (values: InviteInput) => {
    const result = await run(() => createInvite(values));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof InviteInput, { message: msgs[0] });
    }
    if (!result.ok || !result.data) return void toast.error(result.message);
    toast.success(result.message);
    onCreated(result.data.url, values.email.trim().toLowerCase());
  };

  const role = useWatch({ control, name: "role" });
  const w = useWords();
  const hint = roleHint(role, w);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="email" label="Their email" required error={errors.email?.message}>
        <Input
          id="email"
          type="email"
          className="h-10"
          placeholder="priya@yourbusiness.com"
          autoComplete="off"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : "email-hint"}
          {...register("email")}
        />
        <p id="email-hint" className="text-xs text-muted-foreground">
          They must sign up or log in with this email to join.
        </p>
      </Field>
      <Field id="role" label="Role" required error={errors.role?.message}>
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <OptionSelect
              id="role"
              value={field.value}
              onChange={(v) => field.onChange(v === "admin" ? "admin" : "staff")}
              onBlur={field.onBlur}
              options={memberRoles.map((r) => ({ value: r.value, label: r.label }))}
              placeholder="Choose a role"
              invalid={!!errors.role}
              describedBy={errors.role ? "role-error" : "role-hint"}
            />
          )}
        />
        {hint ? (
          <p id="role-hint" className="text-xs text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </Field>
      <SubmitButton pending={isSubmitting}>Create invite link</SubmitButton>
    </form>
  );
}
