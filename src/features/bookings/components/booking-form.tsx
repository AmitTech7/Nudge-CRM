"use client";

import { useEffect, useState } from "react";
import { useWords } from "@/components/shared/words-provider";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { Field, RequiredLegend } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatTimeRange } from "@/lib/dates";
import { formBehavior } from "@/lib/forms";
import { checkBookingClashes, createBooking, updateBooking } from "../actions";
import type { BookingFormOptions } from "../options";
import type { Clash } from "../queries";
import { addMinutes, bookingSchema, bookingTypes, type BookingInput, type BookingType } from "../schemas";
import { useRegionAction } from "@/components/shared/pending/pending-region";

/** Local date + time (the browser's zone) → ISO timestamp. */
const toIso = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();
const minutesBetween = (a: string, b: string) => {
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  return bh * 60 + bm - (ah * 60 + am);
};

/** Create or edit a booking. Warns (but still saves) when the person is already booked then. */
export function BookingForm({
  bookingId,
  defaultValues,
  options,
  onDone,
}: {
  bookingId?: string;
  defaultValues: BookingInput;
  options: BookingFormOptions;
  onDone: () => void;
}) {
  const w = useWords();
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<BookingInput>({ resolver: zodResolver(bookingSchema), ...formBehavior, defaultValues });

  const [date, startTime, endTime, assigneeId] = useWatch({ control, name: ["date", "startTime", "endTime", "assigneeId"] });
  const clashes = useClashes({ date, startTime, endTime, assigneeId, excludeId: bookingId });
  const assigneeName = options.owners.find((o) => o.value === assigneeId)?.label;
  const you = assigneeId === options.currentUserId;

  const run = useRegionAction();
  const onSubmit = async (values: BookingInput) => {
    const payload = { values, startsAt: toIso(values.date, values.startTime), endsAt: toIso(values.date, values.endTime) };
    // Saving refreshes the section this form belongs to (it shows its skeleton meanwhile).
    const result = await run(async () => (bookingId ? await updateBooking(bookingId, payload) : await createBooking(payload)));
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof BookingInput, { message: msgs[0] });
    }
    if (!result.ok) return void toast.error(result.message);
    toast.success(result.message);
    onDone();
  };

  const err = (name: keyof BookingInput) => (errors[name] ? `${name}-error` : undefined);
  const startField = register("startTime", {
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      // Keep the same length when the start moves (an hour by default).
      const next = e.target.value;
      const length = minutesBetween(startTime, getValues("endTime"));
      if (next && length > 0) setValue("endTime", addMinutes(next, length));
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <RequiredLegend />
      <Field id="title" label="What is it?" required error={errors.title?.message}>
        <Input
          id="title"
          className="h-10"
          placeholder="Site visit: 2BHK in Baner"
          autoComplete="off"
          aria-invalid={!!errors.title}
          aria-describedby={err("title")}
          {...register("title")}
        />
      </Field>
      <Field id="type" label="Type" required error={errors.type?.message}>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <OptionSelect
              id="type"
              value={field.value}
              onChange={(v) => field.onChange((v ?? "visit") as BookingType)}
              onBlur={field.onBlur}
              options={bookingTypes.map((t) => ({ value: t.value, label: t.label }))}
              placeholder="Choose a type"
              invalid={!!errors.type}
              describedBy={err("type")}
            />
          )}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="date" label="Date" required error={errors.date?.message}>
          <Input id="date" type="date" className="h-10" aria-invalid={!!errors.date} aria-describedby={err("date")} {...register("date")} />
        </Field>
        <Field id="startTime" label="Starts" required error={errors.startTime?.message}>
          <Input id="startTime" type="time" className="h-10" aria-invalid={!!errors.startTime} aria-describedby={err("startTime")} {...startField} />
        </Field>
        <Field id="endTime" label="Ends" required error={errors.endTime?.message}>
          <Input id="endTime" type="time" className="h-10" aria-invalid={!!errors.endTime} aria-describedby={err("endTime")} {...register("endTime")} />
        </Field>
      </div>

      {clashes.length ? (
        <div role="status" className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">
              {you ? "You're" : `${assigneeName ?? "This person"} is`} already booked then:
            </p>
            <ul className="mt-1 list-disc pl-4">
              {clashes.map((c) => (
                <li key={c.id}>
                  {c.title} · {formatTimeRange(c.starts_at, c.ends_at, options.timeZone)}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs">You can still save it.</p>
          </div>
        </div>
      ) : null}

      <Field id="location" label="Where" error={errors.location?.message}>
        <Input
          id="location"
          className="h-10"
          placeholder="Address, office or video link"
          autoComplete="off"
          aria-invalid={!!errors.location}
          aria-describedby={err("location")}
          {...register("location")}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="contactId" label="With" required error={errors.contactId?.message}>
          <Controller
            control={control}
            name="contactId"
            render={({ field }) => (
              <OptionSelect
                id="contactId"
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  // The deal must belong to this contact.
                  const deal = getValues("dealId");
                  if (deal && options.dealContact[deal] !== v) setValue("dealId", null);
                }}
                onBlur={field.onBlur}
                options={options.contacts}
                placeholder={`Choose ${w.contact.aOne}`}
                invalid={!!errors.contactId}
                describedBy={err("contactId")}
              />
            )}
          />
        </Field>
        <Field id="dealId" label={w.deal.one} error={errors.dealId?.message}>
          <Controller
            control={control}
            name="dealId"
            render={({ field }) => (
              <OptionSelect
                id="dealId"
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  // A booking on a deal is with the deal's contact.
                  const contact = v ? options.dealContact[v] : null;
                  if (contact) setValue("contactId", contact, { shouldValidate: Boolean(errors.contactId) });
                }}
                onBlur={field.onBlur}
                options={options.deals}
                noneLabel={`No ${w.deal.oneLower}`}
                placeholder={`Link to ${w.deal.aOne}`}
                invalid={!!errors.dealId}
                describedBy={err("dealId")}
              />
            )}
          />
        </Field>
      </div>
      <Field id="assigneeId" label="Who's going" error={errors.assigneeId?.message}>
        <Controller
          control={control}
          name="assigneeId"
          render={({ field }) => (
            <OptionSelect
              id="assigneeId"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              options={options.owners}
              noneLabel="Unassigned"
              placeholder="Who will attend?"
              invalid={!!errors.assigneeId}
              describedBy={err("assigneeId")}
            />
          )}
        />
      </Field>
      <Field id="notes" label="Notes" error={errors.notes?.message}>
        <Textarea id="notes" rows={3} placeholder="Keys with the guard, bring the brochure…" aria-invalid={!!errors.notes} aria-describedby={err("notes")} {...register("notes")} />
      </Field>

      <SubmitButton pending={isSubmitting}>{bookingId ? "Save changes" : "Book it"}</SubmitButton>
    </form>
  );
}

/** Asks the server (debounced) whether the person already has something in this slot. */
function useClashes({
  date,
  startTime,
  endTime,
  assigneeId,
  excludeId,
}: {
  date: string;
  startTime: string;
  endTime: string;
  assigneeId: string | null;
  excludeId?: string;
}) {
  const [clashes, setClashes] = useState<Clash[]>([]);
  const ready = Boolean(assigneeId && date && startTime && endTime && endTime > startTime);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const found = await checkBookingClashes({
        assigneeId,
        startsAt: toIso(date, startTime),
        endsAt: toIso(date, endTime),
        excludeId,
      });
      if (!cancelled) setClashes(found);
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, date, startTime, endTime, assigneeId, excludeId]);

  return ready ? clashes : [];
}
