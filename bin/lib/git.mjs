// Thin git helpers (spawn the git binary; no dependencies).
import { execFileSync } from "node:child_process";

function git(args, cwd) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

export const isRepo = (cwd) => git(["rev-parse", "--is-inside-work-tree"], cwd) === "true";

export const stagedDiff = (cwd) => git(["diff", "--cached", "--unified=3"], cwd);

export const stagedFiles = (cwd) =>
  git(["diff", "--cached", "--name-only"], cwd).split("\n").filter(Boolean);

// Short hash of the commit being created isn't known pre-commit; use the tree/HEAD ref.
export const headShort = (cwd) => git(["rev-parse", "--short", "HEAD"], cwd) || "staged";

export const currentBranch = (cwd) => git(["rev-parse", "--abbrev-ref", "HEAD"], cwd) || "main";
