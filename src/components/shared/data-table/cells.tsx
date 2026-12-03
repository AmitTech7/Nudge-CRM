import Link from "next/link";
import { formatMoney } from "@/lib/currencies";
import { formatDay } from "@/lib/dates";

/** Muted dash for empty values. */
export function Muted({ children = "—" }: { children?: React.ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

/** Main link of a row, with an optional muted line underneath. */
export function LinkCell({ href, label, sub }: { href: string; label: string; sub?: string | null }) {
  return (
    <div className="min-w-0">
      <Link href={href} className="font-medium hover:text-primary hover:underline">
        {label}
      </Link>
      {sub ? <div className="truncate text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

/** Optional link (e.g. a contact's company); dash when missing. */
export function OptionalLinkCell({ href, label }: { href: string | null; label: string | null | undefined }) {
  if (!href || !label) return <Muted />;
  return (
    <Link href={href} className="text-sm hover:text-primary hover:underline">
      {label}
    </Link>
  );
}

export function ContactInfoCell({ email, phone }: { email: string | null; phone: string | null }) {
  if (!email && !phone) return <Muted />;
  return (
    <div className="text-sm">
      {email ? <div>{email}</div> : null}
      {phone ? <div className="text-muted-foreground">{phone}</div> : null}
    </div>
  );
}

/** Owner name from an id → name map, or "Unassigned". */
export function OwnerCell({ ownerId, owners }: { ownerId: string | null; owners: Map<string, string> }) {
  if (!ownerId) return <Muted>Unassigned</Muted>;
  return <span className="text-sm">{owners.get(ownerId) ?? "—"}</span>;
}

export function MoneyCell({ value, currency }: { value: number | null; currency: string }) {
  if (value == null) return <Muted />;
  return <span className="font-medium tabular-nums">{formatMoney(value, currency)}</span>;
}

/** Date-only (YYYY-MM-DD) or timestamp; shows "3 Dec 2026". */
export function DateCell({ value, prefix }: { value: string | null; prefix?: string }) {
  if (!value) return <Muted />;
  return (
    <span className="text-sm text-muted-foreground">
      {prefix ? `${prefix} ` : ""}
      {formatDay(value.slice(0, 10))}
    </span>
  );
}

/** id → name map for OwnerCell from picker options. */
export const ownerMap = (owners: { value: string; label: string }[]) => new Map(owners.map((o) => [o.value, o.label]));
