---
name: comprehension-driven-development
description: Conventions for this repo — the AI writes code, but no change merges until a human can explain it. Comprehension is a gate, not an afterthought.
---

# Comprehension-Driven Development (CDD)

This project uses a **comprehension gate**. The spec drives what gets built; the gate
makes sure a human understands the result before it merges.

## The loop

1. **Spec** — a short spec is the source of truth. Each acceptance criterion is `AC-n`.
2. **Implement** — you (the agent) implement against the spec.
3. **Understand** — on every commit, the `cdd check` hook asks one targeted question
   about the riskiest part of the diff. The human must be able to explain it.
4. **Audit** — at merge, `cdd audit` fails if any `COMPREHENSION_DEBT` is open.

## Your responsibilities as the agent

- Keep changes **small and explainable**. A commit a human can't summarize in two
  sentences is too big — split it.
- When you implement something with a non-obvious **failure mode** (fail-open vs
  fail-closed, retries, idempotency, money, concurrency, security), call it out in the
  commit body in plain language.
- If the human cannot explain a part of the code, help them add a marker rather than
  hand-waving:

  ```
  // COMPREHENSION_DEBT(AC-3): what exactly is unclear here
  //   -> path/to/file.ext:LINE · owner: <name> · opened: <YYYY-MM-DD>
  ```

- Resolve debt by making the code explainable (a test, a comment, a refactor) — then
  remove the marker. Never remove a marker without changing the code.

## Definition of done

A change is done when: it satisfies its `AC-n`, the human passed the comprehension
check for it, and there is **no open `COMPREHENSION_DEBT`** touching it.
