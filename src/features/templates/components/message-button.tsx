"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Copy, Mail, MessageCircle, Send, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { Field } from "@/components/shared/field";
import { FormSheet } from "@/components/shared/form-sheet";
import { OptionSelect } from "@/components/shared/option-select";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { addActivity } from "@/features/activities/actions";
import { formBehavior } from "@/lib/forms";
import { useWords } from "@/components/shared/words-provider";
import { fillTemplate, mailtoLink, placeholderLabel, whatsappLink, type PlaceholderKey } from "@/lib/messages";
import { cn } from "@/lib/utils";
import type { MessageContext } from "../message-context";
import type { TemplateRow } from "../queries";
import { fitsChannel } from "../schemas";

type Channel = "whatsapp" | "email";
type Template = Pick<TemplateRow, "id" | "name" | "channel" | "subject" | "body">;

const sendSchema = z.object({
  templateId: z.string().nullable(),
  dealId: z.string().nullable(),
  subject: z.string().trim().max(200, { error: "Keep it under 200 characters" }),
  message: z.string().trim().min(1, { error: "Write a message first" }).max(4000, { error: "Keep it under 4000 characters" }),
});
type SendInput = z.infer<typeof sendSchema>;

/**
 * "Message" on a contact or deal page: pick WhatsApp or email and a template, check the filled-in
 * text, then open WhatsApp / the mail app. What was sent is logged on the timeline.
 */
export function MessageButton({
  context,
  templates,
  link,
  dealId,
}: {
  context: MessageContext;
  templates: Template[];
  /** Where the timeline entry goes. */
  link: { contactId: string } | { dealId: string };
  /** On a deal page: that deal (fixed). On a contact page: undefined (a deal can be picked). */
  dealId?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="lg" onClick={() => setOpen(true)}>
        <Send aria-hidden /> Message
      </Button>
      <FormSheet open={open} onOpenChange={setOpen} title={`Message ${context.contactName}`} description="Opens WhatsApp or your mail app with the text ready. Nudge logs it on the timeline.">
        {open ? <SendMessageForm context={context} templates={templates} link={link} fixedDealId={dealId} onDone={() => setOpen(false)} /> : null}
      </FormSheet>
    </>
  );
}

