import type { StageColor } from "./schemas";

/**
 * Stage colours are user data (like label colours), so they use Tailwind's palette
 * rather than theme tokens. Full class strings so Tailwind can see them.
 */
export const stageDotClass: Record<StageColor, string> = {
  slate: "bg-slate-400",
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  pink: "bg-pink-500",
  orange: "bg-orange-500",
  amber: "bg-amber-500",
  green: "bg-green-500",
  teal: "bg-teal-500",
  red: "bg-red-500",
};

export const stageBadgeClass: Record<StageColor, string> = {
  slate: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
  blue: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  violet: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  pink: "bg-pink-500/10 text-pink-700 dark:text-pink-300",
  orange: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  green: "bg-green-500/10 text-green-700 dark:text-green-300",
  teal: "bg-teal-500/10 text-teal-700 dark:text-teal-300",
  red: "bg-red-500/10 text-red-700 dark:text-red-300",
};

/** Top border on kanban columns. */
export const stageBorderClass: Record<StageColor, string> = {
  slate: "border-t-slate-400",
  blue: "border-t-blue-500",
  violet: "border-t-violet-500",
  pink: "border-t-pink-500",
  orange: "border-t-orange-500",
  amber: "border-t-amber-500",
  green: "border-t-green-500",
  teal: "border-t-teal-500",
  red: "border-t-red-500",
};
