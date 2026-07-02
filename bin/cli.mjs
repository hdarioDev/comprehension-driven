#!/usr/bin/env node
// cdd — Comprehension-Driven Development.
// Make sure you understand the code the AI wrote before it merges.
//
//   cdd init [dir]        scaffold the gate into a project + install the git hook
//   cdd check [--staged]  per-commit micro-check (interactive); records the ledger
//   cdd debt [--module m] list open COMPREHENSION_DEBT with file:line
//   cdd audit [--ci]      merge-gate: fail if debt is open / ledger incomplete
//   cdd report [--name n] generate the HTML comprehension dashboard
//
// Zero dependencies. Node >= 18.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, readFileSync, writeFileSync, rmSync, chmodSync, createReadStream, openSync, closeSync } from "node:fs";
import { dirname, join, resolve, relative, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { c, moduleOf } from "./lib/util.mjs";
import { scanDebt } from "./lib/debt.mjs";
import { readLedger, recordCommit, summarize } from "./lib/ledger.mjs";
import { buildReport } from "./lib/report.mjs";
import * as git from "./lib/git.mjs";
import * as provider from "./lib/provider.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = resolve(__dirname, "..", "template");
const VERSION = JSON.parse(readFileSync(resolve(__dirname, "..", "package.json"), "utf8")).version;
const args = process.argv.slice(2);
const cmd = args[0];
const flags = new Set(args.filter((a) => a.startsWith("-")));
const positional = args.slice(1).filter((a) => !a.startsWith("-"));
const flagVal = (name) => {
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = args.indexOf(`--${name}`);
  if (i !== -1 && args[i + 1] && !args[i + 1].startsWith("-")) return args[i + 1];
  return null;
};
const root = resolve(process.cwd());

// ── init ─────────────────────────────────────────────────────────────────────
function listFiles(dir, base = dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) out.push(...listFiles(full, base));
    else out.push(relative(base, full));
  }
  return out;
}

// Lightweight spinner so the user knows the model is working (grading can take
// several seconds). No-op when stdout isn't a TTY. Returns a stop() function.
function spin(label) {
  if (!stdout.isTTY) return () => {};
  const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  let i = 0;
  stdout.write("\x1b[?25l");
  const t = setInterval(() => stdout.write(`\r  ${c.cyan(frames[i++ % frames.length])} ${c.dim(label)}`), 80);
  return () => { clearInterval(t); stdout.write("\r\x1b[K\x1b[?25h"); };
}

function installHook(target) {
  const hookDir = join(target, ".git", "hooks");
  if (!existsSync(hookDir)) return false;
  const hook = join(hookDir, "pre-commit");
  const body = [
    "#!/bin/sh",
    "# installed by cdd (comprehension-driven)",
    "# Reattach the terminal so the gate can prompt interactively (git gives hooks",
    "# no stdin). Harmless in CI, where /dev/tty doesn't exist.",
    "if [ -e /dev/tty ]; then exec < /dev/tty; fi",
    "if command -v cdd >/dev/null 2>&1; then",
    "  cdd check --staged || exit 1",
    "else",
    "  npx --yes comprehension-driven check --staged || exit 1",
    "fi",
    "",
  ].join("\n");
  writeFileSync(hook, body);
  try { chmodSync(hook, 0o755); } catch {}
  return true;
}

async function askStrict() {
  // Non-interactive shortcuts: flags win, no prompt.
  if (flags.has("--strict")) return true;
  if (flags.has("--warning") || flags.has("--yes") || flags.has("-y") || !stdin.isTTY) return false;
  console.log(c.bold("  Choose a mode:"));
  console.log(`    ${c.cyan("strict")}   — a wrong answer ${c.bold("blocks")} the commit until you understand/fix it`);
  console.log(`    ${c.cyan("warning")}  — records the gap but ${c.bold("lets the commit through")} (recommended to start)`);
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const a = (await rl.question("\n  Block commits on a wrong answer (strict)? " + c.dim("(y/N) "))).trim().toLowerCase();
    return ["y", "yes", "s", "si", "sí"].includes(a);
  } finally { rl.close(); }
}

