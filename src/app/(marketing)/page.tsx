import { Hero } from "@/features/marketing/components/hero";
import { Industries } from "@/features/marketing/components/industries";
import { Features } from "@/features/marketing/components/features";
import { HowItWorks } from "@/features/marketing/components/how-it-works";
import { Pricing } from "@/features/marketing/components/pricing";
import { Testimonials } from "@/features/marketing/components/testimonials";
import { Faq } from "@/features/marketing/components/faq";
import { Cta } from "@/features/marketing/components/cta";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Industries />
      <Features />
      <HowItWorks />
      <Pricing />
      <Testimonials />
      <Faq />
      <Cta />
    </>
  );
}
