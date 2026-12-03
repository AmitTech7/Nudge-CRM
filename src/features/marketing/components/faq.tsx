import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SectionHeading } from "./section-heading";

const faqs = [
  {
    q: "Which businesses is Nudge built for?",
    a: "Service businesses — real estate agencies, travel agencies, retail and e-commerce stores, service providers (salons, consultants, repair, cleaning) and logistics & expeditors. Each gets an industry pack with the right fields and workflows.",
  },
  {
    q: "Is there a free trial?",
    a: "Yes. Every plan includes a 14-day free trial with no credit card required.",
  },
  {
    q: "Can I import my existing contacts?",
    a: "Yes. Import from CSV or Excel and map columns to Nudge fields in a few clicks.",
  },
  {
    q: "Is my data secure?",
    a: "Each workspace's data is isolated with row-level security, encrypted in transit and at rest, and only visible to members you invite.",
  },
  {
    q: "Can I switch plans later?",
    a: "Anytime. Upgrade or downgrade from your billing settings and we'll prorate the difference.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <SectionHeading eyebrow="FAQ" title="Frequently asked questions" />
        <Accordion>
          {faqs.map((f) => (
            <AccordionItem key={f.q} value={f.q}>
              <AccordionTrigger className="text-base">{f.q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
