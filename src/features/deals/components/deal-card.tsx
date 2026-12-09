"use client";

import Link from "next/link";
import { BellRing, CalendarDays, UserRound } from "lucide-react";
import { formatMoney } from "@/lib/currencies";
import { formatDay, relativeDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Stage } from "@/features/pipelines/schemas";
import type { Deal } from "../queries";
import { CustomValue } from "@/features/custom-fields/components/custom-value";
import { storedValue, type CustomField } from "@/features/custom-fields/schemas";
import { MoveToMenu } from "./move-to-menu";

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

/** One deal on the kanban board. Drag handling lives in the board; this is just the card. */
export function DealCard({
  deal,
  stages,
  ownerName,
  currency,
  today,
  followUp,
  cardField,
  onMove,
  overlay = false,
}: {
  deal: Deal;
  stages: Stage[];
  ownerName: string | null;
  currency: string;
  /** YYYY-MM-DD from the server, so "overdue" renders the same on server and client. */
  today: string;
  /** Next open task's due date, if any. */
  followUp?: string;
  /** A custom field to show on the card (the first one marked "Show in list"). */
  cardField?: CustomField;
  /** Omit when the user can't move deals (hides the "Move to…" menu). */
  onMove?: (stageId: string) => void;
  /** Rendered in the drag overlay (lifted look, no interactive parts). */
  overlay?: boolean;
}) {
  const stage = stages.find((s) => s.id === deal.stage_id);
  const isOpen = stage?.kind === "open";
  const overdue = Boolean(isOpen && deal.expected_close_date && deal.expected_close_date < today);
  const followUpLate = Boolean(followUp && followUp < today);

  return (
    <div
      className={cn(
        "grid gap-2 rounded-lg border bg-card p-3 text-sm shadow-xs",
        overlay ? "rotate-1 cursor-grabbing shadow-lg ring-2 ring-primary/40" : "cursor-grab hover:border-primary/40"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        {overlay ? (
          <span className="font-medium leading-snug">{deal.title}</span>
        ) : (
          <Link href={`/deals/${deal.id}`} className="font-medium leading-snug hover:text-primary hover:underline">
            {deal.title}
          </Link>
        )}
        {overlay || !onMove ? null : (
          <div className="-mt-1 -mr-1 shrink-0">
            <MoveToMenu compact dealTitle={deal.title} currentStageId={deal.stage_id} stages={stages} onMove={onMove} />
          </div>
        )}
      </div>

      {deal.contact ? (
        <p className="flex items-center gap-1.5 truncate text-muted-foreground">
          <UserRound className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{deal.contact.full_name}</span>
        </p>
      ) : null}

      {cardField && storedValue(cardField, deal.custom_data) !== null ? (
        <p className="truncate text-xs text-muted-foreground">
          {cardField.label}:{" "}
          <span className="text-foreground">
            <CustomValue field={cardField} data={deal.custom_data} currency={currency} compact />
          </span>
        </p>
      ) : null}

      {followUp ? (
        <p
          className={cn(
            "flex items-center gap-1.5 text-xs",
            followUpLate ? "font-medium text-destructive" : followUp === today ? "font-medium text-primary" : "text-muted-foreground"
          )}
        >
          <BellRing className="size-3.5 shrink-0" aria-hidden />
          Follow up: {relativeDay(followUp, today)}
          {followUpLate ? <span className="sr-only">(overdue)</span> : null}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold tabular-nums">
          {deal.value == null ? <span className="font-normal text-muted-foreground">No value</span> : formatMoney(deal.value, currency)}
        </span>
        <div className="flex items-center gap-2">
          {deal.expected_close_date ? (
            <span
              className={cn("inline-flex items-center gap-1 text-xs", overdue ? "font-medium text-destructive" : "text-muted-foreground")}
              title={overdue ? "Expected close date has passed" : "Expected close date"}
            >
              <CalendarDays className="size-3.5" aria-hidden />
              {formatDay(deal.expected_close_date, { short: true })}
              {overdue ? <span className="sr-only">(overdue)</span> : null}
            </span>
          ) : null}
          {ownerName ? (
            <span
              className="grid size-6 place-items-center rounded-full bg-primary/10 text-[0.65rem] font-semibold text-primary"
              title={`Owner: ${ownerName}`}
            >
              <span aria-hidden>{initials(ownerName)}</span>
              <span className="sr-only">Owner: {ownerName}</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
