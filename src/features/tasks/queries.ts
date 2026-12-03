import { createClient } from "@/lib/supabase/server";
import { pageRange, sanitizeSearch, toPageResult, type PageResult } from "@/lib/list-params";
import { toTaskPriority, toTaskType, toTaskView, type TaskView } from "./schemas";

const TASK_COLUMNS =
  "id, title, notes, type, priority, due_date, due_time, assignee_id, deal_id, contact_id, source, completed_at, created_at, deal:deals(id, title), contact:contacts(id, full_name)";

type Raw = { type: string; priority: string };
const normalize = <T extends Raw>(t: T) => ({ ...t, type: toTaskType(t.type), priority: toTaskPriority(t.priority) });

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * /tasks filters. `assignee`: "" = me (default), "all" = everyone, or a member's user id.
 */
export type TaskFilters = { view: TaskView; assignee: string; q: string };

export function parseTaskFilters(sp: SearchParams): TaskFilters {
  const assignee = first(sp.assignee).trim();
  return {
    view: toTaskView(first(sp.view)),
    assignee: assignee === "all" || /^[0-9a-f-]{36}$/i.test(assignee) ? assignee : "",
    q: first(sp.q).trim().slice(0, 80),
  };
}

/** The user id to filter on, or null for everyone. */
const assigneeFor = (assignee: string, userId: string) => (assignee === "all" ? null : assignee || userId);

type Scope = { organizationId: string; userId: string; today: string };

type Client = Awaited<ReturnType<typeof createClient>>;

/** Not async on purpose: Supabase builders are thenables, so awaiting would run the query early. */
function baseList(supabase: Client, scope: Scope, filters: Omit<TaskFilters, "view">) {
  let query = supabase.from("tasks").select(TASK_COLUMNS, { count: "exact" }).eq("organization_id", scope.organizationId);
  const who = assigneeFor(filters.assignee, scope.userId);
  if (who) query = query.eq("assignee_id", who);
  const s = sanitizeSearch(filters.q);
  if (s) query = query.ilike("title", `%${s}%`);
  return query;
}

/** One page of tasks for a /tasks tab. */
export async function listTasks(scope: Scope, filters: TaskFilters, page: number) {
  const { from, to } = pageRange(page);
  let query = baseList(await createClient(), scope, filters);

  switch (filters.view) {
    case "overdue":
      query = query.is("completed_at", null).lt("due_date", scope.today).order("due_date").order("due_time", { nullsFirst: true });
      break;
    case "today":
      query = query.is("completed_at", null).eq("due_date", scope.today).order("due_time", { nullsFirst: false });
      break;
    case "upcoming":
      query = query.is("completed_at", null).gt("due_date", scope.today).order("due_date").order("due_time", { nullsFirst: true });
      break;
    case "done":
      query = query.not("completed_at", "is", null).order("completed_at", { ascending: false });
      break;
  }

  const { data, error, count } = await query.order("created_at").range(from, to);
  if (error) throw new Error(`Could not load tasks: ${error.message}`);
  return toPageResult((data ?? []).map(normalize), count, page);
}

export type Task = Awaited<ReturnType<typeof listTasks>>["rows"][number];

/** Open-task counts per tab (for the tab labels). */
export async function countTasks(scope: Scope, filters: Omit<TaskFilters, "view">) {
  const supabase = await createClient();
  const who = assigneeFor(filters.assignee, scope.userId);
  const s = sanitizeSearch(filters.q);
  const count = async (apply: (q: ReturnType<typeof open>) => ReturnType<typeof open>) => {
    const { count: n, error } = await apply(open());
    if (error) throw new Error(`Could not count tasks: ${error.message}`);
    return n ?? 0;
  };
  function open() {
    let q = supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", scope.organizationId)
      .is("completed_at", null);
    if (who) q = q.eq("assignee_id", who);
    if (s) q = q.ilike("title", `%${s}%`);
    return q;
  }
  const [overdue, today, upcoming] = await Promise.all([
    count((q) => q.lt("due_date", scope.today)),
    count((q) => q.eq("due_date", scope.today)),
    count((q) => q.gt("due_date", scope.today)),
  ]);
  return { overdue, today, upcoming };
}

/** The signed-in user's overdue + due-today tasks (dashboard card), most urgent first. */
export async function listMyDueTasks(scope: Scope, limit = 5) {
  const supabase = await createClient();
  const { data, error, count } = await supabase
    .from("tasks")
    .select(TASK_COLUMNS, { count: "exact" })
    .eq("organization_id", scope.organizationId)
    .eq("assignee_id", scope.userId)
    .is("completed_at", null)
    .lte("due_date", scope.today)
    .order("due_date")
    .order("due_time", { nullsFirst: true })
    .limit(limit);
  if (error) throw new Error(`Could not load tasks: ${error.message}`);
  return { rows: (data ?? []).map(normalize), total: count ?? 0 };
}

/** One page of tasks for a deal or a contact (open first, then done). */
export async function listTasksFor(link: { dealId: string } | { contactId: string }, page: number): Promise<PageResult<Task>> {
  const supabase = await createClient();
  const [column, value] = "dealId" in link ? (["deal_id", link.dealId] as const) : (["contact_id", link.contactId] as const);
  const { from, to } = pageRange(page);
  const { data, error, count } = await supabase
    .from("tasks")
    .select(TASK_COLUMNS, { count: "exact" })
    .eq(column, value)
    .order("completed_at", { ascending: false, nullsFirst: true })
    .order("due_date")
    .range(from, to);
  if (error) throw new Error(`Could not load tasks: ${error.message}`);
  return toPageResult((data ?? []).map(normalize), count, page);
}

/** deal id → earliest open task due date, for the cards on the deals board. */
export async function nextFollowUps(organizationId: string): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("deal_id, due_date")
    .eq("organization_id", organizationId)
    .is("completed_at", null)
    .not("deal_id", "is", null)
    .order("due_date")
    .limit(2000);
  if (error) throw new Error(`Could not load follow-ups: ${error.message}`);
  const next: Record<string, string> = {};
  for (const t of data ?? []) if (t.deal_id && !next[t.deal_id]) next[t.deal_id] = t.due_date;
  return next;
}
