---
name: debt
description: List and resolve open COMPREHENSION_DEBT in the codebase. Use when the developer wants to see what nobody understands yet, or to pay down a specific debt.
---

# /debt — see and resolve comprehension debt

1. Run `cdd debt` (optionally `--module <name>`) to list open markers with file:line.
2. For a chosen debt, open the code and run the `/understand` gate on just that spot.
3. Resolve by making the behavior explainable — a test, a comment, or a small refactor —
   then remove the marker. Never delete a marker without changing the code; that hides
   debt instead of paying it.

`COMPREHENSION_DEBT` marker format:
```
// COMPREHENSION_DEBT(AC-n): what is unclear
//   -> path/file.ext:LINE · owner: <name> · opened: <YYYY-MM-DD>
```
