// PreToolUse (Bash, PowerShell):
//  1. deny shell access to real env files (.env, .env.local, …)
//  2. deny git commits that would include env files or secrets
//  3. ask the user before destructive commands
import { execFileSync } from "node:child_process";
import { decide, readInput } from "./lib.mjs";

const input = await readInput();
const cmd = String(input.tool_input?.command ?? "");
const cwd = input.cwd || process.cwd();

// 1. Env files referenced as a path/argument (not `process.env.X`).
const ENV_FILE = /(^|[\s"'`=/\\])\.env(?:\.(?!example\b)[\w.-]+)?(?=$|[\s"'`;|&)<>])/;
if (ENV_FILE.test(cmd)) {
  decide(
    "deny",
    "Blocked by project hook: this command touches an env file that may contain secrets. " +
      "Only .env.example may be read or changed by Claude."
  );
}

// 2. Secret scan on commit.
if (/\bgit\b[^;&|]*\bcommit\b/.test(cmd)) {
  const git = (...args) => {
    try {
      return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
    } catch {
      return "";
    }
  };
  const includesWorktree = /\s(-a\b|-[a-zA-Z]*a[a-zA-Z]*\b|--all\b)/.test(cmd);
  const names = git("diff", "--cached", "--name-only") + (includesWorktree ? git("diff", "--name-only") : "");
  const envFiles = names
    .split("\n")
    .filter((f) => /(^|\/)\.env(\..+)?$/.test(f.trim()) && !f.trim().endsWith(".env.example"));
  if (envFiles.length) {
    decide("deny", `Blocked by project hook: commit includes env file(s): ${envFiles.join(", ")}. Unstage them first.`);
  }

  const diff = git("diff", "--cached", "-U0") + (includesWorktree ? git("diff", "-U0") : "");
  const added = diff.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");

  const findings = [];
  if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(added)) findings.push("Supabase secret key (sb_secret_…)");
  if (/SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["']?[A-Za-z0-9._-]{20,}/.test(added)) findings.push("SUPABASE_SERVICE_ROLE_KEY value");
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(added)) findings.push("private key");
  for (const jwt of added.match(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g) ?? []) {
    try {
      const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
      if (payload.role === "service_role") findings.push("Supabase service_role JWT");
    } catch {
      /* not a JWT */
    }
  }
  if (findings.length) {
    decide("deny", `Blocked by project hook: staged changes appear to contain secrets (${[...new Set(findings)].join(", ")}). Remove them before committing.`);
  }
}

// 3. Destructive commands → user must confirm.
const DESTRUCTIVE = [
  [/\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|(-r|-R|--recursive)\s+(-f|--force)|(-f|--force)\s+(-r|-R|--recursive))\b/, "recursive force delete (rm -rf)"],
  [/\bRemove-Item\b[^;|]*-Recurse/i, "recursive delete (Remove-Item -Recurse)"],
  [/\bdrop\s+(database|schema|table)\b/i, "SQL DROP"],
  [/\btruncate\s+(table\s+)?[\w."]+/i, "SQL TRUNCATE"],
  [/\bsupabase\s+db\s+reset\b/, "supabase db reset (wipes the database)"],
  [/\bgit\s+push\b[^;&|]*(--force\b|--force-with-lease\b|\s-f\b|\s\+\S)/, "git force push"],
  [/\bgit\s+reset\s+[^;&|]*--hard\b/, "git reset --hard"],
  [/\bgit\s+clean\s+-[a-zA-Z]*f/, "git clean -f"],
];
for (const [re, label] of DESTRUCTIVE) {
  if (re.test(cmd)) decide("ask", `Project hook: destructive command detected — ${label}. Confirm to run it.`);
}

process.exit(0);
