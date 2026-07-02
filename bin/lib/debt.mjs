// Parse COMPREHENSION_DEBT markers out of the codebase.
//
// Marker format (language-agnostic — lives in a comment):
//   COMPREHENSION_DEBT(AC-3): reviewer could not explain the retry/backoff path
//   optional next line:  -> src/queue.mjs:88 · owner: heric · opened: 2026-07-01
//
// The marker's own file:line is always captured; the optional continuation can
// override the pointer and add owner/opened metadata.
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { walkCode, moduleOf } from "./util.mjs";

const MARKER = /COMPREHENSION_DEBT\((AC-\d+)\)\s*:\s*(.*)/;
const META = /(?:->|→)\s*([^\s·:]+)(?::(\d+(?:-\d+)?))?|owner:\s*([^\s·]+)|opened:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/g;

export function scanDebt(root) {
  const debts = [];
  for (const file of walkCode(root)) {
    let text;
    try { text = readFileSync(file, "utf8"); } catch { continue; }
    if (!text.includes("COMPREHENSION_DEBT")) continue;
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(MARKER);
      if (!m) continue;
      const rel = relative(root, file).replace(/\\/g, "/");
      const d = {
        ac: m[1],
        what: m[2].trim(),
        file: rel,
        line: i + 1,
        module: moduleOf(rel),
        owner: null,
        opened: null,
      };
      const cont = (lines[i + 1] || "") + " " + (lines[i + 2] || "");
      let mm;
      META.lastIndex = 0;
      while ((mm = META.exec(cont))) {
        if (mm[1]) { d.file = mm[1]; if (mm[2]) d.line = mm[2]; }
        if (mm[3]) d.owner = mm[3];
        if (mm[4]) d.opened = mm[4];
      }
      debts.push(d);
    }
  }
  return debts;
}

export function byModule(debts) {
  const map = new Map();
  for (const d of debts) map.set(d.module, (map.get(d.module) || 0) + 1);
  return map;
}
