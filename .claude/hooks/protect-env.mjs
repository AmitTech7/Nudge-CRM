// PreToolUse (Read, Edit, Write, MultiEdit, NotebookEdit, Grep, Glob):
// deny any file tool that targets a real env file (.env, .env.local, …). .env.example is allowed.
import { decide, isSecretEnvFile, readInput, toPosix } from "./lib.mjs";

const input = await readInput();
const t = input.tool_input ?? {};

const candidates = [t.file_path, t.notebook_path, t.path, t.glob, t.pattern && input.tool_name === "Glob" ? t.pattern : null]
  .filter(Boolean)
  .map(toPosix);

const hit = candidates.find(
  (p) => isSecretEnvFile(p) || /(^|\/)\.env(\*|\.\*|\.local)/.test(p) // globs like .env* or .env.local
);

if (hit) {
  decide(
    "deny",
    `Blocked by project hook: "${hit}" is an environment file that may contain secrets. ` +
      "Use .env.example for variable names; ask the user if a value is needed."
  );
}
process.exit(0);
