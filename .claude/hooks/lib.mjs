// Shared helpers for Nudge's Claude Code hooks. Node only, no dependencies.

/** Read the hook's JSON payload from stdin. */
export async function readInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

/** PreToolUse decision: "deny" blocks the call, "ask" makes the user confirm it. */
export function decide(permissionDecision, reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision,
        permissionDecisionReason: reason,
      },
    })
  );
  process.exit(0);
}

/** Normalise Windows paths so regexes only deal with forward slashes. */
export const toPosix = (p) => String(p ?? "").replaceAll("\\", "/");

/** True for .env, .env.local, .env.production … but not .env.example. */
export function isSecretEnvFile(path) {
  const base = toPosix(path).split("/").pop() ?? "";
  return /^\.env(\..+)?$/.test(base) && base !== ".env.example";
}
