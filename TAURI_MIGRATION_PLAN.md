# Tauri Toolbox Migration Plan

> Historical migration plan: the Flutter source and its platform projects have
> since been removed from this checkout. This document describes the planned
> migration, not a guarantee that every phase is complete.

## Goal

Replace the Flutter shell and implementation with a Tauri desktop toolbox.

The first release should have:

- a toolbox home page showing application tiles;
- a Subscription Tracker tile that opens the existing subscription workflows;
- local-first SQLite data owned by the toolbox;
- a structure that allows additional tools to be added later;
- support for Windows, macOS, and Linux.

This plan does not change existing subscription data or remove the Flutter
implementation until the Tauri application passes acceptance testing.

## Recommended stack

- Tauri 2
- React and TypeScript
- Rust Tauri commands
- SQLite
- Tailwind or a small component library of the project's choosing
- Chart.js or Recharts for reports
- Tauri opener/dialog/storage APIs for file selection

React is recommended for the initial migration because it has the strongest
ecosystem support for desktop component libraries and charting packages.

## Product structure

The application should have a toolbox shell independent of individual tools.

```text
src/
  app/
    App.tsx
    router.tsx
  utilities/
    ToolboxPage.tsx
    ToolCard.tsx
  tools/
    subscriptions/
      SubscriptionPage.tsx
      components/
      hooks/
  lib/
    tauri/
  styles/

src-tauri/
  src/
    main.rs
    lib.rs
    database/
    subscriptions/
    settings/
  migrations/
```

The toolbox shell owns navigation and shared settings. A tool owns its own
routes, UI components, and Rust command registration.

## Application navigation

The initial routes should be:

- `/` - toolbox home page;
- `/subscriptions` - Subscription Tracker dashboard;
- `/subscriptions/all` - paginated subscription list;
- `/subscriptions/compare` - subscription comparison;
- `/subscriptions/reports` - expense reports;
- `/subscriptions/categories` - categories;
- `/subscriptions/profile` - profile and default currency;
- `/subscriptions/import` - CSV import.

Navigation between tools should be tool-based rather than route-based in
application logic. Future tools can register a tool card and routes with the
toolbox.

## Shared data model

Keep subscription data in SQLite but isolate it by tool.

```text
utilities/
subscription_rows/
categories/
local_profiles/
```

For the first migration, the schema can continue to use the existing
subscription table shape. New tools should not be allowed to access
Subscription Tracker tables directly; they should use Rust commands exposed by
their registered tool module.

## Migration phases

### Phase 1: Scaffold the toolbox

1. Add Tauri 2 and React to a new `utilities/` directory.
2. Configure desktop targets for macOS, Windows, and Linux.
3. Create a toolbox home page with a Subscription Tracker application tile.
4. Add navigation back to the toolbox and between subscription routes.
5. Add shared application state and a local settings store.

Acceptance:

- the app opens on the toolbox home page;
- clicking Subscription Tracker opens the dashboard;
- navigation back to the toolbox works;
- the app opens on each supported desktop platform.

### Phase 2: Create the Rust data layer

1. Define Rust models for subscriptions, categories, and local profiles.
2. Replace Drift operations with Tauri command handlers and SQLite migrations.
3. Add commands for subscription CRUD, status changes, categories, profile
   settings, and report queries.
4. Reproduce the existing schema v3 data shape.
5. Add database startup validation and migration error reporting.

Acceptance:

- database migrations run once and are repeatable;
- subscription CRUD is atomic;
- invalid values are rejected;
- category and profile values survive restart;
- the database remains local to the user's device.

### Phase 3: Preserve existing Flutter data

Existing Flutter users should migrate through the same CSV import workflow that
the toolbox already provides. Do not access or directly copy the Flutter
database automatically.

The Flutter application must provide or retain CSV export for all subscriptions
before the Tauri release. The Tauri toolbox should provide a clear first-run or
Import CSV option that accepts that exported file.

Migration flow:

1. A new Tauri user opens the toolbox and chooses Subscription Tracker.
2. On first use, Subscription Tracker offers either "Start fresh" or "Import
   existing subscriptions".
3. The existing Flutter app exports all subscriptions to CSV.
4. The user selects the exported CSV in Tauri through the existing Import CSV
   page.