async function init() {
  const target = resolve(root, positional[0] || ".");
  console.log(c.bold("\n  cdd") + c.dim("  comprehension gate — init\n"));
  if (!existsSync(TEMPLATE_DIR)) { console.error("  template missing (corrupt install?)"); process.exit(1); }
  const strict = await askStrict();
  const full = flags.has("--full");
  mkdirSync(target, { recursive: true });

  // Minimal footprint by default: only the tool's own state under .comprehension/.
  // Everything opinionated (Claude skills, CI workflow, CLAUDE.md, example spec) is
  // opt-in via --full, so we don't clutter someone else's repo.
  let written = 0, kept = 0;
  if (full) {
    for (const f of listFiles(TEMPLATE_DIR)) {
      const dest = join(target, f);
      if (existsSync(dest) && !flags.has("--force")) { kept++; continue; }
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(join(TEMPLATE_DIR, f), dest);
      written++;
    }
  }
  mkdirSync(join(target, ".comprehension"), { recursive: true });
  writeFileSync(join(target, ".comprehension/config.json"), JSON.stringify({ strict }, null, 2) + "\n");
  const ledger = join(target, ".comprehension/ledger.json");
  if (!existsSync(ledger)) writeFileSync(ledger, JSON.stringify({ version: 1, features: {} }, null, 2) + "\n");
  const hooked = installHook(target);

  console.log(c.green(`  ✓ comprehension gate ready`) + c.dim(full ? `  (full: +${written} scaffold files)` : "  (minimal footprint)"));
  console.log(hooked
    ? c.green("  ✓ git pre-commit hook installed") + c.dim("  (runs cdd check on every commit)")
    : c.yellow("  ! no .git found — run `git init`, then `cdd init` again to install the hook"));
  console.log(c.dim(`  mode: ${strict ? "strict — a failed answer blocks the commit" : "warning — records gaps but never blocks"}`));
  console.log(c.dim(`  footprint: just .comprehension/ + the git hook. skip once with git commit --no-verify`));
  if (!full) console.log(c.dim(`\n  Want Claude Code skills, a CI gate and CLAUDE.md conventions? re-run with --full`));
  console.log(c.dim("\n  Done. Your next commit runs the gate.\n"));
}

function readConfig(r) {
  try { return JSON.parse(readFileSync(join(r, ".comprehension/config.json"), "utf8")); }
  catch { return {}; }
}

function uninstall() {
  const hook = join(root, ".git", "hooks", "pre-commit");
  if (existsSync(hook) && readFileSync(hook, "utf8").includes("cdd")) {
    rmSync(hook);
    console.log(c.green("\n  ✓ comprehension hook removed") + c.dim("  (scaffold files kept)\n"));
  } else {
    console.log(c.dim("\n  no cdd pre-commit hook found here.\n"));
  }
}

