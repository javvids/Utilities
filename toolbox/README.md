# Subscription Toolbox

This directory contains the Tauri 2 desktop toolbox and the Subscription
Tracker tool.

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
npm run build:installers
```

Installers are copied to `../build/installers/<os>/`. A build only produces
packages for its host operating system. To create Windows, macOS, and Linux
installers together, run the **Build installers** GitHub Actions workflow
manually or push a `v*` version tag; each platform's installers are uploaded as
a separate workflow artifact. macOS signing/notarization and Windows signing
are not configured by this workflow.

## Features

- Toolbox home page with application tiles
- Subscription dashboard
- Paginated subscription list
- Subscription add, edit, delete, and status changes
- Categories
- Profile and default currency
- Currency/category reports
- CSV import and export
- Local SQLite storage

To migrate existing Flutter data, export subscriptions to CSV using an existing
Flutter installation, then import the file into the toolbox. Profile settings
are not included in that CSV. The two applications use separate databases.
