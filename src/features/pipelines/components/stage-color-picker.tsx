"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { stageColors, type StageColor } from "../schemas";
import { stageDotClass } from "../stage-colors";

/** Row of colour swatches; behaves as a radio group (arrow keys move between swatches). */
export function StageColorPicker({
  id,
  value,
  onChange,
  describedBy,
}: {
  id: string;
  value: StageColor;
  onChange: (color: StageColor) => void;
  describedBy?: string;
}) {
  const move = (delta: number) => {
    const i = stageColors.indexOf(value);
    const next = stageColors[(i + delta + stageColors.length) % stageColors.length];
    onChange(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };

  return (
    <div
      id={id}
      role="radiogroup"
      aria-describedby={describedBy}
      className="flex flex-wrap gap-2"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); }
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      }}
    >
      {stageColors.map((color) => {
        const selected = color === value;
        return (
          <button
            key={color}
            id={`${id}-${color}`}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={color}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(color)}
            className={cn(
              "grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring",
              stageDotClass[color],
              selected && "ring-2 ring-foreground"
            )}
          >
            {selected ? <Check className="size-4 text-white" aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}
