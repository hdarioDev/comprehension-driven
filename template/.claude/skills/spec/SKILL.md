---
name: spec
description: Author a lightweight spec for a feature before implementing. Keep it small; number each acceptance criterion as AC-n so the comprehension gate and audit can trace them.
---

# /spec — write a lightweight spec

Keep it short. The spec is the contract, not a novel.

1. **One-line intent.** What the feature does and for whom.
2. **Acceptance criteria**, each numbered `AC-1`, `AC-2`, … Each must be observable and
   testable. Call out failure-mode criteria explicitly (e.g. "AC-4: if the payment
   processor times out, the charge is not duplicated").
3. **Out of scope.** One or two lines so the agent doesn't over-build.

Write it to `specs/NNNN-<slug>/spec.md`. Reference the `AC-n` tokens in commits and code
so `cdd audit` can trace them.