// ── check (the per-commit micro-check) ────────────────────────────────────────
async function check() {
  const staged = flags.has("--staged");
  if (!git.isRepo(root)) { console.log(c.dim("  not a git repo — skipping check")); return; }
  const diff = staged ? git.stagedDiff(root) : "";
  const files = staged ? git.stagedFiles(root) : [];
  if (!diff.trim()) { console.log(c.dim("  cdd: nothing staged to check")); return; }

  const modules = [...new Set(files.map((f) => moduleOf(f)))];
  const feature = git.currentBranch(root).replace(/[^\w.-]+/g, "-");
  const commit = git.headShort(root);
  console.log(c.bold("\n  ⟳ comprehension micro-check") + c.dim(`  ${files.length} file(s)\n`));

  // Find an interactive human. Real TTY on stdin, else /dev/tty (git-hook case).
  // If neither exists (CI / non-interactive), we don't prompt at all — record the
  // change as pending and never block.
  let input = null;
  if (stdin.isTTY) input = stdin;
  else { try { const fd = openSync("/dev/tty", "r"); closeSync(fd); input = createReadStream("/dev/tty"); } catch { input = null; } }

  if (!input) {
    recordCommit(root, feature, commit, {
      status: "pending", modules, files, at: new Date().toISOString(), question: null, verdict: "pending", attempts: 0,
    });
    console.log(c.dim("  • no interactive terminal — comprehension check deferred (commit allowed)"));
    console.log(c.dim("    run `cdd check` in a terminal, or use the /understand skill.\n"));
    process.exit(0);
  }

  const rl = createInterface({ input, output: stdout });
  // Plain prompt; on stream error/EOF resolve empty rather than hang.
  const ask = (prompt) => rl.question(prompt).then((a) => a, () => "");
  try {
    const kind = provider.modelKind();
    if (kind.startsWith("agent:")) console.log(c.dim(`  (grading via ${kind.slice(6)} — no API key needed)\n`));
    else if (kind === "manual") console.log(c.dim("  (manual mode — no agent/key found; answer recorded, not graded)\n"));
    let stopSpin = spin("reading your change…");
    let question = await provider.generateQuestion(diff, "");
    stopSpin();
    if (!question) question = "In one line: what does this change do, and what breaks if it fails?";
    console.log("  " + c.cyan("Q: ") + question);

    // Up to 3 tries: each wrong answer shows what was missed and re-asks, so the
    // gate teaches instead of just rejecting. Only after the last try does it settle.
    const MAX = 3;
    let status, verdict = "pending", missed = "", attempts = 0;
    for (attempts = 1; ; attempts++) {
      const answer = (await ask("  " + c.cyan("> "))).trim();
      if (!answer) { status = "pending"; console.log(c.dim("\n  • no answer — check deferred (not blocking)")); break; }

      stopSpin = spin("grading your answer…");
      ({ verdict, missed } = await provider.grade(question, answer, diff));
      stopSpin();
      if (verdict === "pass") { status = "understood"; console.log(c.green("\n  ✓ matches the code — you understand this change\n")); break; }
      if (verdict === "unverified") { status = "unverified"; console.log(c.dim("\n  • recorded (couldn't grade — no model available)")); break; }

      // fail
      console.log(c.red("\n  ✗ not quite") + (missed ? c.dim("  " + missed) : ""));
      if (attempts < MAX) { console.log(c.yellow(`  ↻ try again (${attempts}/${MAX}) — re-read the code and answer:\n`)); continue; }
      status = "debt";
      console.log(c.dim(`  (out of ${MAX} tries)`));
      break;
    }

    recordCommit(root, feature, commit, {
      status, modules, files, at: new Date().toISOString(),
      question, verdict, attempts,
    });
    const s = summarize(readLedger(root));
    console.log(c.dim(`  ledger: ${s.understood}/${s.total} understood · coverage ${s.coverage}%`));

    // Strict blocks only on a real graded failure; everything else always proceeds.
    const strict = flags.has("--strict") || readConfig(root).strict;
    if (status === "debt" && strict) {
      console.log(c.red("\n  ✗ commit BLOCKED (strict mode)"));
      console.log(c.dim("    what to do next — pick one:"));
      console.log(c.dim("      • re-read the code, then run the commit again to retry"));
      console.log(c.dim("      • ask your agent to explain it, then retry"));
      console.log(c.dim("      • bypass just this once: git commit --no-verify\n"));
      return finish(1);
    }
    if (status === "debt") console.log(c.yellow("  → commit ALLOWED (warning) — recorded as comprehension debt\n"));
    else if (status === "understood") console.log(c.green("  → commit ALLOWED\n"));
    else console.log(c.dim("  → commit ALLOWED (check deferred)\n"));
    return finish(0);
  } catch (e) {
    // Never let an internal error block a commit in warning mode.
    console.log(c.dim(`\n  • comprehension check errored (${e.message}) — commit allowed`));
    return finish(0);
  }

  // Clean up the tty/readline handles and exit with the right code so the
  // git hook proceeds (0) or aborts (1) deterministically.
  function finish(code) {
    try { rl.close(); } catch {}
    if (input !== stdin) { try { input.destroy(); } catch {} }
    process.exit(code);
  }
}

