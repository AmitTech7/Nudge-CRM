import type { User } from "@supabase/supabase-js";
import type { LoginInput, MemberRegisterInput, RegisterInput } from "@/features/auth/schemas";
import { siteOrigin } from "@/lib/site-origin";
import { createClient } from "@/lib/supabase/server";

export type AuthResult = {
  ok: boolean;
  message: string;
  /** Where to send the user after a successful auth call. */
  redirectTo?: string;
};

/**
 * Auth backend contract. Forms and Server Actions depend only on this,
 * so the provider can change without touching the UI.
 */
export interface AuthService {
  signIn(input: LoginInput): Promise<AuthResult>;
  signUp(input: RegisterInput): Promise<AuthResult>;
  /** Sign-up from a team invite. The confirmation link (or the instant session) leads to `next`. */
  signUpMember(input: MemberRegisterInput, next: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  getUser(): Promise<User | null>;
  /** Email a password-reset link. Never reveals whether the account exists. */
  sendPasswordReset(email: string): Promise<{ ok: boolean; rateLimited?: boolean }>;
  /** Set a new password for the signed-in (recovery) session. */
  updatePassword(password: string): Promise<AuthResult>;
}


export const authService: AuthService = {
  async signIn({ email, password }) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, message: error.message };
    return { ok: true, message: "Welcome back!", redirectTo: "/dashboard" };
  },

  async signUp({ email, password, fullName, businessName, industry }) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // Stored in auth.users.raw_user_meta_data until the organizations table exists.
        data: { full_name: fullName, business_name: businessName, industry },
        emailRedirectTo: `${await siteOrigin()}/auth/confirm?next=/dashboard`,
      },
    });
    if (error) return { ok: false, message: error.message };

    // Email confirmation disabled in Supabase → user is signed in immediately.
    if (data.session) {
      return { ok: true, message: "Account created!", redirectTo: "/dashboard" };
    }
    // Supabase returns a user with no identities when the email is already registered.
    if (data.user && data.user.identities?.length === 0) {
      return { ok: false, message: "An account with this email already exists. Try logging in." };
    }
    return { ok: true, message: "Check your email to confirm your account." };
  },

  async signUpMember({ email, password, fullName }, next) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${await siteOrigin()}/auth/confirm?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) return { ok: false, message: error.message };
    if (data.session) return { ok: true, message: "Account created!", redirectTo: next };
    if (data.user && data.user.identities?.length === 0) {
      return { ok: false, message: "An account with this email already exists. Log in instead." };
    }
    return { ok: true, message: "Check your email to confirm your account." };
  },

  async signOut() {
    const supabase = await createClient();
    await supabase.auth.signOut();
  },

  async getUser() {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;
  },

  // NOTE: emails are sent by Supabase's built-in sender — fine for testing only
  // (strict hourly rate limit, generic sender address). Before real customers sign up,
  // switch to custom SMTP (see "Deferred integrations" in docs/PRODUCT_PLAN.md).
  async sendPasswordReset(email) {
    const supabase = await createClient(); // server client → PKCE verifier stored as a cookie in this browser
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      // No query string: the Reset Password email template adds ?token_hash=…&type=recovery
      // (works in any browser); the default template adds ?code=… (same browser only). /auth/reset handles both.
      redirectTo: `${await siteOrigin()}/auth/reset`,
    });
    if (!error) return { ok: true };
    const rateLimited = error.status === 429 || error.code === "over_email_send_rate_limit";
    if (!rateLimited) console.error("resetPasswordForEmail failed:", error.message);
    return { ok: false, rateLimited };
  },

  async updatePassword(password) {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, message: error.message };
    return { ok: true, message: "Password updated" };
  },
};
