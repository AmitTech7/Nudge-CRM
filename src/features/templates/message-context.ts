import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/currencies";
import { formatDay, formatTime, weekdayShort, zonedParts } from "@/lib/dates";
import type { PlaceholderValues } from "@/lib/messages";
import { whatsappNumber } from "@/lib/messages";
import { sumPaidByDeal } from "@/features/quotes/queries";

export type MessageContext = {
  contactName: string;
  /** Digits for wa.me, or null (no phone, or no country code to add). */
  whatsapp: string | null;
  /** Why WhatsApp can't be used, when `whatsapp` is null. */
  whatsappProblem: string | null;
  email: string | null;
  /** Contact + sender details. */
  base: PlaceholderValues;
  /** Deal details per deal id (merged over `base` when a deal is chosen). */
  deals: Record<string, PlaceholderValues>;
  /** The contact's deals, open ones first (for the deal picker on a contact page). */
  dealOptions: { value: string; label: string }[];
};

/** "Tue, 9 Dec at 3:00 PM" in the sender's time zone. */
function visitText(iso: string, timeZone: string | undefined) {
  const { date, time } = zonedParts(iso, timeZone);
  return `${weekdayShort(date)}, ${formatDay(date, { short: true })} at ${formatTime(time)}`;
}

/**
 * Everything the Message panel needs for one contact (and their deals), loaded once per page:
 * placeholder values, the WhatsApp number and the email address.
 */
export async function loadMessageContext({
  contactId,
  senderName,
  businessName,
  currency,
  countryCode,
  timeZone,
}: {
  contactId: string;
  senderName: string;
  businessName: string;
  currency: string;
  countryCode: string | null;
  timeZone: string | undefined;
}): Promise<MessageContext | null> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const [contactRes, dealsRes, bookingsRes] = await Promise.all([
    supabase.from("contacts").select("first_name, full_name, phone, email, company:companies(name)").eq("id", contactId).maybeSingle(),
    supabase
      .from("deals")
      .select("id, title, value, stage:stages(kind)")
      .eq("contact_id", contactId)
      .order("updated_at", { ascending: false })
      .limit(50),
    supabase
      .from("bookings")
      .select("deal_id, starts_at")
      .eq("contact_id", contactId)
      .eq("status", "scheduled")
      .gte("starts_at", now)
      .order("starts_at")
      .limit(50),
  ]);
  if (contactRes.error || dealsRes.error || bookingsRes.error) {
    throw new Error(`Could not load message details: ${(contactRes.error ?? dealsRes.error ?? bookingsRes.error)?.message}`);
  }
  const contact = contactRes.data;
  if (!contact) return null;

  const deals = dealsRes.data ?? [];
  const dealIds = deals.map((d) => d.id);
  const [accepted, paid] = await Promise.all([
    dealIds.length
      ? supabase.from("quotes").select("deal_id, total").in("deal_id", dealIds).eq("status", "accepted")
      : Promise.resolve({ data: [] as { deal_id: string; total: number }[], error: null }),
    sumPaidByDeal(dealIds),
  ]);
  if (accepted.error) throw new Error(`Could not load message details: ${accepted.error.message}`);
  const acceptedTotal = new Map((accepted.data ?? []).map((q) => [q.deal_id, Number(q.total)]));

  const bookings = bookingsRes.data ?? [];
  const nextVisitFor = (dealId: string) => bookings.find((b) => b.deal_id === dealId)?.starts_at;
  const money = (n: number) => formatMoney(n, currency);

  const dealValues: Record<string, PlaceholderValues> = {};
  for (const d of deals) {
    const owed = acceptedTotal.get(d.id) ?? (d.value == null ? null : Number(d.value));
    const balance = owed == null ? null : Math.round((owed - (paid.get(d.id) ?? 0)) * 100) / 100;
    const visit = nextVisitFor(d.id);
    dealValues[d.id] = {
      deal: d.title,
      deal_value: owed == null ? undefined : money(owed),
      balance_due: balance != null && balance > 0 ? money(balance) : undefined,
      ...(visit ? { next_visit: visitText(visit, timeZone) } : {}),
    };
  }

  const isOpen = (d: (typeof deals)[number]) => (d.stage?.kind ?? "open") === "open";
  const sorted = [...deals.filter(isOpen), ...deals.filter((d) => !isOpen(d))];
  const number = whatsappNumber(contact.phone, countryCode);

  return {
    contactName: contact.full_name,
    whatsapp: number,
    whatsappProblem: number
      ? null
      : contact.phone
        ? "This number has no country code. Save it with + (e.g. +91…), or ask an admin to set the default in Settings → WhatsApp."
        : "Add a phone number first to use WhatsApp.",
    email: contact.email,
    base: {
      first_name: contact.first_name,
      full_name: contact.full_name,
      company: contact.company?.name ?? undefined,
      next_visit: bookings[0] ? visitText(bookings[0].starts_at, timeZone) : undefined,
      my_name: senderName,
      business_name: businessName,
    },
    deals: dealValues,
    dealOptions: sorted.map((d) => ({ value: d.id, label: d.title })),
  };
}
