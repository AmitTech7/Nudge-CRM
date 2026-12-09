"use client";

import { useWords } from "@/components/shared/words-provider";
import { CircleCheck, FileText, Printer, RotateCcw, Send, ThumbsDown, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { CreateButton } from "@/components/shared/actions/create-button";
import { EntityActions } from "@/components/shared/actions/entity-actions";
import { usePendingRegion } from "@/components/shared/pending/pending-region";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Permissions } from "@/lib/permissions";
import { deleteQuote, setQuoteStatus } from "../actions";
import type { QuoteRow } from "../queries";
import { emptyQuote, quoteNumber, type QuoteStatus } from "../schemas";
import { quoteToInput } from "../to-input";
import { QuoteForm } from "./quote-form";

/** "+ New quote" on a deal. */
export function AddQuoteButton({
  dealId,
  currency,
  defaultTitle,
  label = "New quote",
  variant = "default",
}: {
  dealId: string;
  currency: string;
  defaultTitle?: string;
  label?: string;
  variant?: "default" | "outline";
}) {
  return (
    <CreateButton
      label={label}
      variant={variant}
      title="New quote"
      description="Add the items and prices. Totals are worked out for you."
      renderForm={(close) => <QuoteForm dealId={dealId} currency={currency} defaultValues={emptyQuote(defaultTitle)} onDone={close} />}
    />
  );
}

type Move = { status: QuoteStatus; label: string; icon: typeof Send };

const movesFrom: Record<QuoteStatus, Move[]> = {
  draft: [
    { status: "sent", label: "Mark as sent", icon: Send },
    { status: "accepted", label: "Client accepted", icon: CircleCheck },
  ],
  sent: [
    { status: "accepted", label: "Client accepted", icon: CircleCheck },
    { status: "declined", label: "Client declined", icon: ThumbsDown },
    { status: "draft", label: "Back to draft", icon: Undo2 },
  ],
  accepted: [],
  declined: [],
};

/** Sent / accepted / declined for an open quote, or "Undo" for an accepted or declined one. */
export function QuoteStatusMenu({ quote }: { quote: Pick<QuoteRow, "id" | "number" | "status"> }) {
  const { isPending, startTransition } = usePendingRegion();
  const name = quoteNumber(quote.number);
  const set = (status: QuoteStatus) =>
    startTransition(async () => {
      const result = await setQuoteStatus(quote.id, status);
      if (!result.ok) return void toast.error(result.message);
      toast.success(result.message);
    });

  if (quote.status === "accepted" || quote.status === "declined") {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={isPending}
        aria-label={`Undo: mark ${name} as sent again`}
        title="Undo"
        className="text-muted-foreground hover:text-foreground"
        onClick={() => set("sent")}
      >
        <RotateCcw aria-hidden />
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={isPending}
        render={<Button variant="ghost" size="icon-sm" aria-label={`Update status of ${name}`} className="text-muted-foreground hover:text-foreground" />}
      >
        <FileText aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Where is it at?</DropdownMenuLabel>
          {movesFrom[quote.status].map(({ status, label, icon: Icon }) => (
            <DropdownMenuItem key={status} onClick={() => set(status)}>
              <Icon aria-hidden /> {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Opens the printable quote in a new tab. */
export function PrintQuoteLink({ quoteId, name }: { quoteId: string; name: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <a
            href={`/quotes/${quoteId}/print`}
            target="_blank"
            rel="noopener"
            aria-label={`Print or save ${name} as PDF (opens in a new tab)`}
            className={buttonVariants({ variant: "ghost", size: "icon-sm", className: "text-muted-foreground hover:text-foreground" })}
          />
        }
      >
        <Printer aria-hidden />
      </TooltipTrigger>
      <TooltipContent>Print / PDF</TooltipContent>
    </Tooltip>
  );
}

/** Row actions for a quote: status, print, edit, delete (admins). */
export function QuoteActions({
  quote,
  currency,
  permissions,
}: {
  quote: QuoteRow;
  currency: string;
  permissions: Permissions;
}) {
  const w = useWords();
  const name = quoteNumber(quote.number);
  return (
    <EntityActions
      name={name}
      editTitle={`Edit ${name}`}
      renderEditForm={(close) => (
        <QuoteForm dealId={quote.deal_id} quoteId={quote.id} currency={currency} defaultValues={quoteToInput(quote)} onDone={close} />
      )}
      onDelete={() => deleteQuote(quote.id)}
      deleteDescription={
        quote.status === "accepted"
          ? `This is the accepted quote. The ${w.deal.oneLower} keeps its current value, and the timeline keeps its history.`
          : "The quote and its items will be removed. The timeline keeps its history."
      }
      permissions={permissions}
      extra={
        <>
          {permissions.canEdit ? <QuoteStatusMenu quote={quote} /> : null}
          <PrintQuoteLink quoteId={quote.id} name={name} />
        </>
      }
    />
  );
}
