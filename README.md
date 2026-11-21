# Subscription Tracker

An installable, local-first subscription tracker. Subscription records are
stored in SQLite in the device's application-support directory; no user-data
synchronization or remote subscription database is configured.

## Current implementation

- Flutter application scaffold for Android, iOS, Windows, macOS, and Linux.
- SQLite persistence through Drift.
- Add, edit, pause, resume, cancel, and remove subscription records.
- Billing interval and next-payment date fields.
- Monthly, weekly, yearly, and custom day/week/month/year interval calculation
  logic.
- A dashboard listing active subscriptions due today through five calendar days
  ahead, based on their stored next-payment dates.
- Optional subscription usernames, default and custom categories with
  subscription drill-down, and a local profile display name.
- A navigation menu and comparison of two locally saved subscriptions.
  Online competitor prices are not yet available.
- Installer scripts for native platform build hosts; signing and distribution
  prerequisites and testing status are described in the build guide.

Authentication, encryption, notifications, calendar access, backup/restore,
import/export, and competitor-price retrieval are not implemented yet.
Resolve the corresponding decisions in [IMPLEMENTATION_TASKS.md](IMPLEMENTATION_TASKS.md)
before enabling those features or using this prototype for sensitive data.

## Development

Requires Flutter and Dart. From the project root:

```sh
flutter pub get
dart run build_runner build
flutter run
```

For macOS debugging and platform-specific packaging, see
[BUILD_AND_DISTRIBUTION.md](BUILD_AND_DISTRIBUTION.md).

Run tests and static analysis with:

```sh
flutter test
flutter analyze
```
