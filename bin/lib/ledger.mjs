// The comprehension ledger — the source of truth for what has been understood.
// Committed to the repo as .comprehension/ledger.json. Holds only aggregate,
// shareable state per feature/commit (NOT the private per-attempt transcript,
// which stays local in .comprehension/local/).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const LEDGER_REL = ".comprehension/ledger.json";

export function ledgerPath(root) {
  return join(root, LEDGER_REL);
}

export function readLedger(root) {
  const f = ledgerPath(root);
  if (!existsSync(f)) return { version: 1, features: {} };
  try { return JSON.parse(readFileSync(f, "utf8")); }
  catch { return { version: 1, features: {} }; }
}

export function writeLedger(root, ledger) {
  const f = ledgerPath(root);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(ledger, null, 2) + "\n");
}

// Record a comprehension result for one commit under one feature.
export function recordCommit(root, feature, commit, entry) {
  const ledger = readLedger(root);
  ledger.features[feature] ??= { commits: {} };
  ledger.features[feature].commits[commit] = entry;
  writeLedger(root, ledger);
  return ledger;
}

// Aggregate stats across the whole ledger.
export function summarize(ledger) {
  let total = 0, understood = 0;
  for (const feat of Object.values(ledger.features || {})) {
    for (const cm of Object.values(feat.commits || {})) {
      total++;
      if (cm.status === "understood") understood++;
    }
  }
  return { total, understood, coverage: total ? Math.round((understood / total) * 100) : 0 };
}
