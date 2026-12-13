# Utilities

This directory contains the Tauri 2 Utilities app and Subscription Tracker.
The launcher is in `src/main.ts` and `src/home.ts`; Subscription Tracker's
entry point, pages, and icon are in `src/subscription/`.

## Development

Requirements:

- Node.js 20 or newer
- Rust stable
- Platform-specific Tauri prerequisites

Start the desktop application:

```sh
npm install
npm run tauri:dev
```

Build the frontend:

```sh
npm run build
```

Build desktop packages:

```sh
npm run tauri:build
```

Build and collect installers for the current operating system:

```sh
cd utilities # from the repository root
npm run build:installers
```

If you are already in `utilities/`, omit the `cd` command. Run `npm install`
there first if the dependencies have not been installed.

Installers named `Utilities` (with the version and architecture) are copied to
`../build/installers/<os>/`. A build only produces
packages for its host operating system. To create Windows, macOS, and Linux
installers together, run the **Build installers** GitHub Actions workflow
manually or push a `v*` version tag; each platform's installers are uploaded as
a separate workflow artifact. macOS signing/notarization and Windows signing
are not configured by this workflow.

## Features

- Utilities home page with utility tiles
- Subscription dashboard
- Searchable, paginated subscription list
- Subscription add, edit, delete, and status changes
- Categories and optional subcategories
- Global username and per-utility settings, including the default currency
- Currency/category/subcategory reports
- CSV import and export
- Shared local SQLite storage with per-utility table prefixes

On All subscriptions, select individual subscriptions or select all on the
current page. Selections remain across pages and searches; Delete selected
confirms and permanently removes all selected subscriptions.

Utilities uses one SQLite database for its tools. Since SQLite does not provide
multiple schemas within one database file, each tool owns tables prefixed with
its name (for example, `subscription_tracker_`). Existing Subscription Tracker
tables are renamed automatically when the database is upgraded. The database
location is unchanged. Back up the database while the app is closed before
upgrading; older app versions cannot read the renamed tables. Future tools
should use the shared database connection and uniquely prefixed tables, with
new migration versions registered in the shared migration list.

The dashboard Profile button opens global settings. Save the username and
Subscription Tracker's default currency together; the currency applies to new
subscriptions without changing existing subscriptions.

CSV import automatically creates missing categories and reuses existing
categories regardless of capitalization. The optional `subcategory` column
creates or reuses subcategories under the row's category. If a subcategory
has no category, it is placed under `Uncategorized`. CSV export includes
subcategories; files without that column remain supported. Imported rows,
categories, and subcategories are saved together; a database error rolls back
the entire import.

On the Categories page, add subcategories within a parent category. In the
subscription editor, select a category before choosing an optional subcategory.
Reports can filter by subcategory or group the chart by subcategory.

To migrate existing Flutter data, export subscriptions to CSV using an existing
Flutter installation, then import the file into Utilities. Profile settings
are not included in that CSV. The two applications use separate databases.