// ── debt ──────────────────────────────────────────────────────────────────────
function debt() {
  if (flags.has("--help")) { console.log("  cdd debt [--module <name>]"); return; }
  const only = flagVal("module");
  let debts = scanDebt(root);
  if (only) debts = debts.filter((d) => d.module === only);
  const scope = only ? `${only} · ` : "";
  console.log(c.bold(`\n  ${scope}${debts.length} open COMPREHENSION_DEBT`));
  console.log(c.dim("  " + "─".repeat(56)));
  if (!debts.length) { console.log(c.green("\n  ✓ no open comprehension debt\n")); return; }
  for (const d of debts) {
    console.log(`\n  ${c.red("✗")} ${c.bold(`COMPREHENSION_DEBT(${d.ac})`)}   ${c.cyan(`${d.file}:${d.line}`)}`);
    console.log(`     ${c.dim("what's unclear :")} ${d.what}`);
    if (d.owner || d.opened) console.log(`     ${c.dim("meta          :")} ${[d.owner && `owner ${d.owner}`, d.opened && `opened ${d.opened}`].filter(Boolean).join(" · ")}`);
  }
  console.log(c.dim("\n  " + "─".repeat(56)));
  console.log(c.dim("  resolve with:  cdd check  (after you fix/understand the code)\n"));
}

// ── audit (the merge gate) ─────────────────────────────────────────────────────
function audit() {
  const debts = scanDebt(root);
  const s = summarize(readLedger(root));
  const ci = flags.has("--ci");
  console.log(c.bold("\n  cdd audit") + c.dim("  merge gate\n"));
  console.log(`  comprehension coverage : ${s.coverage}%  (${s.understood}/${s.total} commits)`);
  console.log(`  open comprehension debt: ${debts.length}`);
  if (debts.length) {
    for (const d of debts) console.log(c.yellow(`    ~ ${d.ac}  ${d.file}:${d.line}`));
    console.log(c.red(`\n  ✗ gate: ${debts.length} open COMPREHENSION_DEBT — resolve before merge.\n`));
    if (ci) process.exit(1);
  } else {
    console.log(c.green("\n  ✓ gate: no open comprehension debt.\n"));
  }
}

// ── report ─────────────────────────────────────────────────────────────────────
function report() {
  const name = flagVal("name") || basename(root);
  const out = buildReport(root, readLedger(root), scanDebt(root), name);
  console.log(c.green(`\n  ✓ report written`) + c.dim(`  ${relative(root, out)}`));
  console.log(c.dim("  open it in a browser or publish to GitHub Pages.\n"));
}

// ── router ─────────────────────────────────────────────────────────────────────
const HELP = `
  ${c.bold("cdd")} — comprehension-driven development

  ${c.cyan("cdd init")} [dir] [--strict]  scaffold the gate + install the git hook
  ${c.cyan("cdd check")} [--staged]       per-commit micro-check (records the ledger)
  ${c.cyan("cdd debt")} [--module m]      list open COMPREHENSION_DEBT with file:line
  ${c.cyan("cdd audit")} [--ci]           merge gate — fails if debt is open
  ${c.cyan("cdd report")} [--name n]      generate the HTML dashboard
  ${c.cyan("cdd uninstall")}              remove the git hook (keeps your files)

  modes: warning (default, never blocks) · strict (a failed answer blocks the commit)
  skip once: git commit --no-verify
`;

(async () => {
  if (flags.has("--version") || flags.has("-v") || cmd === "version") { console.log(VERSION); return; }
  switch (cmd) {
    case "init": return init();
    case "check": return check();
    case "debt": return debt();
    case "audit": return audit();
    case "report": return report();
    case "uninstall": return uninstall();
    default: console.log(HELP);
  }
})().catch((e) => { console.error(e); process.exit(1); });
