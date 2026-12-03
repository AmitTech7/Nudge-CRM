import { z } from "zod";

/** Colour variables a workspace theme controls (everything else stays the Nudge base theme). */
export type ThemeVars = { primary: string; primaryForeground: string };
export type ThemeMode = { light: ThemeVars; dark: ThemeVars };

const WHITE = "oklch(0.985 0 0)";

export const themePresetIds = ["indigo", "emerald", "ocean", "rose", "amber", "violet", "teal", "slate"] as const;
export type ThemePresetId = (typeof themePresetIds)[number];
export type ThemeChoice = ThemePresetId | "custom";

/**
 * Curated presets. Light mode uses a deep shade with white text; dark mode uses a
 * brighter shade with a dark text colour so buttons stay readable (WCAG AA).
 */
export const themePresets: Record<ThemePresetId, { label: string } & ThemeMode> = {
  indigo: {
    label: "Indigo",
    light: { primary: "oklch(0.511 0.23 277)", primaryForeground: WHITE },
    dark: { primary: "oklch(0.673 0.182 277)", primaryForeground: WHITE },
  },
  emerald: {
    label: "Emerald",
    light: { primary: "oklch(0.508 0.118 165.612)", primaryForeground: WHITE },
    dark: { primary: "oklch(0.765 0.177 163.223)", primaryForeground: "oklch(0.262 0.051 172.552)" },
  },
  ocean: {
    label: "Ocean",
    light: { primary: "oklch(0.488 0.243 264.376)", primaryForeground: WHITE },
    dark: { primary: "oklch(0.707 0.165 254.624)", primaryForeground: "oklch(0.282 0.091 267.935)" },
  },
  rose: {
    label: "Rose",
    light: { primary: "oklch(0.514 0.222 16.935)", primaryForeground: WHITE },
    dark: { primary: "oklch(0.712 0.194 13.428)", primaryForeground: "oklch(0.271 0.105 12.094)" },
  },
  amber: {
    label: "Amber",
    light: { primary: "oklch(0.666 0.179 58.318)", primaryForeground: "oklch(0.279 0.077 45.635)" },
    dark: { primary: "oklch(0.828 0.189 84.429)", primaryForeground: "oklch(0.279 0.077 45.635)" },
  },
  violet: {
    label: "Violet",
    light: { primary: "oklch(0.491 0.27 292.581)", primaryForeground: WHITE },
    dark: { primary: "oklch(0.702 0.183 293.541)", primaryForeground: "oklch(0.283 0.141 291.089)" },
  },
  teal: {
    label: "Teal",
    light: { primary: "oklch(0.511 0.096 186.391)", primaryForeground: WHITE },
    dark: { primary: "oklch(0.777 0.152 181.912)", primaryForeground: "oklch(0.277 0.046 192.524)" },
  },
  slate: {
    label: "Slate",
    light: { primary: "oklch(0.279 0.041 260.031)", primaryForeground: WHITE },
    dark: { primary: "oklch(0.869 0.022 252.894)", primaryForeground: "oklch(0.208 0.042 265.755)" },
  },
};

/** DB value → a valid theme choice (unknown values fall back to indigo). */
export function toThemeChoice(value: string): ThemeChoice {
  return value === "custom" || value in themePresets ? (value as ThemeChoice) : "indigo";
}

export const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** White or near-black text — whichever reads better on the given background. */
export function readableTextOn(hex: string) {
  const l = luminance(hex);
  return contrast(l, 1) >= contrast(l, luminance("#0a0a0a")) ? "#ffffff" : "#0a0a0a";
}

/** Theme colours for a preset, or for a custom brand hex (same colour in light and dark). */
export function resolveTheme(preset: string, color: string | null): ThemeMode {
  if (preset === "custom" && color && HEX_RE.test(color)) {
    const vars = { primary: color, primaryForeground: readableTextOn(color) };
    return { light: vars, dark: vars };
  }
  const known = themePresets[preset as ThemePresetId] ?? themePresets.indigo;
  return { light: known.light, dark: known.dark };
}

const block = (v: ThemeVars) =>
  `--primary:${v.primary};--primary-foreground:${v.primaryForeground};--ring:${v.primary};`;

/**
 * CSS that overrides the base theme. `html:root` / `html.dark:root` out-rank the
 * `:root` / `.dark` rules in globals.css regardless of stylesheet order.
 * All values come from the preset table or a regex-validated hex.
 */
export function themeCss(theme: ThemeMode) {
  return `html:root{${block(theme.light)}}html.dark:root{${block(theme.dark)}}`;
}

/** Inline CSS variables for a preview container (CLAUDE.md allows inline style for CSS variables). */
export function themeStyle(v: ThemeVars): React.CSSProperties {
  return { "--primary": v.primary, "--primary-foreground": v.primaryForeground, "--ring": v.primary } as React.CSSProperties;
}

export const themeSchema = z
  .object({
    preset: z.enum([...themePresetIds, "custom"]),
    color: z.string().trim().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.preset !== "custom") return;
    if (!v.color || !HEX_RE.test(v.color)) {
      ctx.addIssue({ code: "custom", path: ["color"], message: "Enter a colour like #E11D48" });
    }
  });

export type ThemeInput = z.infer<typeof themeSchema>;
