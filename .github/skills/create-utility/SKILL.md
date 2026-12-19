---
name: create-utility
description: Create a new utility within the Utilities desktop app using a separate source folder and the existing launcher and routing architecture.
---

# Create a utility

Before implementation, discover and read applicable files under this repository's `.github/copilot-instructions.md`, `.github/instructions/`, `.github/skills/`, `.github/agents/` and `.github/prompts/`. Apply matching project guidance throughout planning, implementation and validation.

1. Read the utility's requirements, `utilities/README.md`, and the current launcher and routing code. Clarify missing functionality or consequential behavior before implementing it.
2. Create `utilities/src/<utility-name>/` for the utility's entry point, pages, state, helpers, and assets as needed. Use `utilities/src/subscription/` as an example; keep genuinely shared code in shared locations.
3. Integrate the utility with `utilities/src/main.ts` and `utilities/src/home.ts`, following their current initialization and hash-routing patterns. Keep existing utilities and the global profile working.
4. Follow [project architecture](../project-architecture/SKILL.md) for native commands, permissions, shared SQLite storage, and migrations when applicable. Follow [CSS design](../css-design/SKILL.md) for interface changes and [feature development](../new-feature-development/SKILL.md) for implementation and verification.
5. Add focused tests for new behavior, update directly affected documentation, and run `npm run build` from `utilities/`. For Rust or database changes, also run `cargo test --locked` from `utilities/src-tauri/`. Report any workflow or native integration that could not be tested.
