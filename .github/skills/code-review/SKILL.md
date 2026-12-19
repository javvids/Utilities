---
name: code-review
description: Review changes to the Utilities app for actionable bugs, regressions, data loss, and missing validation.
---

# Utilities code review

Before review, discover and read applicable project guidance under `.github/copilot-instructions.md`, `.github/instructions/`, `.github/skills/`, `.github/agents/` and `.github/prompts/`. Use matching project review skills or prompts as additional review criteria.

1. Establish the requested scope and inspect the relevant diff, surrounding code, and callers. Preserve unrelated work.
2. Trace changed behavior end to end, including UI state, Tauri commands and permissions, and SQLite persistence where applicable.
3. Check for data loss, migration compatibility, transaction boundaries, invalid input, error reporting, accessibility, and unintended behavior changes. For CSV changes, check older files, quoting, validation, and import/export compatibility.
4. Review relevant tests and run focused checks when practical; distinguish verified failures from risks and untested behavior.
5. Report high-confidence, actionable findings first, ordered by severity. Include a precise file and line, the triggering scenario, and its impact. Do not invent findings or report style preferences as bugs. If none are found, say so and note meaningful testing gaps.

Use the existing [CSS design skill](../css-design/SKILL.md) for UI and keyboard-accessibility checks.
