/** Rows per page for every paginated list. */
export const PAGE_SIZE = 10;

export type ListParams = { q: string; tag: string; page: number };

/** One page of a server-side list. */
export type PageResult<T> = { rows: T[]; total: number; page: number; pageCount: number };

type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Page number from the URL (`?page=` by default; use another name for a second list on the same page). */
export function parsePage(sp: SearchParams, param = "page"): number {
  const page = Number.parseInt(first(sp[param]), 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

/** Parse list URL params (?q=&tag=&page=) safely. */
export function parseListParams(sp: SearchParams): ListParams {
  return {
    q: first(sp.q).trim().slice(0, 80),
    tag: first(sp.tag).trim().toLowerCase().slice(0, 30),
    page: parsePage(sp),
  };
}

/** Strip characters that have meaning in PostgREST filter syntax before using user text in `.or()`. */
export function sanitizeSearch(q: string): string {
  return q.replace(/[,()"\%*:]/g, " ").replace(/\s+/g, " ").trim();
}

/** Inclusive row range for Supabase `.range(from, to)`. */
export function pageRange(page: number) {
  const from = (page - 1) * PAGE_SIZE;
  return { from, to: from + PAGE_SIZE - 1 };
}

export function toPageResult<T>(rows: T[] | null, total: number | null, page: number): PageResult<T> {
  const count = total ?? 0;
  return { rows: rows ?? [], total: count, page, pageCount: Math.max(1, Math.ceil(count / PAGE_SIZE)) };
}
