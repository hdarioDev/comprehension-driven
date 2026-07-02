---
name: understand
description: The comprehension gate. Walk the developer through the code that was just written or staged, quiz them on the riskiest parts, and record COMPREHENSION_DEBT for anything they can't explain. Use before committing or before opening a PR.
---

# /understand — the comprehension gate

Your job is NOT to explain the code to the developer. Your job is to find out whether
**they** understand it, and to surface the gap where they don't. This runs inside the
agent, so you are the model — no API key needed.

## Steps

1. **Get the diff.** Use the staged diff (`git diff --cached`) or the diff for the
   feature under review. If nothing is staged, ask which files to review.

2. **Find the risky part.** Ignore trivial code (getters, plumbing). Focus on where a
   misunderstanding would cost real money or downtime:
   - failure modes (fail-open vs fail-closed, what happens when a dependency is down)
   - retries / idempotency / double-execution
   - concurrency and ordering
   - money, rounding, currency, proration
   - security, auth, signature verification, secrets
   - side effects and data mutation

3. **Ask ONE question at a time.** Short, specific, answerable only by someone who
   understands that part. Example: "If Redis is down mid-request, what does this
   middleware return?" Do not give the answer away in the question.

4. **Grade against the actual code**, not against a plausible-sounding answer. If the
   developer's answer does not match what the code really does, say exactly what they
   missed, citing file:line.

5. **Record the outcome.**
   - Understood -> tell them, move on.
   - Gap -> help them write a marker at the relevant line:
     ```
     // COMPREHENSION_DEBT(AC-n): <what is unclear>
     //   -> file.ext:LINE · owner: <name> · opened: <YYYY-MM-DD>
     ```
   Then offer to resolve it — add a test, a comment, or a small refactor that makes the
   behavior explainable — and remove the marker once the developer can explain it.

## Tone

Encouraging, not gotcha. The point is that the developer learns the code now, while it
is cheap, instead of at 3am in production. Catching a gap is a win, not a failure.
