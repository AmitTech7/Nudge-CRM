// PostToolUse (Edit, Write, MultiEdit): lint + type-check the file Claude just changed.
// Silent when clean. On problems, exits 2 so the errors are fed back to Claude to fix.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { readInput, toPosix } from "./lib.mjs";

const run = promisify(execFile);
const input = await readInput();
const projectDir = toPosix(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());
const file = toPosix(input.tool_input?.file_path);

const rel = path.posix.relative(projectDir, file);
const inSrc = rel.startsWith("src/") && !rel.startsWith("..");
if (!inSrc || !/\.(ts|tsx|js|jsx|mjs)$/.test(rel) || !existsSync(file)) process.exit(0);

const bin = (p) => path.join(projectDir, "node_modules", p);
const opts = { cwd: projectDir, maxBuffer: 20 * 1024 * 1024, timeout: 80_000 };

const lint = run(process.execPath, [bin("eslint/bin/eslint.js"), "--no-warn-ignored", rel], opts)
  .then(() => "")
  .catch((e) => (e.stdout || e.stderr || String(e)).trim());

const types = /\.(ts|tsx)$/.test(rel)
  ? run(process.execPath, [bin("typescript/bin/tsc"), "--noEmit", "--pretty", "false", "-p", "tsconfig.json"], opts)
      .then(() => "")
      .catch((e) =>
        String(e.stdout || "")
          .split("\n")
          .filter((l) => toPosix(l).startsWith(rel + "("))
          .join("\n")
          .trim()
      )
  : Promise.resolve("");

const [lintOut, typeOut] = await Promise.all([lint, types]);

if (lintOut || typeOut) {
  const parts = [`Checks failed for ${rel}:`];
  if (lintOut) parts.push(`\n[eslint]\n${lintOut}`);
  if (typeOut) parts.push(`\n[tsc]\n${typeOut}`);
  process.stderr.write(parts.join("\n") + "\n");
  process.exit(2);
}
process.exit(0);
