# Prior art & attribution

Comprehension-Driven Development builds on ideas from the Spec-Driven Development
movement and takes them one step further — from "give the AI context *before* it
codes" to "make sure the human understands the code *after* it does."

Acknowledged prior art:

- **Spec-Driven Development (SDD)** — the broad practice of treating the spec as the
  source of truth for AI coding agents.
- **GitHub Spec Kit** — https://github.com/github/spec-kit
- **`igoruehara/spec-driven`** (MIT) — https://github.com/igoruehara/spec-driven —
  a multi-client SDD scaffold. CDD reuses two of its *patterns* (a zero-dependency
  scaffold CLI, and a canonical-source/generated-views approach for multiple agents),
  re-implemented from scratch, and adds the comprehension gate on top.
- **"Comprehension debt"** — the framing of AI-generated code that passes tests but
  that nobody understands, popularized by Addy Osmani (2026). CDD's core metric,
  `COMPREHENSION_DEBT`, is a direct, trackable operationalization of that idea.

No source code from the projects above is copied into this repository. This project
is licensed MIT (see `LICENSE`).
