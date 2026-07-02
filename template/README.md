# This project uses Comprehension-Driven Development

The AI can write the code — but no change merges until a human can explain it.

- On every commit, a git hook runs `cdd check`: one question about the riskiest part
  of your diff. Answer it (that's the point — you learn the code while it's cheap).
- Anything you can't explain becomes a `COMPREHENSION_DEBT` marker, pinned to file:line.
- At the PR, `cdd audit` blocks the merge until open debt is resolved.
- `cdd report` gives leads a project-level view (aggregated, no per-dev data).

See `CLAUDE.md` for the full conventions. Inside your agent: `/understand`, `/spec`, `/debt`.
