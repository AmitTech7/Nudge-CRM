import Link from "next/link";
import { Handshake } from "lucide-react";
import { canChangeOwn } from "@/lib/permissions";
import { formatDay, formatMoment, toDateTimeLocal, zonedParts } from "@/lib/dates";
import type { MemberRole } from "@/types";
import { cn } from "@/lib/utils";
import type { Option } from "@/components/shared/option-select";
import type { Activity } from "../queries";
import { isManualType, manualTypeInfo, type ManualType } from "../schemas";
import { ActivityActions } from "./activity-actions";
import { activityIcon } from "./activity-icons";
import { formatMoney } from "@/lib/currencies";
import { paymentMethodLabel } from "@/features/payments/schemas";
import { quoteNumber } from "@/features/quotes/schemas";
import type { Words } from "@/lib/labels";

export type TimelineViewer = {
  userId: string;
  role: MemberRole;
  /** The viewer's IANA time zone and today's date in it. */
  timeZone: string | undefined;
  today: string;
  /** Workspace currency, for quote and payment entries. */
  currency: string;
};

/** Sentence for an automatic entry, from the names snapshotted when it happened. */
function systemText(a: Activity, viewer: TimelineViewer, w: Words) {
  const m = a.meta;
  const deal = m.dealTitle ? `“${m.dealTitle}”` : w.deal.one;
  const booking = m.bookingTitle ? `“${m.bookingTitle}”` : "Booking";
  const at = (iso: string | undefined) => (iso ? formatMoment(iso, viewer.timeZone, viewer.today) : "a new time");
  const quote = m.quoteNumber ? quoteNumber(m.quoteNumber) : "Quote";
  const amount = m.amount == null ? "" : ` (${formatMoney(m.amount, viewer.currency)})`;
  switch (a.type) {
    case "quote_sent":
      return `${quote} sent${m.quoteTitle ? `: ${m.quoteTitle}` : ""}${amount}`;
    case "quote_accepted":
      return `${quote} accepted 🎉${amount}`;
    case "quote_declined":
      return `${quote} declined`;
    case "lead_captured":
      return m.returning ? `New enquiry from the website form (existing ${w.contact.oneLower})` : "New lead from the website form";
    case "document_uploaded":
      return `Uploaded: ${m.documentName ?? "a file"}`;
    case "payment_received":
      return `Payment received: ${m.amount == null ? "" : formatMoney(m.amount, viewer.currency)}${m.method ? ` · ${paymentMethodLabel(m.method)}` : ""}`;
    case "booking_scheduled":
      return `${booking} booked for ${at(m.startsAt)}`;
    case "booking_rescheduled":
      return `${booking} moved to ${at(m.startsAt)}`;
    case "booking_done":
      return `${booking} done ✓`;
    case "booking_cancelled":
      return `${booking} cancelled`;
    case "booking_no_show":
      return `${booking}: no-show`;
    case "deal_created":
      return `${deal} created${m.stage ? ` in ${m.stage}` : ""}`;
    case "stage_changed":
      if (m.kind === "won") return `Won 🎉 — ${deal} moved to ${m.to ?? "a won stage"}`;
      if (m.kind === "lost") return `Lost — ${deal} moved to ${m.to ?? "a lost stage"}`;
      return `Moved from ${m.from ?? "?"} to ${m.to ?? "?"}`;
    case "task_completed":
      return `Completed: ${m.taskTitle ?? "a task"}`;
    case "deal_deleted":
      return m.dealTitle ? `Deleted ${w.deal.oneLower} ${deal}` : `Deleted ${w.deal.aOne}`;
    default:
      return "";
  }
}

/**
 * Vertical timeline, newest first. Manual entries show who wrote them and — for the author
 * or an admin — edit / delete. Automatic entries are lighter, one line, never editable.
 */
