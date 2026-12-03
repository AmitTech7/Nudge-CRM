import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { industries, siteConfig } from "@/lib/site-config";

export function Footer() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="space-y-3 md:col-span-2">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">{siteConfig.description}</p>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-medium">Product</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {siteConfig.nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="hover:text-foreground">{n.label}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-medium">Industries</h3>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {industries.map((i) => (
              <li key={i.id}>
                <Link href="/#industries" className="hover:text-foreground">{i.name}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t py-6 text-center text-xs text-muted-foreground">
        © {siteConfig.name}. All rights reserved.
      </div>
    </footer>
  );
}
