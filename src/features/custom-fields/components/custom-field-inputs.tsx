"use client";

import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { Field, RequiredMark } from "@/components/shared/field";
import { OptionSelect } from "@/components/shared/option-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CustomField, CustomFormValue } from "../schemas";

/** errors.custom from react-hook-form → the message for one field. */
function messageFor(errors: unknown, key: string): string | undefined {
  if (!errors || typeof errors !== "object") return undefined;
  const entry = (errors as Record<string, unknown>)[key];
  if (!entry || typeof entry !== "object") return undefined;
  const message = (entry as { message?: unknown }).message;
  return typeof message === "string" ? message : undefined;
}

const placeholders: Partial<Record<CustomField["type"], string>> = {
  number: "0",
  money: "12500",
  url: "example.com",
};

/**
 * "More details": one input per custom field, in the admin's order. Values live under `custom.<key>`.
 * `initial` = the values the form opened with, so a choice removed from the list later still shows.
 */
export function CustomFieldInputs<T extends FieldValues>({
  fields,
  control,
  errors,
  currency,
  initial,
}: {
  fields: CustomField[];
  control: Control<T>;
  /** `formState.errors.custom` */
  errors: unknown;
  currency?: string;
  initial?: Record<string, CustomFormValue>;
}) {
  if (fields.length === 0) return null;

  return (
    <div className="border-t pt-4">
    <fieldset className="m-0 grid min-w-0 gap-4 border-0 p-0">
      <legend className="mb-4 p-0 text-sm font-semibold">More details</legend>
      {fields.map((f) => {
        const id = `custom-${f.key}`;
        const error = messageFor(errors, f.key);
        const describedBy = error ? `${id}-error` : undefined;
        const name = `custom.${f.key}` as Path<T>;
        const start = initial?.[f.key];

        if (f.type === "checkbox") {
          return (
            <Controller
              key={f.id}
              control={control}
              name={name}
              render={({ field }) => (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox id={id} checked={field.value === true} onCheckedChange={(checked) => field.onChange(checked === true)} />
                  {f.label}
                </label>
              )}
            />
          );
        }

        if (f.type === "multi_select") {
          const choices = [...new Set([...f.options, ...(Array.isArray(start) ? start : [])])];
          return (
            <Controller
              key={f.id}
              control={control}
              name={name}
              render={({ field }) => {
                const picked: string[] = Array.isArray(field.value) ? field.value : [];
                const toggle = (choice: string, on: boolean) =>
                  field.onChange(on ? [...picked, choice] : picked.filter((p) => p !== choice));
                return (
                  <fieldset className="grid gap-1.5" aria-describedby={describedBy} aria-invalid={!!error}>
                    <legend className="mb-1.5 text-sm font-medium">
                      {f.label}
                      {f.required ? <RequiredMark /> : null}
                    </legend>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {choices.map((choice) => (
                        <label key={choice} className="flex items-center gap-2 text-sm">
                          <Checkbox checked={picked.includes(choice)} onCheckedChange={(checked) => toggle(choice, checked === true)} />
                          {choice}
                        </label>
                      ))}
                    </div>
                    {error ? (
                      <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
                        {error}
                      </p>
                    ) : null}
                  </fieldset>
                );
              }}
            />
          );
        }

        const label = f.type === "money" && currency ? `${f.label} (${currency})` : f.label;

        if (f.type === "select") {
          const choices = [...new Set([...f.options, ...(typeof start === "string" && start ? [start] : [])])];
          return (
            <Field key={f.id} id={id} label={label} required={f.required} error={error}>
              <Controller
                control={control}
                name={name}
                render={({ field }) => (
                  <OptionSelect
                    id={id}
                    value={typeof field.value === "string" && field.value ? field.value : null}
                    onChange={(v) => field.onChange(v ?? "")}
                    onBlur={field.onBlur}
                    options={choices.map((c) => ({ value: c, label: c }))}
                    noneLabel={f.required ? undefined : "Not set"}
                    placeholder="Choose one"
                    invalid={!!error}
                    describedBy={describedBy}
                  />
                )}
              />
            </Field>
          );
        }

        return (
          <Field key={f.id} id={id} label={label} required={f.required} error={error}>
            <Controller
              control={control}
              name={name}
              render={({ field }) => {
                const value = typeof field.value === "string" ? field.value : "";
                return f.type === "long_text" ? (
                  <Textarea
                    id={id}
                    rows={3}
                    value={value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    aria-invalid={!!error}
                    aria-describedby={describedBy}
                  />
                ) : (
                  <Input
                    id={id}
                    className="h-10"
                    type={f.type === "date" ? "date" : f.type === "url" ? "url" : "text"}
                    inputMode={f.type === "number" || f.type === "money" ? "decimal" : undefined}
                    placeholder={placeholders[f.type]}
                    autoComplete="off"
                    value={value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    aria-invalid={!!error}
                    aria-describedby={describedBy}
                  />
                );
              }}
            />
          </Field>
        );
      })}
    </fieldset>
    </div>
  );
}
