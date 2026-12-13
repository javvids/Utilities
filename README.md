# Utilities

Utilities is a Tauri desktop application containing Subscription Tracker.
The source and development instructions are in [utilities/](utilities/README.md).

From `utilities/`, run:

```sh
npm install
npm run tauri:dev
```

## Build installers with GitHub Actions

The **Build installers** workflow builds Windows, macOS, and Linux installers
on separate runners.

1. Commit and push the application and workflow files to GitHub. For manual
   runs, the workflow file must exist on the repository's default branch.
2. Open the repository on GitHub and select **Actions**.
3. Select **Build installers**, then **Run workflow**.
4. Choose the branch to build and select **Run workflow**.
5. Open the new run and wait for the jobs to finish. Download
   `installers-windows`, `installers-macos`, and `installers-linux` from the
   run's **Artifacts** section. If a job fails, open it to view its logs.

GitHub Actions must be enabled and you need permission to run workflows.
Alternatively, pushing a tag beginning with `v` starts the workflow automatically:

```sh
git tag v0.1.0
git push origin v0.1.0
```

The workflow uploads artifacts; it does not create a GitHub Release. macOS
signing/notarization and Windows signing are not configured.

To build only for your current OS locally, see the
[utilities build instructions](utilities/README.md). From the repository root, run:

```sh
npm --prefix utilities install
npm --prefix utilities run build:installers
```

Subscription data is stored locally. Existing Flutter users can export their
subscriptions as CSV and import them into Utilities. The Tauri application
uses a separate database and does not automatically migrate Flutter data.

Utilities is under development; test migration and create backups before
relying on it. Database encryption is not currently provided.
