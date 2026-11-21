# Subscription Tracker Implementation Tasks

This backlog is based on [requirements.txt](./requirements.txt). Flutter,
Riverpod, Drift, and Material UI are in use for the prototype. GoRouter has not
been added. Platform compatibility and the remaining provider/security
decisions still need review before production.

## Status key

- `[ ]` Not started
- `[~]` Partially implemented
- `[x]` Complete
- `BLOCKED` Requires a product or architecture decision

## Current implementation snapshot

- Flutter targets have been scaffolded for all five requested platforms; the
  macOS debug build has been verified.
- The initial UI and local SQLite/Drift subscription CRUD are implemented.
- Schema v2 adds optional subscription usernames, a local display name, and
  seeded/custom categories, preserving legacy category labels during migration.
- The dashboard lists active subscriptions due today through five calendar days
  ahead, using their stored next-payment dates. Packaging scripts are provided;
  platform-specific installation, signing, and distribution still need testing.
- Billing date calculation has focused unit tests.
- The current database is an unencrypted prototype. Do not use it for sensitive
  personal data until DEC-03 is resolved and implemented.
- Authentication, backups, reminders, calendar, imports/exports, and competitor
  data are not implemented.

## Phase 0: Resolve decision gates

Do these before committing to dependencies or implementing the affected
features. Prototype tasks may run in parallel.

- [~] **DEC-01: Confirm Flutter platform feasibility**
  - Verify the proposed Flutter release/build setup supports Windows, macOS,
    Linux, iOS, and Android.
  - Confirm minimum OS versions, required device capabilities, and release
    constraints for all five platforms. The macOS debug build is verified;
    builds for the other targets and OS-version requirements remain open.
  - Flutter is in use as the prototype framework; confirm it for production
    after the platform review.
  - **Unblocks:** APP-01, APP-02, REL-01.

- [ ] **DEC-02: Select authentication provider and offline session policy**
  - Decide the email and social sign-in providers.
  - Define how a previously authenticated user opens and uses the local app
    offline, including behavior when credentials expire or the user signs out.
  - Define account recovery, account deletion, and what authentication data is
    held by the provider.
  - Ensure authentication does not store or synchronize subscription data.
  - **Unblocks:** AUTH-01, AUTH-02, PRIV-01.

- [ ] **DEC-03: Select database and backup encryption policy**
  - Decide whether to use standard SQLite with platform storage protection or
    encrypted SQLite such as SQLCipher.
  - Define backup encryption, password/key recovery, and portability across
    supported platforms.
  - **Unblocks:** DATA-01, BACKUP-01, PRIV-02.

- [ ] **DEC-04: Approve competitor data sources and access method**
  - Identify each source and verify its terms permit the intended retrieval and
    display.
  - Decide refresh frequency, attribution, cache expiry, and offline behavior.
  - Decide whether data will be published through a static HTTPS catalog or
    another narrowly scoped service. Do not send personal subscription data.
  - **Unblocks:** COMP-01, COMP-02.

- [ ] **DEC-05: Confirm calendar integration**
  - Choose offline ICS export, device-calendar integration, or both.
  - Confirm required platform permissions and expected behavior on all targets.
  - **Unblocks:** CAL-01.

- [ ] **DEC-06: Confirm backup and import/export policies**
  - Decide which database data/settings are included in backups and exports.
  - Define restore behavior if local data already exists (replace, merge, or
    user choice) and duplicate handling for imports.
  - Confirm supported import/export formats.
  - **Unblocks:** BACKUP-01, IMPORT-01.

## Phase 1: Foundation

- [~] **APP-01: Create the cross-platform application skeleton**
  - Set up the selected application framework and targets for Windows, macOS,
    Linux, iOS, and Android.
  - Add the initial app shell, navigation, responsive layouts, and
    platform-specific build configurations. The initial shell and target
    scaffolds are created; the macOS debug build passes.
  - **Depends on:** DEC-01.

- [~] **APP-02: Establish application structure and conventions**
  - Separate presentation, domain logic, data access, and platform services.
  - Define dependency injection, error reporting, configuration, and local
    logging conventions.
  - Initial presentation/domain/data separation and Riverpod providers are in
    place. GoRouter and broader error/configuration conventions remain open.
  - **Depends on:** APP-01.

- [ ] **BUILD-01: Add automated builds and quality checks**
  - Configure formatting, static analysis, and tests in CI.
  - Build all five targets where the required CI runners/toolchains are
    available; document platform-specific limitations.
  - **Depends on:** APP-01.

- [~] **UX-01: Define shared design and accessibility baseline**
  - Implement reusable controls, loading/empty/error states, keyboard and
    screen-reader support, and responsive layouts. Initial loading, empty, and
    error states are present; a full accessibility review remains.
  - Set localization foundations without hard-coding user-facing strings.
  - **Depends on:** APP-02.

## Phase 2: Local data and subscription management

- [~] **DATA-01: Implement the local SQLite persistence layer**
  - Add schema migrations and repository interfaces.
  - Persist subscriptions, categories, billing schedules, payment history,
    preferences, and cached competitor catalog data separately. Subscriptions,
    categories, and local display names are implemented, with a tested
    version-1 migration; the remaining entities are not yet implemented.
  - Apply the encryption decision from DEC-03. Current prototype storage is
    unencrypted.
  - Verify there is no remote database or automatic user-data sync. No remote
    database or sync is configured.
  - **Depends on:** APP-02, DEC-03.

