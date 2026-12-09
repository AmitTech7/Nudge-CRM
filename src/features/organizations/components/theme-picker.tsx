"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Check, Moon, Palette, Sun, Users } from "lucide-react";

import { SubmitButton } from "@/components/shared/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formBehavior } from "@/lib/forms";
import {
  HEX_RE,
  resolveTheme,
  themePresetIds,
  themePresets,
  themeSchema,
  themeStyle,
  type ThemeInput,
} from "@/lib/themes";
import { cn } from "@/lib/utils";
import { updateThemeAction } from "../actions";
import { useWords } from "@/components/shared/words-provider";

/**
 * Pick a workspace theme: 8 presets or a custom brand colour, with a live preview.
 * Used by onboarding step 2 and Settings → Appearance.
 */
export function ThemePicker({
  defaultValue,
  submitLabel = "Save theme",
  redirectTo,
}: {
  defaultValue: ThemeInput;
  submitLabel?: string;
  /** Where to go after saving (onboarding). Without it the page just refreshes (settings). */
  redirectTo?: string;
}) {
  const router = useRouter();
  const {
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ThemeInput>({
    resolver: zodResolver(themeSchema),
    ...formBehavior,
    defaultValues: defaultValue,
  });
  const [preset, color] = useWatch({ control, name: ["preset", "color"] });

  const onSubmit = async (values: ThemeInput) => {
    let result: Awaited<ReturnType<typeof updateThemeAction>>;
    try {
      result = await updateThemeAction(values);
    } catch (err) {
      // Never fail silently: surface unexpected server errors.
      console.error("updateThemeAction failed", err);
      toast.error("We couldn't save the theme. Please try again.");
      return;
    }
    for (const [name, msgs] of Object.entries(result.fieldErrors ?? {})) {
      if (msgs?.[0]) setError(name as keyof ThemeInput, { message: msgs[0] });
    }
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    if (redirectTo) router.replace(redirectTo);
    router.refresh();
  };

  // The preset swatches have no inline error slot, so report invalid submits in a toast too.
  const onInvalid = () => toast.error("Please choose a theme (and a valid colour for Custom).");

  const customColor = color && HEX_RE.test(color) ? color : "#E11D48";

  return (
    <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate className="grid gap-6 lg:grid-cols-[1fr_minmax(0,22rem)]">
      <div className="grid gap-5">
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Colour theme</legend>
          <div role="radiogroup" aria-label="Colour theme" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {themePresetIds.map((id) => (
              <Swatch
                key={id}
                label={themePresets[id].label}
                color={themePresets[id].light.primary}
                selected={preset === id}
                onSelect={() => setValue("preset", id, { shouldDirty: true })}
              />
            ))}
            <Swatch
              label="Custom"
              color={customColor}
              selected={preset === "custom"}
              icon={<Palette className="size-3.5" />}
              onSelect={() => {
                setValue("preset", "custom", { shouldDirty: true });
                if (!color) setValue("color", customColor);
              }}
            />
          </div>
        </fieldset>

        {preset === "custom" ? (
          <div className="grid gap-1.5">
            <label htmlFor="theme-color" className="text-sm font-medium">Brand colour</label>
            <Controller
              control={control}
              name="color"
              render={({ field }) => (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Pick a brand colour"
                    value={field.value && HEX_RE.test(field.value) ? field.value : customColor}
                    onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-input bg-transparent p-1"
                  />
                  <Input
                    id="theme-color"
                    value={field.value ?? ""}
                    onChange={(e) => field.onChange(e.target.value)}
                    placeholder="#E11D48"
                    maxLength={7}
                    aria-invalid={!!errors.color}
                    aria-describedby={errors.color ? "theme-color-error" : "theme-color-hint"}
                    className="h-10 max-w-36 font-mono uppercase"
                  />
                </div>
              )}
            />
            {errors.color ? (
              <p id="theme-color-error" role="alert" className="text-xs text-destructive">{errors.color.message}</p>
            ) : (
              <p id="theme-color-hint" className="text-xs text-muted-foreground">
                Use your logo&apos;s main colour. Button text switches to black or white automatically so it stays readable.
              </p>
            )}
          </div>
        ) : null}

        <SubmitButton pending={isSubmitting} className="sm:w-auto sm:px-6">{submitLabel}</SubmitButton>
      </div>

      <ThemePreview preset={preset} color={color} />
    </form>
  );
}

function Swatch({
  label,
  color,
  selected,
  icon,
  onSelect,
}: {
  label: string;
  color: string;
  selected: boolean;
  icon?: React.ReactNode;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex items-center gap-2.5 rounded-lg border p-2.5 text-left text-sm transition-colors hover:bg-muted",
        selected && "border-foreground ring-2 ring-foreground/15"
      )}
    >
      <span
        className="grid size-7 shrink-0 place-items-center rounded-full bg-(--swatch) text-white ring-1 ring-black/10"
        style={{ "--swatch": color } as React.CSSProperties}
        aria-hidden
      >
        {selected ? <Check className="size-4 drop-shadow" /> : icon}
      </span>
      <span className="font-medium">{label}</span>
    </button>
  );
}

/** Mini app shell rendered with the chosen colours (light or dark). */
function ThemePreview({ preset, color }: { preset: ThemeInput["preset"]; color: string | null }) {
  const w = useWords();
  const [dark, setDark] = useState(false);
  const theme = resolveTheme(preset, color);

  return (
    <div className="grid content-start gap-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Preview</p>
        <button
          type="button"
          onClick={() => setDark((d) => !d)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
        >
          {dark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
          {dark ? "Light" : "Dark"} preview
        </button>
      </div>
      <div
        className={cn("overflow-hidden rounded-xl border bg-background text-foreground", dark && "dark")}
        style={themeStyle(dark ? theme.dark : theme.light)}
        aria-hidden
      >
        <div className="flex">
          <div className="w-28 space-y-1 border-r bg-muted/40 p-2 text-xs">
            <div className="rounded-md bg-primary/10 px-2 py-1.5 font-medium text-primary">{w.contact.many}</div>
            <div className="px-2 py-1.5 text-muted-foreground">{w.company.many}</div>
            <div className="px-2 py-1.5 text-muted-foreground">Settings</div>
          </div>
          <div className="flex-1 space-y-3 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{w.contact.many}</span>
              <span className="rounded-md bg-primary px-2 py-1 text-[11px] font-medium text-primary-foreground">+ Add {w.contact.oneLower}</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border p-2 text-xs">
              <span className="grid size-6 place-items-center rounded-full bg-primary/10 text-primary">
                <Users className="size-3.5" />
              </span>
              <span className="flex-1">Priya Sharma</span>
              <Badge className="h-5 text-[10px]">VIP</Badge>
            </div>
            <p className="text-xs">
              Next follow-up <span className="font-medium text-primary underline">tomorrow</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
