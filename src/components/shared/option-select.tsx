"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const NONE = "__none__";

export type Option = { value: string; label: string };

/** Select over a list of options with an optional "none" choice mapped to `null`. */
export function OptionSelect({
  id,
  value,
  onChange,
  onBlur,
  options,
  noneLabel,
  placeholder,
  invalid,
  describedBy,
}: {
  id: string;
  value: string | null;
  onChange: (value: string | null) => void;
  onBlur?: () => void;
  options: Option[];
  /** When set, adds a first option that clears the value. */
  noneLabel?: string;
  placeholder: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const items = noneLabel ? [{ value: NONE, label: noneLabel }, ...options] : options;

  return (
    <Select
      items={items}
      value={value ?? (noneLabel ? NONE : null)}
      onValueChange={(v) => onChange(v === NONE || v == null ? null : String(v))}
    >
      <SelectTrigger
        id={id}
        className="h-10 w-full"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onBlur={onBlur}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
