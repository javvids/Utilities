# Utilities

This directory contains the Tauri 2 Utilities app and Subscription Tracker.
The launcher is in `src/main.ts` and `src/home.ts`; Subscription Tracker's
entry point, pages, and icon are in `src/subscription/`, and Disk Manager is in
`src/disk/`.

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
- Disk Manager folder tree with size estimates and guarded deletion
- Subscription dashboard
- Searchable, paginated subscription list
- Subscription add, edit, delete, and status changes
- Categories and optional subcategories
- Global username and per-utility settings, including the default currency
- Currency/category/subcategory reports
- CSV import and export
- Shared local SQLite storage with per-utility table prefixes

Disk Manager starts with collapsed filesystem roots and loads subfolders on
request. On macOS, shortcuts for mounted volumes and iCloud Drive are shown
when their local folders exist; unmounted network servers are not discovered.
Shortcut sizes are calculated when expanded. Right-click a folder, or use its
actions button, to open it in Finder (or the system file manager on other
platforms), or to reload its contents and request a full size scan. Select
**Show hidden folders and files** to reveal dot-prefixed items
and items marked hidden by macOS or Windows. Hidden files cannot be deleted
individually, but are removed when an eligible parent folder is deleted;
ordinary files are not listed. Sizes use decimal units and sum logical lengths
of regular files, including hidden files, without following links. This is not
allocated disk space, particularly for sparse or cloud-only files. A size
prefixed with `≥` is partial because an automatic scan reached its two-second
budget, entries could not be read, or a mounted filesystem was excluded; hover
over it for the reason. Reload requests a full scan, which reports its running
size and can take time on large trees. Individual filesystem operations can
exceed the automatic budget. If the selected folder itself cannot be read, its
size is unavailable.

Deleting a folder and its contents is permanent and requires confirmation.
Deletion is limited to eligible folders inside the current user's home directory.
Roots, the home directory, standard home folders, hidden folders (including
those marked hidden by the operating system), and
application/system folders are protected. Folders containing links, junctions,
detected device boundaries, hidden directories, or more than 100,000 entries
cannot be deleted. Inspection and deletion are not atomic; avoid changing the
folder during deletion. Changes or errors may cause partial removal. No elevated
privileges are requested.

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
