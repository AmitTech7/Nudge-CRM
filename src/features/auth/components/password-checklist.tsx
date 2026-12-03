import { Check, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import { passwordRules } from "../schemas";

export function PasswordChecklist({ id, value }: { id?: string; value: string }) {
  return (
    <ul id={id} aria-live="polite" className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
      {passwordRules.map((rule) => {
        const met = rule.test(value);
        return (
          <li
            key={rule.id}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              met ? "text-primary" : "text-muted-foreground"
            )}
          >
            {met ? <Check className="size-3.5 shrink-0" /> : <Circle className="size-3 shrink-0" />}
            <span>
              {rule.label}
              <span className="sr-only">{met ? " — done" : " — not yet"}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
