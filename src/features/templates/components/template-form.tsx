"use client";

import { useRef } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { placeholdersFor, unknownPlaceholders } from "@/lib/messages";
import { useWords } from "@/components/shared/words-provider";
import { createTemplate, updateTemplate } from "../actions";
import { templateChannels, templateSchema, type TemplateChannel, type TemplateInput } from "../schemas";

/** Add or edit a message template. Placeholder chips insert {{…}} where the cursor is. */
export function TemplateForm({ templateId, defaultValues, onDone }: { templateId?: string; defaultValues: TemplateInput; onDone: () => void }) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<TemplateInput>({ resolver: zodResolver(templateSchema), ...formBehavior, defaultValues });
  const [channel, body] = useWatch({ control, name: ["channel", "body"] });
  const typos = unknownPlaceholders(body);
  const w = useWords();
  const chips = placeholdersFor(w);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const { ref: registerBodyRef, ...bodyField } = register("body");

  const insert = (key: string) => {
    const el = bodyRef.current;
    const current = getValues("body");
    const token = `{{${key}}}`;
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    setValue("body", current.slice(0, start) + token + current.slice(end), { shouldDirty: true, shouldValidate: Boolean(errors.body) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const run = useRegionAction();
  const onSubmit = async (values: TemplateInput) => {
    const result = await run(() => (templateId ? updateTemplate(templateId, values) : createTemplate(values)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof TemplateInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof TemplateInput) => (errors[name] ? `${name}-error` : undefined);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Name" required error={errors.name?.message}>
          <Input id="name" className="h-10" placeholder="Site visit follow-up" autoComplete="off" aria-invalid={!!errors.name} aria-describedby={err("name")} {...register("name")} />
        </Field>
        <Field id="channel" label="Use for" required error={errors.channel?.message}>
          <Controller
            control={control}
            name="channel"
            render={({ field }) => (
              <OptionSelect
                id="channel"
                value={field.value}
                onChange={(v) => field.onChange((v ?? "both") as TemplateChannel)}
                onBlur={field.onBlur}
                options={templateChannels.map((c) => ({ value: c.value, label: c.label }))}
                placeholder="WhatsApp, email or both"
                invalid={!!errors.channel}
                describedBy={err("channel")}
              />
            )}
          />
        </Field>
      </div>
      {channel === "whatsapp" ? null : (
        <Field id="subject" label="Email subject" error={errors.subject?.message}>
          <Input id="subject" className="h-10" placeholder="Leave empty to use the template name" autoComplete="off" aria-invalid={!!errors.subject} aria-describedby={err("subject")} {...register("subject")} />
        </Field>
      )}
      <Field id="body" label="Message" required error={errors.body?.message}>
        <Textarea
          id="body"
          rows={7}
          placeholder={"Hi {{first_name}}, thanks for visiting today…"}
          aria-invalid={!!errors.body}
          aria-describedby={["body-placeholders", err("body")].filter(Boolean).join(" ")}
          {...bodyField}
          ref={(el) => {
            registerBodyRef(el);
            bodyRef.current = el;
          }}
        />
        <div id="body-placeholders" className="grid gap-1.5">
          <p className="text-xs text-muted-foreground">Insert details that fill in for each {w.contact.oneLower}:</p>
          <div className="flex flex-wrap gap-1.5">
            {chips.map((p) => (
              <Button key={p.key} type="button" variant="outline" size="xs" onClick={() => insert(p.key)}>
                {p.label}
              </Button>
            ))}
          </div>
        </div>
        {typos.length ? (
          <p role="status" className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
            <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
            Not a known detail, so it will be sent as typed: {typos.map((t) => `{{${t}}}`).join(", ")}
          </p>
        ) : null}
      </Field>
      <SubmitButton pending={isSubmitting}>{templateId ? "Save changes" : "Add template"}</SubmitButton>
    </form>
  );
}
