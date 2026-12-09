import { PendingLink } from "@/components/shared/pending/pending-link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Option } from "@/components/shared/option-select";
import { OwnerFilter } from "@/components/shared/owner-filter";
import { buttonVariants } from "@/components/ui/button";
import { addDays, addMonths, formatMonth, formatWeekRange, startOfWeek } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { calendarHref, calendarViews, type CalendarParams } from "../schemas";

/** Month · Week · List tabs, ‹ Today › and the "whose calendar" filter. */
export function CalendarToolbar({
  params,
  today,
  people,
  currentUserId,
}: {
  params: CalendarParams;
  today: string;
  people: Option[];
  currentUserId: string;
}) {
  const href = (change: Partial<CalendarParams>) => calendarHref(params, change, today);
  const step = (n: number) =>
    params.view === "month" ? addMonths(params.date, n) : addDays(params.date, 7 * n);
  const period = params.view === "month" ? formatMonth(params.date) : formatWeekRange(startOfWeek(params.date));

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Calendar view" className="inline-flex rounded-lg border bg-muted/40 p-0.5">
          {calendarViews.map(({ value, label }) => {
            const active = value === params.view;
            return (
              <PendingLink
                key={value}
                href={href({ view: value })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </PendingLink>
            );
          })}
        </nav>

        {params.view === "list" ? null : (
          <div className="flex items-center gap-1">
            <PendingLink href={href({ date: step(-1) })} aria-label={params.view === "month" ? "Previous month" : "Previous week"} className={buttonVariants({ variant: "outline", size: "icon" })}>
              <ChevronLeft aria-hidden />
            </PendingLink>
            <PendingLink href={href({ date: today })} className={buttonVariants({ variant: "outline" })}>
              Today
            </PendingLink>
            <PendingLink href={href({ date: step(1) })} aria-label={params.view === "month" ? "Next month" : "Next week"} className={buttonVariants({ variant: "outline", size: "icon" })}>
              <ChevronRight aria-hidden />
            </PendingLink>
            <h2 className="ml-2 text-lg font-semibold" aria-live="polite">{period}</h2>
          </div>
        )}
      </div>

      <OwnerFilter
        param="assignee"
        noneLabel="My calendar"
        label="Whose bookings to show"
        options={[{ value: "all", label: "Everyone" }, ...people.filter((o) => o.value !== currentUserId)]}
      />
    </div>
  );
}
