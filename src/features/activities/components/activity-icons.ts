import {
  ArrowRightLeft,
  CalendarClock,
  CircleCheck,
  Mail,
  MessageCircle,
  Phone,
  PlusCircle,
  StickyNote,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { ActivityType } from "../schemas";

/** One icon per timeline entry type (shared by the form chips and the timeline). */
export const activityIcon: Record<ActivityType, LucideIcon> = {
  note: StickyNote,
  call: Phone,
  email: Mail,
  whatsapp: MessageCircle,
  meeting: CalendarClock,
  deal_created: PlusCircle,
  stage_changed: ArrowRightLeft,
  task_completed: CircleCheck,
  deal_deleted: Trash2,
};
