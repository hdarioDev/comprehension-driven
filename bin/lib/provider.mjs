// Model access with graceful degradation — and, crucially, NO API key required
// for the common case.
//
// Priority:
//   1. An installed agent CLI (Claude Code, Gemini) used headlessly — borrows the
//      login the developer ALREADY has. Zero key, zero setup. This is the default.
//   2. ANTHROPIC_API_KEY, if the developer chose to set one.
//   3. Manual mode — record the answer without grading. Never a crash, never blocks.
//
// In-agent usage (the /understand skill) bypasses all of this — the agent is the model.
//
// Two operations:
//   generateQuestion(diff, spec) -> one targeted comprehension question
//   grade(question, answer, diff) -> { verdict: "pass"|"fail"|"unverified", missed }
import { execFileSync } from "node:child_process";

const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.CDD_MODEL || "claude-sonnet-5";

// Agent CLIs we can borrow headlessly, in priority order. Each takes a single
// prompt string and prints the model's reply to stdout.
const AGENTS = [
  { bin: "claude", args: (p) => ["-p", p] },
  { bin: "gemini", args: (p) => ["-p", p] },
];

let _agent; // undefined = not probed yet, null = none, object = found
function findAgent() {
  if (_agent !== undefined) return _agent;
  if (process.env.CDD_NO_AGENT) return (_agent = null);
  for (const a of AGENTS) {
    try {
      execFileSync(a.bin, ["--version"], { stdio: "ignore", timeout: 5000 });
      return (_agent = a);
    } catch { /* not installed */ }
  }
  return (_agent = null);
}

function runAgent(prompt) {
  const a = findAgent();
  if (!a) return null;
  try {
    return execFileSync(a.bin, a.args(prompt), {
      encoding: "utf8",
      timeout: 90000,
      maxBuffer: 4 << 20,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch { return null; }
}

// Which backend will be used — for messaging.
export function modelKind() {
  if (findAgent()) return `agent:${_agent.bin}`;
  if (ANTHROPIC_KEY) return "api";
  return "manual";
}
export const hasModel = () => modelKind() !== "manual";

async function anthropic(system, user) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": ANTHROPIC_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: MODEL, max_tokens: 400, system, messages: [{ role: "user", content: user }] }),
  });
  if (!res.ok) throw new Error(`provider ${res.status}`);
  const data = await res.json();
  return (data.content?.[0]?.text || "").trim();
}

// Route one completion to the best available backend. Returns text or null.
async function complete(system, user) {
  if (findAgent()) return runAgent(`${system}\n\n${user}`);
  if (ANTHROPIC_KEY) { try { return await anthropic(system, user); } catch { return null; } }
  return null;
}

export async function generateQuestion(diff, spec) {
  if (!hasModel()) return null;
  const system =
    "You check whether the author UNDERSTANDS a code change. Ask ONE clear, direct " +
    "question about the most important behavior or risk in this diff. " +
    "Rules: plain and unambiguous — NOT a riddle, pun, trick, or 'why might this " +
    "surprise someone' phrasing. Keep it to one sentence. Ask in the same language as " +
    "the code and comments. Prefer practical understanding (what it does, its edge " +
    "cases, failure modes, side effects) over trivia. Output ONLY the question.";
  const out = await complete(system, `Spec:\n${spec || "(none)"}\n\nDiff:\n${diff.slice(0, 6000)}`);
  return out ? out.split("\n").filter(Boolean).pop().trim() : null;
}

export async function grade(question, answer, diff) {
  if (!hasModel()) return { verdict: "unverified", missed: "" };
  const system =
    "Grade whether the answer matches what the code ACTUALLY does. Reply with ONLY " +
    'JSON: {"verdict":"pass"|"fail","missed":"<one sentence on what they got wrong, or empty>"}.';
  const raw = await complete(system, `Question: ${question}\nAnswer: ${answer}\n\nDiff:\n${diff.slice(0, 6000)}`);
  if (!raw) return { verdict: "unverified", missed: "" };
  try {
    const j = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] || raw);
    return { verdict: j.verdict === "pass" ? "pass" : "fail", missed: j.missed || "" };
  } catch {
    return { verdict: "unverified", missed: "" };
  }
}
