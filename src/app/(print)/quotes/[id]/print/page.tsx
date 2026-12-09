import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getWords, requireOrganization } from "@/features/organizations/queries";
import { PrintButton } from "@/features/quotes/components/print-button";
import { getQuoteForPrint, type PrintQuote } from "@/features/quotes/queries";
import { quoteNumber } from "@/features/quotes/schemas";
import { formatMoney } from "@/lib/currencies";
import { formatDay } from "@/lib/dates";

export const metadata: Metadata = { title: "Quote" };

type Params = Promise<{ id: string }>;

/** A clean, printable quote (no app shell). The browser's print dialog saves it as a PDF. */
export default function PrintQuotePage({ params }: { params: Params }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 print:max-w-none print:p-0">
      <Suspense fallback={<PrintSkeleton />}>
        <PrintableQuote params={params} />
      </Suspense>
    </main>
  );
}

async function PrintableQuote({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ organization, logoUrl }, quote, w] = await Promise.all([requireOrganization(), getQuoteForPrint(id), getWords()]);
  if (!quote) notFound();

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={quote.deal ? `/deals/${quote.deal.id}` : "/quotes"} className={buttonVariants({ variant: "ghost" })}>
          <ArrowLeft aria-hidden /> {quote.deal ? `Back to the ${w.deal.oneLower}` : "Back to quotes"}
        </Link>
        <PrintButton />
      </div>
      <QuoteDocument quote={quote} orgName={organization.name} logoUrl={logoUrl} currency={organization.currency} />
    </>
  );
}

function QuoteDocument({
  quote,
  orgName,
  logoUrl,
  currency,
}: {
  quote: PrintQuote;
  orgName: string;
  logoUrl: string | null;
  currency: string;
}) {
  const money = (n: number) => formatMoney(n, currency);
  const contact = quote.deal?.contact;
  const company = quote.deal?.company;
  const showDiscount = quote.items.some((i) => Number(i.discount_percent) > 0);

  return (
    <article className="space-y-8 rounded-xl border bg-card p-8 text-card-foreground shadow-sm print:rounded-none print:border-0 print:bg-transparent print:p-0 print:text-black print:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="space-y-2">
          {logoUrl ? (
            // unoptimized: the private, signed URL must not be cached by the image optimizer
            <Image src={logoUrl} alt={`${orgName} logo`} width={180} height={64} unoptimized className="max-h-16 w-auto max-w-[180px] object-contain" />
          ) : null}
          <p className="text-lg font-semibold">{orgName}</p>
        </div>
        <div className="text-right">
          <h1 className="text-2xl font-semibold tracking-tight">Quote</h1>
          <p className="font-medium tabular-nums">{quoteNumber(quote.number)}</p>
          <p className="text-sm text-muted-foreground print:text-black/70">Date: {formatDay(quote.created_at.slice(0, 10))}</p>
          {quote.valid_until ? (
            <p className="text-sm text-muted-foreground print:text-black/70">Valid until: {formatDay(quote.valid_until)}</p>
          ) : null}
        </div>
      </header>

      <section className="grid gap-6 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase print:text-black/70">Prepared for</h2>
          <div className="mt-1 text-sm">
            {contact ? <p className="font-medium">{contact.full_name}</p> : null}
            {company ? <p>{company.name}</p> : null}
            {company?.address ? <p className="whitespace-pre-line">{company.address}</p> : null}
            {contact?.email ? <p>{contact.email}</p> : null}
            {contact?.phone ? <p>{contact.phone}</p> : null}
          </div>
        </div>
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase print:text-black/70">For</h2>
          <p className="mt-1 text-sm font-medium">{quote.title}</p>
        </div>
      </section>

      <table className="w-full text-sm">
        <caption className="sr-only">Items</caption>
        <thead>
          <tr className="border-b text-left text-xs tracking-wide text-muted-foreground uppercase print:border-black/30 print:text-black/70">
            <th scope="col" className="w-8 py-2 pr-2 font-semibold">#</th>
            <th scope="col" className="py-2 pr-2 font-semibold">Description</th>
            <th scope="col" className="py-2 pr-2 text-right font-semibold">Qty</th>
            <th scope="col" className="py-2 pr-2 text-right font-semibold">Unit price</th>
            {showDiscount ? <th scope="col" className="py-2 pr-2 text-right font-semibold">Disc.</th> : null}
            <th scope="col" className="py-2 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {quote.items.map((item, i) => (
            <tr key={item.id} className="border-b align-top print:border-black/15">
              <td className="py-2 pr-2 text-muted-foreground tabular-nums print:text-black/70">{i + 1}</td>
              <td className="py-2 pr-2 whitespace-pre-line">{item.description}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{Number(item.quantity)}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{money(item.unit_price)}</td>
              {showDiscount ? (
                <td className="py-2 pr-2 text-right tabular-nums">{Number(item.discount_percent) ? `${Number(item.discount_percent)}%` : "—"}</td>
              ) : null}
              <td className="py-2 text-right font-medium tabular-nums">{money(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ml-auto grid w-full max-w-xs gap-1.5 text-sm">
        <Row label="Subtotal" value={money(quote.subtotal)} />
        {Number(quote.discount_total) ? <Row label="Discount" value={`− ${money(quote.discount_total)}`} /> : null}
        {Number(quote.tax_amount) ? <Row label={`Tax (${Number(quote.tax_percent)}%)`} value={money(quote.tax_amount)} /> : null}
        <div className="mt-1 flex justify-between border-t pt-2 text-base font-semibold print:border-black/30">
          <dt>Total</dt>
          <dd className="tabular-nums">{money(quote.total)}</dd>
        </div>
      </dl>

      {quote.notes ? (
        <section>
          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase print:text-black/70">Notes</h2>
          <p className="mt-1 text-sm whitespace-pre-line">{quote.notes}</p>
        </section>
      ) : null}

      <footer className="border-t pt-4 text-center text-xs text-muted-foreground print:border-black/15 print:text-black/60">
        Thank you for your business. {orgName}
      </footer>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted-foreground print:text-black/80">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function PrintSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading quote">
      <div className="flex justify-between">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-10 w-48" />
      </div>
      <Skeleton className="h-[32rem] w-full rounded-xl" />
    </div>
  );
}
