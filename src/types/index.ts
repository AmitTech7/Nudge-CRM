/** Shared app-level types. Feature-specific types live next to their feature in src/features/<name>. */

/** Standard return shape for Server Actions. */
export type ActionResult<T = undefined> = {
  ok: boolean;
  message: string;
  data?: T;
  redirectTo?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

export type MemberRole = "admin" | "staff";
