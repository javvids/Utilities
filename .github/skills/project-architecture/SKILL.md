---
name: project-architecture
description: Understand, explain, or change the Utilities project architecture, including routing, Tauri boundaries, and shared SQLite storage.
---

# Utilities project architecture

Before implementation or review, also discover applicable files under this repository's `.github/copilot-instructions.md`, `.github/instructions/`, `.github/skills/`, `.github/agents/` and `.github/prompts/`. Use matching project guidance; this architecture skill is additive to, not a replacement for, other repository-local guidance.

Paths below are relative to the repository root. Read the current code before relying on this map.

- `utilities/src/main.ts` initializes the Tauri runtime, shared database, global profile, and hash routing; `home.ts` renders the utility launcher.
- `utilities/src/subscription/index.ts` registers Subscription Tracker routes. Its pages, shared state, and helpers live under `utilities/src/subscription/`; `utilities/src/style.css` holds shared styles.
- `utilities/src-tauri/src/lib.rs` registers native commands, plugins, and database migrations. `utilities/src-tauri/capabilities/default.json` defines frontend plugin permissions.
- The tools share one SQLite database. Utility-owned tables use distinct prefixes, such as `subscription_tracker_`; global profile data is separate. SQLite table prefixes are not actual schemas.
- CSV parsing and preview are in `utilities/src/subscription/import.ts`; the native import command performs related writes in one transaction. Export is in `utilities/src/subscription/export.ts`.

When designing or reviewing changes:

1. Trace ownership and data flow from the UI through shared state, plugin or command calls, and persistence. Check `utilities/README.md` for current behavior.
2. Preserve existing migration SQL and checksums; add a new version for schema changes and test upgrades with existing data.
3. Keep multi-statement atomic operations on one database connection and transaction. Do not assume separate frontend SQL calls use the same pooled connection.
4. Keep shared and utility-specific data isolated, and update routes, permissions, documentation, and tests only where affected.
5. Identify tradeoffs and compatibility risks; distinguish current implementation from proposed architecture.
