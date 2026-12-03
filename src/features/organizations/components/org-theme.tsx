import { requireOrganization } from "@/features/organizations/queries";
import { resolveTheme, themeCss } from "@/lib/themes";

/**
 * Applies the workspace's theme colours to every app page.
 * Render inside <Suspense> (reads the session). requireOrganization() is cached
 * per request, so this adds no extra query.
 */
export async function OrgTheme() {
  const { organization } = await requireOrganization();
  const css = themeCss(resolveTheme(organization.themePreset, organization.themeColor));
  return <style>{css}</style>;
}