- [~] **BILL-01: Implement billing schedule and date calculations**
  - Support weekly, monthly, yearly, custom intervals, trial periods, and
    variable/irregular payments. The date calculator supports weekly, monthly,
    yearly, and custom day/week/month/year intervals; trial and irregular
    payment-history behavior remain.
  - Handle time zones, daylight-saving changes, month boundaries, and manual
    payment-history overrides.
  - Add focused unit tests for interval and date edge cases.
  - **Depends on:** DATA-01.

- [~] **SUB-01: Implement subscription management**
  - Add, view, edit, categorize, pause, cancel, and remove subscriptions.
  - Store provider, amount, currency, schedule, payment-method description,
    notes, and relevant dates. Initial local CRUD and these fields are
    implemented; richer history and workflow coverage remain.
  - **Depends on:** DATA-01, BILL-01, UX-01.

- [~] **REPORT-01: Implement history, upcoming payments, and reports**
  - Show payment history, upcoming payments, spend summaries, and category
    reports from local data. The prototype shows active subscriptions due
    today through five days ahead and a 30-day count based on stored dates;
    history and spending reports remain.
  - Keep reports usable offline and distinguish currencies rather than
    introducing unapproved online conversion.
  - **Depends on:** SUB-01.

## Phase 3: Authentication and offline operation

- [ ] **AUTH-01: Integrate online account authentication**
  - Implement the selected email/social sign-in flows and account recovery.
  - Store only authentication/session material in platform secure storage.
  - Do not send subscription records to the authentication provider.
  - **Depends on:** DEC-02, APP-02.

- [ ] **AUTH-02: Implement authenticated offline use**
  - Allow a previously authenticated user to access local data without a
    network connection according to the agreed session policy.
  - Handle expired sessions and explicit sign-out without silently locking or
    deleting local user data.
  - **Depends on:** AUTH-01, DATA-01, DEC-02.

## Phase 4: Reminders and calendar

- [ ] **NOTIFY-01: Implement on-device reminders**
  - Schedule local reminders for payments and trial endings.
  - Add configurable lead times and notification preferences.
  - Respect OS permissions and document platform background-scheduling limits.
  - Test scheduling, updates, cancellation, time zones, and offline delivery.
  - **Depends on:** SUB-01, BILL-01.

- [ ] **CAL-01: Implement the approved offline calendar workflow**
  - Implement the calendar method selected in DEC-05.
  - Do not add a remote calendar account or network dependency unless separately
    approved.
  - **Depends on:** DEC-05, SUB-01.

## Phase 5: Backup, restore, import, and export

- [ ] **BACKUP-01: Implement user-directed SQLite backup and restore**
  - Use a user-selected file/location; do not directly integrate with cloud
    storage accounts or upload automatically.
  - Create a consistent backup while SQLite is active, including WAL-safe
    handling.
  - Validate integrity before restoring and implement the chosen conflict and
    encryption policies.
  - Test backup/restore across the supported platforms.
  - **Depends on:** DATA-01, DEC-03, DEC-06.

- [ ] **IMPORT-01: Implement bulk import and export**
  - Add documented file formats, import preview, validation, and actionable
    partial-failure reporting.
  - Export local data without network access.
  - Apply the selected format and duplicate-record policies.
  - **Depends on:** DATA-01, DEC-06.

## Phase 6: Competitor data

- [ ] **COMP-01: Build the approved competitor catalog feed**
  - Retrieve only from approved sources using permitted methods.
  - Normalize plan names, prices, currencies, billing periods, source
    attribution, and verification timestamps.
  - Provide a versioned HTTPS catalog; do not collect user subscription data.
  - **Depends on:** DEC-04.

- [ ] **COMP-02: Add competitor catalog retrieval and local caching**
  - Fetch and validate the catalog when online, cache it locally, and display
    source and last-verified information.
  - Keep existing cached information available offline and show when it may be
    stale.
  - **Depends on:** COMP-01, DATA-01.

## Phase 7: Privacy, security, and release

- [ ] **PRIV-01: Implement account privacy workflows**
  - Provide a privacy notice and account deletion process consistent with the
    selected authentication provider and GDPR obligations.
  - Ensure user subscription data remains local unless explicitly exported or
    backed up.
  - **Depends on:** DEC-02, AUTH-01.

- [ ] **PRIV-02: Harden local data and backup security**
  - Apply the selected database and backup encryption policy.
  - Verify credentials and tokens use platform secure storage.
  - Document key/password recovery and security limitations.
  - **Depends on:** DEC-03, DATA-01, BACKUP-01.

- [~] **REL-01: Package and prepare platform releases**
  - Create installable builds for the five confirmed platforms.
  - Set up signing, distribution channels, versioning, and upgrade behavior
    after the platform requirements are decided. Only the macOS debug build
    has been verified; release packaging remains.
  - **Depends on:** APP-01, BUILD-01, DEC-01.

- [~] **QA-01: Run end-to-end acceptance and recovery tests**
  - Verify offline subscription workflows, authentication boundaries,
    reminders, imports/exports, backup/restore, and competitor-data behavior.
    Current verification covers recurrence/date logic, SQLite CRUD, a widget
    smoke test, static analysis, and a macOS debug build.
  - Verify no subscription data is transmitted during authentication or
    competitor catalog retrieval.
  - Run accessibility, platform, and release-build checks.
  - **Depends on:** SUB-01, AUTH-02, NOTIFY-01, BACKUP-01, IMPORT-01,
    COMP-02, PRIV-01, PRIV-02, REL-01.
