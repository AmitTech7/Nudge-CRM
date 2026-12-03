import { z } from "zod";
import { idSchema, optionalText } from "@/lib/validation";

/** Must match the `tasks.type` check constraint. */
export const taskTypes = [
  { value: "follow_up", label: "Follow-up" },
  { value: "call", label: "Call" },
  { value: "email", label: "Email" },
  { value: "meeting", label: "Meeting" },
  { value: "visit", label: "Visit" },
  { value: "other", label: "Other" },
] as const;
export type TaskType = (typeof taskTypes)[number]["value"];

/** Must match the `tasks.priority` check constraint. */
export const taskPriorities = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
] as const;
export type TaskPriority = (typeof taskPriorities)[number]["value"];

/** Tabs on /tasks. */
export const taskViews = [
  { value: "overdue", label: "Overdue" },
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "done", label: "Done" },
] as const;
export type TaskView = (typeof taskViews)[number]["value"];

export const snoozeOptions = [
  { days: 1, label: "Tomorrow" },
  { days: 3, label: "In 3 days" },
  { days: 7, label: "Next week" },
] as const;

const typeIds = taskTypes.map((t) => t.value) as [TaskType, ...TaskType[]];
const priorityIds = taskPriorities.map((p) => p.value) as [TaskPriority, ...TaskPriority[]];

export const taskSchema = z.object({
  title: z.string().trim().min(1, { error: "What needs doing?" }).max(160, { error: "Keep it under 160 characters" }),
  type: z.enum(typeIds, { error: "Choose a type" }),
  priority: z.enum(priorityIds, { error: "Choose a priority" }),
  /** YYYY-MM-DD from <input type="date">. */
  dueDate: z
    .string()
    .min(1, { error: "Pick a due date" })
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)), { error: "Enter a valid date" }),
  /** "" = any time that day, else HH:MM. */
  dueTime: z.string().refine((v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v), { error: "Enter a valid time" }),
  assigneeId: idSchema.nullable(),
  dealId: idSchema.nullable(),
  contactId: idSchema.nullable(),
  notes: optionalText(2000),
});

export type TaskInput = z.infer<typeof taskSchema>;

export const emptyTask = (today: string, assigneeId: string | null): TaskInput => ({
  title: "",
  type: "follow_up",
  priority: "normal",
  dueDate: today,
  dueTime: "",
  assigneeId,
  dealId: null,
  contactId: null,
  notes: "",
});

export const toTaskType = (v: string): TaskType =>
  (taskTypes.some((t) => t.value === v) ? v : "other") as TaskType;
export const toTaskPriority = (v: string): TaskPriority =>
  (v === "low" || v === "high" ? v : "normal");
export const taskTypeLabel = (v: TaskType) => taskTypes.find((t) => t.value === v)?.label ?? "Task";
export const toTaskView = (v: string): TaskView =>
  (taskViews.some((t) => t.value === v) ? v : "today") as TaskView;