5. Tauri previews valid rows and reports invalid or incomplete rows.
6. The user confirms the import.
7. Tauri imports valid rows transactionally and preserves categories.
8. The user manually configures profile details and the default currency after
   import, if the CSV export format does not include profile preferences.

Acceptance:

- Flutter exports all subscription fields supported by the CSV format;
- Tauri imports every valid row from the Flutter export;
- CSV import reports exact row and field errors;
- paused and cancelled statuses are retained;
- category membership is retained;
- rerunning import does not silently assume duplicates are merges;
- duplicate handling follows the product's documented import policy;
- profile and default currency are not lost from the Flutter app by default
  conversion or silent reset.

The Tauri app must not read the Flutter SQLite database directly. Keeping the
database unchanged gives users a rollback path and avoids coupling Tauri
storage paths or Drift schema versions to the new application.

### Phase 4: Port Subscription Tracker UI

Port these Flutter screens to React:

- dashboard and upcoming payments;
- paginated subscriptions;
- add/edit subscription dialog;
- comparison;
- reports;
- categories;
- profile;
- CSV import.

Shared UI requirements:

- loading, empty, error, and success states;
- responsive desktop layout;
- keyboard navigation;
- accessible labels and focus management;
- consistent currency formatting;
- no currency conversion without an exchange-rate source.

### Phase 5: Port CSV import and export

Implement CSV import in Rust:

- UTF-8 validation;
- header aliases;
- row-level validation;
- import preview;
- actionable partial-failure reporting;
- category insertion;
- transaction-based imports.

Implement CSV export using the Tauri file save dialog:

- write directly through the Tauri application;
- request read/write access only for the selected destination;
- include all subscription fields;
- escape commas, quotes, and newlines;
- verify successful writes;
- show the selected file name or a clear failure.

Acceptance:

- exports complete on macOS, Windows, and Linux;
- CSV imports round-trip exported files;
- canceled save dialogs do not show success;
- partial imports report the exact failed rows.

### Phase 6: Replace reports

Keep currency and category filters separate.

Reports should calculate:

- category totals;
- monthly estimates;
- currency-specific totals;
- no conversion across currencies.

Use a chart library with accessible alternatives:

- pie chart for category distribution;
- legend and exact values;
- category dropdown;
- currency dropdown;
- empty state for no matching subscriptions.

### Phase 7: Packaging and release

1. Add Tauri icons and application metadata.
2. Configure code signing for macOS and Windows.
3. Configure Linux packages such as AppImage, DEB, and RPM where supported.
4. Configure application identifiers and update channels.
5. Document database locations and backup behavior.
6. Package and smoke-test the application on all three desktop platforms.

Before distributing a Tauri replacement:

- test upgrades over an existing Flutter installation;
- test first-run migration;
- test migration failure and retry;
- test CSV export/import;
- test each report filter;
- verify no network access is required.

### Phase 8: Deprecate Flutter

Only after Tauri passes release acceptance:

1. Archive the Flutter implementation.
2. Stop maintaining separate feature branches.
3. Remove Flutter target/build documentation if no parallel build is required.
4. Add an archive note explaining the migration source.
5. Remove Flutter dependencies only after the replacement is stable.

Keep the Flutter implementation in version control for at least one release
and do not delete it during the Tauri migration.

## Testing strategy

Add:

- Rust unit tests for database migrations;
- Rust integration tests for subscription and profile commands;
- CSV import/export round-trip tests;
- React component tests for filters and navigation;
- end-to-end tests for first launch and migration;
- desktop smoke tests on macOS, Windows, and Linux.

## Security and privacy

- keep subscription data in local SQLite;
- do not send subscription data to a remote service;
- expose only narrow Tauri commands;
- validate every command input in Rust;
- avoid logging personal subscription values;
- document whether database encryption is available;
- confirm sandbox and file-access entitlements before packaging.

## Decision items

Existing Subscription Tracker users should migrate by exporting their
subscriptions from the Flutter app and importing the CSV into Tauri. This is
the approved migration path because CSV import/export is already part of the
product.

Profile display name and default currency need an explicit export/import
decision. If they must migrate automatically, extend the CSV format with
profile metadata or provide a second profile settings file. Otherwise, document
that profile preferences are configured again after the subscription import.
