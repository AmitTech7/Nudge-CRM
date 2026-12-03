"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { industryOptions, type IndustryId } from "@/lib/site-config";

type IndustrySelectProps = {
  id: string;
  value: IndustryId | undefined;
  onChange: (value: IndustryId | undefined) => void;
  onBlur?: () => void;
  invalid?: boolean;
  describedBy?: string;
};

/** Controlled industry picker used by sign-up and onboarding. */
export function IndustrySelect({ id, value, onChange, onBlur, invalid, describedBy }: IndustrySelectProps) {
  return (
    <Select
      items={industryOptions}
      value={value ?? null}
      onValueChange={(v) => onChange((v as IndustryId | null) ?? undefined)}
    >
      <SelectTrigger
        id={id}
        className="h-10 w-full"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onBlur={onBlur}
      >
        <SelectValue placeholder="Select your industry" />
      </SelectTrigger>
      <SelectContent>
        {industryOptions.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
