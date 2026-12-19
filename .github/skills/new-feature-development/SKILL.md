---
name: new-feature-development
description: Implement and validate new features or enhancements in the Utilities desktop app.
---

# Utilities feature development

Before implementation, discover and read applicable files under this repository's `.github/copilot-instructions.md`, `.github/instructions/`, `.github/skills/`, `.github/agents/` and `.github/prompts/`. Apply matching project skills and prompts, and use repository/project guidance before generic guidance.

1. Inspect the affected feature, callers, existing patterns, and `utilities/README.md`. Clarify consequential behavior or scope choices before implementation.
2. Trace the change through the UI, shared state, native commands, storage, and import/export as applicable. Consult the [project architecture skill](../project-architecture/SKILL.md) for database and migration invariants.
3. Make the smallest complete change. Reuse existing helpers and components, preserve existing data and behavior, validate input, and surface errors without reporting failed writes as successful.
4. For interface changes, follow the [CSS design skill](../css-design/SKILL.md), including keyboard navigation, focus, responsive layout, and light/dark themes. Use native Tauri dialogs and appropriate permissions when desktop APIs are needed.
5. Add focused tests for new behavior and relevant edge cases. Verify older data and CSV compatibility when their formats change; test transaction rollback for related writes.
6. Update directly affected documentation. From `utilities/`, run `npm run build` for frontend changes; from `utilities/src-tauri/`, run `cargo test --locked` for Rust or database changes. Use narrower tests when appropriate.
7. Test affected user workflows where practical. Browser mocks do not verify native dialogs, desktop integration, or installers; report what was actually tested and any limitations.
