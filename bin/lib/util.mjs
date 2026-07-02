// Shared helpers: colored output, filesystem walk, small formatters.
import { readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";

export const c = {
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
};

export const CODE_EXT = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".go", ".java",
  ".rb", ".php", ".cs", ".rs", ".kt", ".swift", ".sql", ".vue", ".svelte",
]);

const IGNORE = new Set([
  "node_modules", ".git", ".comprehension", "dist", "build", "coverage",
  ".next", ".nuxt", "vendor", "__pycache__", ".venv",
]);

// Recursively list source files under `dir`, skipping build/vendor dirs.
export function walkCode(dir) {
  const out = [];
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    if (IGNORE.has(name) || name.startsWith(".tmp")) continue;
    const full = join(dir, name);
    let s;
    try { s = statSync(full); } catch { continue; }
    if (s.isDirectory()) out.push(...walkCode(full));
    else if (CODE_EXT.has(extname(full))) out.push(full);
  }
  return out;
}

// Top-level module a file belongs to (first path segment under src/, else first segment).
export function moduleOf(relPath) {
  const parts = relPath.replace(/\\/g, "/").split("/");
  if (parts[0] === "src" && parts.length > 1) return parts[1];
  return parts[0] || "root";
}

export const pct = (n, d) => (d === 0 ? 0 : Math.round((n / d) * 100));