export function Timeline({
  rows,
  viewer,
  people,
  showDeal,
  dealOptions,
  words,
}: {
  rows: Activity[];
  viewer: TimelineViewer;
  /** The workspace's words, for automatic entries ("Trip created"). */
  words: Words;
  /** user id → display name. */
  people: Record<string, string>;
  /** On a contact page, tag entries with their deal. */
  showDeal: boolean;
  /** The contact's deals, offered in the edit drawer. */
  dealOptions?: Option[];
}) {
  return (
    <ol className="relative grid gap-0">
      {rows.map((a, i) => {
        const Icon = activityIcon[a.type];
        const manual = isManualType(a.type);
        const isAuthor = a.created_by === viewer.userId;
        const author = a.created_by ? (isAuthor ? "You" : (people[a.created_by] ?? "Former member")) : a.type === "lead_captured" ? "Lead form" : "Nudge";
        const when = formatMoment(a.occurred_at, viewer.timeZone, viewer.today);
        const last = i === rows.length - 1;
        const dealChip =
          showDeal && a.deal ? (
            <Link
              href={`/deals/${a.deal.id}`}
              className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-muted px-2 py-0.5 text-[0.7rem] text-muted-foreground hover:text-primary"
            >
              <Handshake className="size-3 shrink-0" aria-hidden />
              <span className="truncate">{a.deal.title}</span>
            </Link>
          ) : null;

        return (
          <li key={a.id} className="relative flex gap-3 pb-5">
            {/* connector line */}
            {last ? null : <span className="absolute top-8 bottom-0 left-4 w-px -translate-x-1/2 bg-border" aria-hidden />}
            <span
              className={cn(
                "z-10 grid size-8 shrink-0 place-items-center rounded-full border",
                manual ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                a.type === "stage_changed" && a.meta.kind === "won" && "bg-green-500/10 text-green-600 dark:text-green-400",
                a.type === "stage_changed" && a.meta.kind === "lost" && "bg-destructive/10 text-destructive",
                a.type === "booking_done" && "bg-green-500/10 text-green-600 dark:text-green-400",
                a.type === "booking_no_show" && "bg-destructive/10 text-destructive"
              )}
              aria-hidden
            >
              <Icon className="size-4" />
            </span>

            {isManualType(a.type) ? (
              <ManualEntry
                activity={a}
                type={a.type}
                viewer={viewer}
                author={author}
                isAuthor={isAuthor}
                when={when}
                dealChip={dealChip}
                dealOptions={dealOptions}
              />
            ) : (
              <div className="min-w-0 flex-1 pt-1.5">
                <p className="text-sm">
                  <span className={cn(((a.type === "stage_changed" && a.meta.kind === "won") || a.type === "quote_accepted" || a.type === "payment_received" || a.type === "lead_captured") && "font-medium")}>{systemText(a, viewer, words)}</span>
                </p>
                {a.type === "lead_captured" && a.body ? (
                  <p className="mt-1.5 rounded-lg border bg-muted/40 p-2.5 text-sm whitespace-pre-line">{a.body}</p>
                ) : null}
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {author} · <time dateTime={a.occurred_at}>{when}</time>
                  </span>
                  {dealChip}
                </p>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** A note / logged call: card with author, time, text and (author or admin) edit / delete. */
function ManualEntry({
  activity: a,
  type,
  viewer,
  author,
  isAuthor,
  when,
  dealChip,
  dealOptions,
}: {
  activity: Activity;
  type: ManualType;
  viewer: TimelineViewer;
  author: string;
  isAuthor: boolean;
  when: string;
  dealChip: React.ReactNode;
  dealOptions?: Option[];
}) {
  const label = manualTypeInfo(type).label;
  const canEdit = canChangeOwn(viewer.role, "update", "activities", isAuthor);
  const canDelete = canChangeOwn(viewer.role, "delete", "activities", isAuthor);

  return (
    <div className="min-w-0 flex-1 rounded-lg border bg-card px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{label}</span>
          {" · "}
          {author}
          {" · "}
          <time dateTime={a.occurred_at}>{when}</time>
        </p>
        {canEdit || canDelete ? (
          <div className="-my-1 -mr-1 shrink-0">
            <ActivityActions
              activityId={a.id}
              name={`${label.toLowerCase()} from ${formatDay(zonedParts(a.occurred_at, viewer.timeZone).date, { short: true })}`}
              values={{
                type,
                body: a.body ?? "",
                occurredAt: toDateTimeLocal(a.occurred_at, viewer.timeZone),
                ...(dealOptions?.length ? { dealId: a.deal_id ?? "" } : {}),
              }}
              canEdit={canEdit}
              canDelete={canDelete}
              dealOptions={dealOptions}
            />
          </div>
        ) : null}
      </div>
      <p className="mt-1 text-sm break-words whitespace-pre-wrap">{a.body}</p>
      {dealChip ? <div className="mt-2">{dealChip}</div> : null}
    </div>
  );
}
