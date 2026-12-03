import { Asterisk } from "lucide-react";
import { Label } from "@/components/ui/label";

/** Red asterisk + screen-reader text for required fields. */
export function RequiredMark() {
  return (
    <>
      <Asterisk className="ml-0.5 inline-block size-3 align-super text-destructive" aria-hidden strokeWidth={3} />
      <span className="sr-only">(required)</span>
    </>
  );
}

/** Small legend shown at the top of forms that have required fields. */
export function RequiredLegend() {
  return (
    <p className="flex items-center gap-1 text-xs text-muted-foreground">
      <Asterisk className="size-3 text-destructive" aria-hidden strokeWidth={3} />
      Required field
    </p>
  );
}

export function Field({
  id,
  label,
  error,
  required = false,
  children,
  aside,
}: {
  id: string;
  label: string;
  error?: string;
  /** Shows a red asterisk next to the label. */
  required?: boolean;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="gap-0.5">
          {label}
          {required ? <RequiredMark /> : null}
        </Label>
        {aside}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
