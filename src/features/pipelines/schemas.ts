import { z } from "zod";
import type { Term } from "@/lib/labels";

/** Must match the `stages.color` check constraint. */
export const stageColors = ["slate", "blue", "violet", "pink", "orange", "amber", "green", "teal", "red"] as const;
export type StageColor = (typeof stageColors)[number];

/** Must match the `stages.kind` check constraint. `hint` takes the workspace's word for deals. */
export const stageKinds = [
  { value: "open", label: "In progress", hint: (deal: Term) => `${deal.many} here are still being worked on.` },
  { value: "won", label: "Won", hint: (deal: Term) => `${deal.many} here count as won and get a close date.` },
  { value: "lost", label: "Lost", hint: (deal: Term) => `${deal.many} here count as lost and get a close date.` },
] as const;
export type StageKind = (typeof stageKinds)[number]["value"];

const kindIds = stageKinds.map((k) => k.value) as [StageKind, ...StageKind[]];

export const stageSchema = z.object({
  name: z.string().trim().min(1, { error: "Enter a stage name" }).max(40, { error: "Keep it under 40 characters" }),
  color: z.enum(stageColors, { error: "Pick a colour" }),
  kind: z.enum(kindIds, { error: "Choose what this stage means" }),
  /** Days until the automatic follow-up task; "" = off. Kept as text so the input can be empty. */
  followUpDays: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,2}$/.test(v) && Number(v) <= 90), { error: "Enter 0 to 90 days, or leave it empty" }),
});

export type StageInput = z.infer<typeof stageSchema>;

export const emptyStage: StageInput = { name: "", color: "blue", kind: "open", followUpDays: "" };

export type Stage = {
  id: string;
  name: string;
  color: StageColor;
  position: number;
  kind: StageKind;
  /** Auto follow-up after N days in this stage; null = off. */
  followUpDays: number | null;
};

/** Form value → DB column. Only "in progress" stages create follow-ups. */
export const toFollowUpDays = (input: StageInput): number | null =>
  input.kind === "open" && input.followUpDays !== "" ? Number(input.followUpDays) : null;

export const followUpLabel = (days: number | null) =>
  days === null ? null : days === 0 ? "Follow up same day" : `Follow up in ${days} ${days === 1 ? "day" : "days"}`;

export const toStageColor = (v: string): StageColor =>
  (stageColors as readonly string[]).includes(v) ? (v as StageColor) : "slate";

export const toStageKind = (v: string): StageKind => (v === "won" || v === "lost" ? v : "open");

export const stageKindLabel = (k: StageKind) => stageKinds.find((s) => s.value === k)?.label ?? "In progress";