function SendMessageForm({
  context,
  templates,
  link,
  fixedDealId,
  onDone,
}: {
  context: MessageContext;
  templates: Template[];
  link: { contactId: string } | { dealId: string };
  fixedDealId?: string;
  onDone: () => void;
}) {
  const [channel, setChannel] = useState<Channel>(context.whatsapp || !context.email ? "whatsapp" : "email");
  const [missing, setMissing] = useState<PlaceholderKey[]>([]);
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SendInput>({
    resolver: zodResolver(sendSchema),
    ...formBehavior,
    defaultValues: { templateId: null, dealId: fixedDealId ?? null, subject: "", message: "" },
  });
  const message = useWatch({ control, name: "message" });
  const run = useRegionAction();
  const w = useWords();

  const choices = templates.filter((t) => fitsChannel(t.channel, channel));
  const recipient = channel === "whatsapp" ? context.whatsapp : context.email;
  const problem =
    channel === "whatsapp"
      ? context.whatsappProblem
      : context.email
        ? null
        : `Add an email address to this ${w.contact.oneLower} to send an email.`;

  /** Fill the chosen template for the chosen deal into the subject and message boxes. */
  const apply = (templateId: string | null, dealId: string | null) => {
    const template = templates.find((t) => t.id === templateId);
    if (!template) return setMissing([]);
    const values = { ...context.base, ...(dealId ? context.deals[dealId] : {}) };
    const body = fillTemplate(template.body, values);
    const subject = fillTemplate(template.subject || template.name, values);
    setValue("message", body.text.trim(), { shouldValidate: Boolean(errors.message) });
    setValue("subject", subject.text.trim());
    setMissing([...new Set([...body.missing, ...(channel === "email" ? subject.missing : [])])]);
  };

  const switchChannel = (next: Channel) => {
    setChannel(next);
    const current = templates.find((t) => t.id === getValues("templateId"));
    if (current && !fitsChannel(current.channel, next)) setValue("templateId", null);
  };

  const onSubmit = async (values: SendInput) => {
    if (!recipient) return void toast.error(problem ?? "Can't send this message.");
    // Open first (browsers block windows opened after a server round trip), then log it.
    if (channel === "whatsapp") window.open(whatsappLink(recipient, values.message), "_blank", "noopener");
    else window.location.assign(mailtoLink(recipient, values.subject, values.message));

    const body = channel === "email" && values.subject ? `Subject: ${values.subject}\n\n${values.message}` : values.message;
    const result = await run(() =>
      addActivity(link, {
        type: channel,
        body: body.slice(0, 5000),
        occurredAt: "",
        ...("contactId" in link ? { dealId: values.dealId ?? "" } : {}),
      })
    );
    if (!result.ok) return void toast.error(`Opened, but couldn't log it: ${result.message}`);
    toast.success(channel === "whatsapp" ? "WhatsApp opened and logged on the timeline" : "Email opened and logged on the timeline");
    onDone();
  };

  const copy = async () => {
    const text = channel === "email" && getValues("subject") ? `${getValues("subject")}\n\n${message}` : message;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <div role="radiogroup" aria-label="Send by" className="inline-flex w-fit rounded-lg border bg-muted/40 p-0.5">
        {(
          [
            { value: "whatsapp", label: "WhatsApp", icon: MessageCircle },
            { value: "email", label: "Email", icon: Mail },
          ] as const
        ).map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={channel === value}
            onClick={() => switchChannel(value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              channel === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      {problem ? (
        <p role="status" className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {problem}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          To: <span className="font-medium text-foreground">{channel === "whatsapp" ? `+${recipient}` : recipient}</span>
        </p>
      )}

      <div className={cn("grid gap-4", !fixedDealId && context.dealOptions.length ? "sm:grid-cols-2" : "")}>
        <Field id="templateId" label="Template">
          <Controller
            control={control}
            name="templateId"
            render={({ field }) => (
              <OptionSelect
                id="templateId"
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  apply(v, getValues("dealId"));
                }}
                onBlur={field.onBlur}
                options={choices.map((t) => ({ value: t.id, label: t.name }))}
                noneLabel="Write my own"
                placeholder={choices.length ? "Choose a template" : "No templates for this yet"}
              />
            )}
          />
        </Field>
        {!fixedDealId && context.dealOptions.length ? (
          <Field id="dealId" label={`About which ${w.deal.oneLower}?`}>
            <Controller
              control={control}
              name="dealId"
              render={({ field }) => (
                <OptionSelect
                  id="dealId"
                  value={field.value}
                  onChange={(v) => {
                    field.onChange(v);
                    apply(getValues("templateId"), v);
                  }}
                  onBlur={field.onBlur}
                  options={context.dealOptions}
                  noneLabel={`No ${w.deal.oneLower}`}
                  placeholder={`No ${w.deal.oneLower}`}
                />
              )}
            />
          </Field>
        ) : null}
      </div>

      {channel === "email" ? (
        <Field id="subject" label="Subject" error={errors.subject?.message}>
          <Input id="subject" className="h-10" autoComplete="off" aria-invalid={!!errors.subject} aria-describedby={errors.subject ? "subject-error" : undefined} {...register("subject")} />
        </Field>
      ) : null}

      <Field id="message" label="Message" required error={errors.message?.message}>
        <Textarea
          id="message"
          rows={9}
          placeholder="Pick a template or write your message"
          aria-invalid={!!errors.message}
          aria-describedby={[missing.length ? "message-missing" : "", errors.message ? "message-error" : ""].filter(Boolean).join(" ") || undefined}
          {...register("message")}
        />
        {missing.length ? (
          <p id="message-missing" role="status" className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Left blank (not known yet): {missing.map((key) => placeholderLabel(key, w)).join(", ")}. Check the text before sending.
          </p>
        ) : null}
      </Field>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <SubmitButton pending={isSubmitting}>{channel === "whatsapp" ? "Open WhatsApp" : "Open email"}</SubmitButton>
        <Button type="button" variant="outline" className="h-10" onClick={copy} disabled={!message?.trim()}>
          <Copy aria-hidden /> Copy text
        </Button>
      </div>
    </form>
  );
}
