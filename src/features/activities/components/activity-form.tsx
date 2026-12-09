"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect, type Option } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formBehavior } from "@/lib/forms";
import { cn } from "@/lib/utils";
import { addActivity, updateActivity } from "../actions";
import { activitySchema, emptyActivity, manualTypeInfo, manualTypes, type ActivityInput, type ActivityLink } from "../schemas";
import { activityIcon } from "./activity-icons";
import { useRegionAction } from "@/components/shared/pending/pending-region";
import { useWords } from "@/components/shared/words-provider";

/** datetime-local value (browser's zone) → ISO timestamp; "" stays "" (= now). */
const toIso = (local: string) => (local ? new Date(local).toISOString() : "");

/**
 * Add a note / log a call, email, WhatsApp or meeting (`link`), or edit an entry (`activityId`).
 * Inline at the top of the timeline when adding; inside a FormSheet when editing.
 * With `dealOptions` it also asks which of the contact's deals the entry is about.
 */
export function ActivityForm({
  link,
  activityId,
  defaultValues = emptyActivity(),
  dealOptions,
  onDone,
}: {
  link?: ActivityLink;
  activityId?: string;
  defaultValues?: ActivityInput;
  /** The contact's deals. Omit to hide the picker (the deal is fixed, or there are none). */
  dealOptions?: Option[];
  onDone?: () => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ActivityInput>({ resolver: zodResolver(activitySchema), ...formBehavior, defaultValues });

  const w = useWords();
  const type = useWatch({ control, name: "type" });
  const info = manualTypeInfo(type);
  const editing = Boolean(activityId);
  const suffix = editing ? "-edit" : "";
  const ids = { body: `activity-body${suffix}`, when: `activity-when${suffix}`, deal: `activity-deal${suffix}` };
  const pickDeal = Boolean(dealOptions?.length);

  const run = useRegionAction();
  const onSubmit = async (values: ActivityInput) => {
    const payload = { ...values, occurredAt: toIso(values.occurredAt), ...(pickDeal ? {} : { dealId: undefined }) };
    // Saving refreshes the section this form belongs to (it shows its skeleton meanwhile).
    const result = await run(async () => (activityId ? await updateActivity(activityId, payload) : await addActivity(link, payload)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof ActivityInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    // Keep the type and deal for the next entry — people often log several in a row.
    if (!editing) reset(emptyActivity(values.type, pickDeal ? values.dealId : undefined));
    onDone?.();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className={cn("grid gap-3", !editing && "rounded-xl border bg-card p-3 sm:p-4")}>
      {editing ? <RequiredLegend /> : null}

      <div role="radiogroup" aria-label="What are you adding?" className="flex flex-wrap gap-1.5">
        {manualTypes.map((t) => {
          const Icon = activityIcon[t.value];
          const selected = t.value === type;
          return (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setValue("type", t.value, { shouldDirty: true })}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                selected ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {t.label}
            </button>
          );
        })}
      </div>

      <Field id={ids.body} label={info.label} required error={errors.body?.message}>
        <Textarea
          id={ids.body}
          rows={editing ? 6 : 3}
          placeholder={info.placeholder}
          aria-invalid={!!errors.body}
          aria-describedby={errors.body ? `${ids.body}-error` : undefined}
          {...register("body")}
        />
      </Field>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        {pickDeal && dealOptions ? (
          <Field id={ids.deal} label={`About which ${w.deal.oneLower}?`} error={errors.dealId?.message}>
            <div className="sm:w-64">
              <Controller
                control={control}
                name="dealId"
                render={({ field }) => (
                  <OptionSelect
                    id={ids.deal}
                    value={field.value || null}
                    onChange={(v) => field.onChange(v ?? "")}
                    onBlur={field.onBlur}
                    options={dealOptions}
                    noneLabel={`General (no ${w.deal.oneLower})`}
                    placeholder={`General (no ${w.deal.oneLower})`}
                    invalid={!!errors.dealId}
                    describedBy={errors.dealId ? `${ids.deal}-error` : undefined}
                  />
                )}
              />
            </div>
          </Field>
        ) : null}
        <Field id={ids.when} label="When (leave empty for now)" error={errors.occurredAt?.message}>
          <Input
            id={ids.when}
            type="datetime-local"
            className="h-10 sm:w-60"
            aria-invalid={!!errors.occurredAt}
            aria-describedby={errors.occurredAt ? `${ids.when}-error` : undefined}
            {...register("occurredAt")}
          />
        </Field>
        <SubmitButton pending={isSubmitting} className={editing ? "sm:ml-auto" : "sm:ml-auto sm:w-auto"}>
          {editing ? "Save changes" : info.action}
        </SubmitButton>
      </div>
    </form>
  );
}
