import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

const PROTECTED_PREFIXES = ["/dashboard", "/onboarding", "/contacts", "/companies", "/deals", "/tasks", "/calendar", "/quotes", "/documents", "/settings"];
// Signed-in users are sent to the dashboard from these. (/reset-password is NOT here:
// the user is signed in with a recovery session while setting a new password.)
const AUTH_PAGES = ["/login", "/register", "/forgot-password"];

/**
 * Refreshes the Supabase session cookie on every request and applies
 * optimistic auth redirects. Pages still verify the user themselves.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Do not run code between createServerClient and getClaims():
  // this call refreshes an expired session.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = !!data?.claims;

  const { pathname, search } = request.nextUrl;

  // Supabase sends an email link to the Site URL's home page when the requested return address isn't on
  // its Redirect URLs list. Finish it on /auth/callback instead of showing the landing page.
  if (pathname === "/" && (request.nextUrl.searchParams.has("code") || request.nextUrl.searchParams.has("token_hash"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  const redirectTo = (path: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
    const response = NextResponse.redirect(url);
    // Keep any refreshed auth cookies on the redirect response.
    supabaseResponse.cookies.getAll().forEach((c) => response.cookies.set(c));
    return response;
  };

  if (!isSignedIn && PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))) {
    return redirectTo("/login", { next: pathname + search });
  }

  // Signed-in users live in the app: the landing page and auth pages send them to the dashboard.
  if (isSignedIn && (pathname === "/" || AUTH_PAGES.includes(pathname))) {
    return redirectTo("/dashboard");
  }

  return supabaseResponse;
}
