import { cookies } from "next/headers";
import { AppSidebar } from "./app-sidebar";
import { SIDEBAR_COOKIE } from "./constants";

/** Reads the saved collapsed state (request data → render inside <Suspense>). */
export async function SidebarFromCookie(slots: { brand: React.ReactNode; nav: React.ReactNode; footer: React.ReactNode }) {
  const store = await cookies();
  return <AppSidebar defaultCollapsed={store.get(SIDEBAR_COOKIE)?.value === "collapsed"} {...slots} />;
}
