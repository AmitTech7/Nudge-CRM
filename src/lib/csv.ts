/**
 * Small CSV reader / writer (RFC 4180): quoted cells, commas and line breaks inside quotes,
 * "" for a quote. Reads files saved with , ; or tab. Pure functions, used in the browser and on the server.
 */

/** Which separator the file uses: the one found most often in the first line (outside quotes). */
function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  let inQuotes = false;
  for (const ch of text) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === "\n" || ch === "\r")) break;
    else if (!inQuotes && ch in counts) counts[ch] += 1;
  }
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return n > 0 ? best : ",";
}

/** Text → rows of cells. Skips empty lines; strips a UTF-8 BOM. */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim() !== "")) rows.push(row);
    row = [];
    cell = "";
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") inQuotes = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else cell += ch;
  }
  if (cell !== "" || row.length) endRow();
  return rows;
}

type Cell = string | number | boolean | null | undefined;

/**
 * One cell, quoted when needed. Text starting with = + - @ (or tab / CR) is prefixed with '
 * so spreadsheet apps don't run it as a formula (CSV injection). Numbers are left as they are.
 */
function csvCell(value: Cell): string {
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  let v = value;
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Rows → CSV text (comma separated, CRLF line ends, as Excel expects). */
export function toCsv(rows: Cell[][]): string {
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** A download response for a route handler. The BOM makes Excel read UTF-8 (₹, é…) correctly. */
export function csvDownload(rows: Cell[][], filename: string): Response {
  return new Response(`﻿${toCsv(rows)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * A safe file-name part from any words: "Travel bookings" → "travel-bookings", "Sociétés" → "societes".
 * Falls back to "export" when nothing is left (e.g. words in a non-Latin script).
 */
export const fileSlug = (name: string, fallback = "export") =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || fallback;

/** "Clients" → "clients-2026-12-07.csv" (server date). */
export const csvFilename = (name: string) => `${fileSlug(name)}-${new Date().toISOString().slice(0, 10)}.csv`;
