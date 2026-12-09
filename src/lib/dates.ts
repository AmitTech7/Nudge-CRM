/** Date-only helpers for `date` columns (YYYY-MM-DD) — no time zone shifts, same output on server and client. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-03" → "3 Dec 2026" (or "3 Dec" when `short`). */
export function formatDay(isoDate: string, { short = false }: { short?: boolean } = {}) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return short ? `${d} ${MONTHS[m - 1]}` : `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Today's date as YYYY-MM-DD (server clock). Pass it down to client components so both render the same. */
export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/** "2026-12-03" + 3 → "2026-12-06" (calendar arithmetic, no time zones). */
export function addDays(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Cookie holding the browser's IANA time zone (set by <TimezoneCookie />). */
export const TZ_COOKIE = "nudge-tz";

/** Today's date (YYYY-MM-DD) in a given IANA time zone; falls back to UTC for unknown zones. */
export function todayIn(timeZone: string | undefined) {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return todayIso();
  }
}

/** "14:30" / "14:30:00" → "2:30 PM" (fixed format, same on server and client). */
export function formatTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** A timestamp's local date (YYYY-MM-DD) and time (HH:MM) in an IANA time zone (UTC if unknown). */
export function zonedParts(iso: string, timeZone: string | undefined) {
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(iso));
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = format(timeZone || "UTC");
  } catch {
    parts = format("UTC");
  }
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

/** "Today, 4:30 PM" / "3 Dec, 4:30 PM" for a timestamp, in the user's time zone. */
export function formatMoment(iso: string, timeZone: string | undefined, today: string) {
  const { date, time } = zonedParts(iso, timeZone);
  return `${relativeDay(date, today)}, ${formatTime(time)}`;
}

/** Value for <input type="datetime-local"> ("2026-12-03T16:30") in the user's time zone. */
export function toDateTimeLocal(iso: string, timeZone: string | undefined) {
  const { date, time } = zonedParts(iso, timeZone);
  return `${date}T${time}`;
}

/** "Today", "Tomorrow", "Yesterday" or "3 Dec" relative to `today` (all YYYY-MM-DD). */
export function relativeDay(isoDate: string, today: string) {
  if (isoDate === today) return "Today";
  if (isoDate === addDays(today, 1)) return "Tomorrow";
  if (isoDate === addDays(today, -1)) return "Yesterday";
  return formatDay(isoDate, { short: isoDate.slice(0, 4) === today.slice(0, 4) });
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Is this a real YYYY-MM-DD date? */
export function isIsoDate(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** "Mon", "Tue" … */
export function weekdayShort(isoDate: string) {
  return WEEKDAYS[(weekdayIndex(isoDate) + 1) % 7];
}

/** The Monday of the week containing `isoDate`. */
export function startOfWeek(isoDate: string) {
  return addDays(isoDate, -weekdayIndex(isoDate));
}

/** "2026-12-17" → "2026-12-01". */
export function startOfMonth(isoDate: string) {
  return `${isoDate.slice(0, 7)}-01`;
}

/** First day of the month `n` months away. */
export function addMonths(isoDate: string, n: number) {
  const [y, m] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}

/** "December 2026". */
export function formatMonth(isoDate: string) {
  const [y, m] = isoDate.split("-").map(Number);
  return `${MONTHS_LONG[m - 1]} ${y}`;
}

/** "7 – 13 Dec 2026" (or across months: "28 Dec – 3 Jan 2027"). */
export function formatWeekRange(monday: string) {
  const sunday = addDays(monday, 6);
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  return sameMonth ? `${Number(monday.slice(8))} – ${formatDay(sunday)}` : `${formatDay(monday, { short: true })} – ${formatDay(sunday)}`;
}

/** "10:00 AM – 11:30 AM" for two timestamps in the user's time zone. */
export function formatTimeRange(startIso: string, endIso: string, timeZone: string | undefined) {
  return `${formatTime(zonedParts(startIso, timeZone).time)} – ${formatTime(zonedParts(endIso, timeZone).time)}`;
}
