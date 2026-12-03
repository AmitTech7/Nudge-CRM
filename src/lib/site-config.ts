import {
  Building2,
  Plane,
  ShoppingBag,
  Wrench,
  Truck,
  type LucideIcon,
} from "lucide-react";

export const siteConfig = {
  name: "Nudge",
  tagline: "The CRM that keeps your clients coming back",
  description:
    "Nudge is the all-in-one CRM for service businesses — real estate, travel, retail, service providers and logistics. Manage clients, bookings, follow-ups and invoices in one place.",
  nav: [
    { label: "Features", href: "/#features" },
    { label: "Industries", href: "/#industries" },
    { label: "Pricing", href: "/#pricing" },
    { label: "FAQ", href: "/#faq" },
  ],
};

export const industryIds = [
  "real_estate",
  "travel",
  "retail",
  "services",
  "logistics",
  "other",
] as const;

export type IndustryId = (typeof industryIds)[number];

export type Industry = {
  id: Exclude<IndustryId, "other">;
  name: string;
  icon: LucideIcon;
  blurb: string;
  benefits: string[];
};

export const industries: Industry[] = [
  {
    id: "real_estate",
    name: "Real Estate Agencies",
    icon: Building2,
    blurb: "Turn enquiries into closed deals without losing a lead.",
    benefits: [
      "Property listings linked to buyer & tenant leads",
      "Site-visit scheduling with automatic reminders",
      "Deal stages from enquiry to closing, plus agent commissions",
    ],
  },
  {
    id: "travel",
    name: "Travel Agencies",
    icon: Plane,
    blurb: "Every traveler, trip and document in one timeline.",
    benefits: [
      "Itineraries and quotes that convert to bookings",
      "Passport & visa expiry alerts",
      "Pre-trip and post-trip follow-ups on autopilot",
    ],
  },
  {
    id: "retail",
    name: "Retail & E-commerce",
    icon: ShoppingBag,
    blurb: "Know your customers and bring them back to buy again.",
    benefits: [
      "Purchase history and smart customer segments",
      "Loyalty tracking and win-back campaigns",
      "Abandoned-cart and re-order reminders",
    ],
  },
  {
    id: "services",
    name: "Service Providers",
    icon: Wrench,
    blurb: "Salons, consultants, repair, cleaning — book, deliver, get paid.",
    benefits: [
      "Service catalog with online booking",
      "Assign jobs to staff and technicians",
      "Quotes → invoices, plus repeat-service reminders",
    ],
  },
  {
    id: "logistics",
    name: "Logistics & Expeditors",
    icon: Truck,
    blurb: "Keep shippers and consignees informed at every milestone.",
    benefits: [
      "Shipment and consignment tracking per client",
      "Rate quotes and document checklists (BL/AWB, customs)",
      "Automatic status updates to your customers",
    ],
  },
];

export const industryOptions: { value: IndustryId; label: string }[] = [
  ...industries.map((i) => ({ value: i.id, label: i.name })),
  { value: "other", label: "Other" },
];

export const getIndustryLabel = (id: string) =>
  industryOptions.find((o) => o.value === id)?.label ?? "Other";

export const pricingPlans = [
  {
    name: "Starter",
    price: "$19",
    period: "/user/month",
    description: "For solo operators and small teams getting organised.",
    features: [
      "Up to 1,000 contacts",
      "Appointments & bookings calendar",
      "Email reminders",
      "Basic reports",
    ],
    cta: "Start free trial",
    highlighted: false,
  },
  {
    name: "Growth",
    price: "$39",
    period: "/user/month",
    description: "For growing businesses that want to automate follow-ups.",
    features: [
      "Unlimited contacts",
      "Industry pack for your vertical",
      "SMS & WhatsApp reminders",
      "Pipelines, quotes & invoices",
      "Team roles & permissions",
    ],
    cta: "Start free trial",
    highlighted: true,
  },
  {
    name: "Pro",
    price: "$79",
    period: "/user/month",
    description: "For multi-branch teams that need control and insight.",
    features: [
      "Everything in Growth",
      "Multiple branches / locations",
      "Advanced analytics",
      "API access & integrations",
      "Priority support",
    ],
    cta: "Talk to sales",
    highlighted: false,
  },
];
