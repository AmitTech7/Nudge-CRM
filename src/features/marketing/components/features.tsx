import {
  BarChart3,
  BellRing,
  CalendarDays,
  Contact,
  KanbanSquare,
  ReceiptText,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { SectionHeading } from "./section-heading";

const features = [
  { icon: Contact, title: "Client records", text: "Every contact, note, document and conversation in one timeline." },
  { icon: CalendarDays, title: "Bookings & scheduling", text: "Appointments, site visits and jobs on a shared team calendar." },
  { icon: BellRing, title: "Automated reminders", text: "Email, SMS and WhatsApp nudges so nobody falls through the cracks." },
  { icon: KanbanSquare, title: "Pipelines", text: "Drag-and-drop deal stages that match your sales process." },
  { icon: ReceiptText, title: "Quotes & invoices", text: "Send quotes, convert them to invoices and track payments." },
  { icon: BarChart3, title: "Reports", text: "Revenue, conversion and team performance at a glance." },
  { icon: UsersRound, title: "Team roles", text: "Owner, admin and staff permissions for every workspace." },
  { icon: ShieldCheck, title: "Secure by default", text: "Your data is isolated per workspace with row-level security." },
];

export function Features() {
  return (
    <section id="features" className="py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Features"
          title="Everything you need to win and keep clients"
          description="Replace spreadsheets, sticky notes and scattered chats with one place your whole team trusts."
        />
        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title}>
              <span className="mb-3 grid size-10 place-items-center rounded-lg border bg-card text-primary">
                <f.icon className="size-5" />
              </span>
              <h3 className="font-medium">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
