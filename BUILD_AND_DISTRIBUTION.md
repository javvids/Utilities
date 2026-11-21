# Building, debugging, and distributing Subscription Tracker

This is a prototype, not a production release: authentication, database
encryption, backup/restore, and other planned features are not implemented.
Do not use it to store sensitive information.

The macOS debug and release builds, packaging script, and DMG recipe were verified on
macOS with Flutter 3.50.1. The other platform recipes have not yet been tested
for this project. A release build is not automatically an installer, nor is it
automatically signed for public distribution.

## Common setup

Install a compatible [Flutter SDK](https://docs.flutter.dev/get-started/install)
and the platform tooling described below. This project was developed with
Flutter 3.50.1 and Dart 3.14; its `pubspec.yaml` requires Dart 3.14 or newer
within the specified SDK range.

Open a terminal in the project root (the directory containing `pubspec.yaml`):

```sh
flutter doctor -v
flutter pub get
flutter test
flutter analyze
```

Resolve the relevant `flutter doctor` issues for the platform you are building.
Run `dart run build_runner build` after changing the Drift database schema or
if generated Dart files are missing.

Use the target operating system to build its desktop app: macOS for macOS,
Windows for Windows, and Linux for Linux. iOS builds require macOS and Xcode;
Android builds can be created on macOS, Windows, or Linux. Use a matching target
architecture and test the actual package on a representative clean machine.

## CI packaging scripts

Run on the matching host from the project root (Flutter and the platform SDKs
must already be installed). All built installers are placed in
`build/installers/` (or a custom directory passed to the `build_all` scripts):

To build all installers supported on the current host OS in one step:

```sh
bash scripts/build_all.sh                 # macOS or Linux host -> build/installers/
bash scripts/build_all.sh --out dist      # custom output folder
bash scripts/build_all.sh --include-ios   # macOS: also build signed IPA
```

```bat
scripts\build_all.bat                     :: Windows host -> build\installers\
scripts\build_all.bat dist                :: custom output folder
```

To build a single target (fails if the output already exists):

```sh
bash scripts/package.sh macos    # macOS host: DMG
bash scripts/package.sh ios      # macOS host: signed/provisioned IPA
bash scripts/package.sh linux    # Linux host: development Snap
bash scripts/package.sh android  # macOS or Linux: debug APK, test only
```

```powershell
.\scripts\package.ps1 windows   # Windows host: x64 Inno Setup installer
.\scripts\package.ps1 android   # Windows host: debug APK, test only
```

The iOS build needs signing and provisioning configured in Xcode. The Windows
script needs Inno Setup 6; the Linux script needs Snapcraft and its configured
build provider. The Snap version in `snap/snapcraft.yaml` must be updated for
each release. macOS notarization and Windows signing are not automated.
Android scripts deliberately produce **debug-signed test APKs**, not release
or Play Store artifacts. Configure production signing separately before a
production Android build. Do not put signing credentials in scripts or source.
These scripts have not yet been verified on Windows, Linux, Android, or iOS.

## Run and debug on macOS

Prerequisites: Flutter, Xcode and its command-line tools. Run the following from
the project root:

```sh
flutter pub get
flutter devices
flutter run -d macos
```

This starts a **debug** build. With the app running, enter `r` in the terminal
for hot reload, `R` for hot restart, and `q` to stop. Hot restart resets
in-memory state; SQLite data remains on the device.

For breakpoints in VS Code:

1. Install the Flutter extension (which also installs Dart support).
2. Open the project folder, select **macOS** as the Flutter device, and open
   `lib/main.dart` or the Dart file you want to debug.
3. Set a breakpoint by clicking the gutter beside a line of Dart code.
4. Choose **Run > Start Debugging** (F5). Use the debug toolbar to continue,
   step, and inspect variables. Native macOS code can instead be debugged in
   Xcode via `macos/Runner.xcworkspace`.

If macOS is not listed as a device, run `flutter doctor -v` and follow its
macOS/Xcode setup guidance. The database is in the app's
application-support directory, which may be inside the macOS app sandbox.
Do not delete that directory as a troubleshooting step without first
preserving any data you want to keep.

## macOS: release app and DMG

On a Mac with Xcode installed:

```sh
flutter pub get
flutter build macos --release
open build/macos/Build/Products/Release/subscription_tracker.app
```

To package the resulting app in a disk image:

```sh
hdiutil create -volname "Subscription Tracker" \
  -srcfolder build/macos/Build/Products/Release/subscription_tracker.app \
  -format UDZO subscription-tracker.dmg
hdiutil verify subscription-tracker.dmg
```

The recipient can open the DMG and drag the app into Applications. The command
creates a new file and fails if the destination already exists; choose a new
filename for another build.

**Public distribution:** this recipe only creates a DMG; it does not establish
Developer ID signing or notarization. Before distributing outside the Mac App
Store, configure a unique bundle ID, sign with a Developer ID Application
certificate, use the hardened runtime, notarize the distributed artifact, and
staple and verify the notarization ticket as appropriate. Gatekeeper can block
an unsigned or unnotarized build. Do not instruct users to disable Gatekeeper.
For App Store distribution, configure the Apple team and bundle ID in
`macos/Runner.xcworkspace`, then use Xcode's Archive and Distribute App flow.
See [Flutter's macOS release guide](https://docs.flutter.dev/deployment/macos)
and [Apple's notarization guide](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution).

## Windows: release bundle and installer

On Windows, install Flutter and **Visual Studio** with the **Desktop
development with C++** workload (VS Code alone is not sufficient). Run in
PowerShell from the project root:

```powershell
flutter pub get
flutter build windows --release
```

The x64 output is normally in `build\windows\x64\runner\Release\`. Run
`subscription_tracker.exe` there to test. Distribute the **entire Release
folder**, including its DLLs and `data` directory, not just the executable.

For a conventional per-user `.exe` installer, install
[Inno Setup 6](https://jrsoftware.org/isinfo.php) and run
`.\scripts\package.ps1 windows`. The script reads the app version from
`pubspec.yaml` and compiles `scripts/windows-installer.iss`. Test
installation, launch, upgrade, and uninstall on a clean Windows machine. This
example is not configured for signing; public distribution should use a
trusted code-signing certificate. SmartScreen may warn about unsigned or
unknown installers. Microsoft Store distribution uses MSIX and has separate
identity and signing requirements; see
[Flutter's Windows release guide](https://docs.flutter.dev/deployment/windows).

## Linux: release bundle and Snap installer

On Linux, install Flutter and the toolchain for your distribution. Flutter
lists `clang`, `cmake`, `ninja-build`, `pkg-config`, `libgtk-3-dev`, and
`libstdc++-12-dev` for Debian-based development systems; see
[Linux setup](https://docs.flutter.dev/platform-integration/linux/setup) for
current prerequisites. Then:

```sh
flutter pub get
flutter build linux --release
```

The bundle is at `build/linux/<architecture>/release/bundle/`. Run its
`subscription_tracker` executable on a compatible Linux system to test.
Keep the complete bundle together. Distribution compatibility depends on
architecture, libc and other system libraries; a release bundle by itself is
not an installer.

For an installable Snap, install Snapcraft and configure an appropriate
Snapcraft build provider as described in
[Flutter's Snap guide](https://docs.flutter.dev/deployment/linux). The
included `snap/snapcraft.yaml` is a starting configuration; run
`bash scripts/package.sh linux`. On a test system with snapd installed:

```sh
sudo snap install ./build/installers/subscription-tracker-linux.snap --dangerous
subscription-tracker
```

`--dangerous` permits installation of a local, unasserted snap, so use it only
for a package you built or trust. This recipe is **untested for this project**:
validate the Snapcraft/Flutter version, desktop launcher and icon, runtime
libraries, app confinement, SQLite persistence, and installation on each
target distribution. Add only the interfaces required by future features.
Publishing to the Snap Store additionally requires an account, a registered
name, and a reviewed release.

## Android: APK and Play Store bundle

Install Flutter, Android Studio, the Android SDK, and the required SDK
components. Accept SDK licenses if prompted by `flutter doctor --android-licenses`.
From the project root:

```sh
flutter pub get
flutter build apk --release
```

The universal APK is normally `build/app/outputs/flutter-apk/app-release.apk`.
It can be installed on a connected device for testing with:

```sh
adb install build/app/outputs/flutter-apk/app-release.apk
```

**Important:** `android/app/build.gradle.kts` currently signs *release* builds
with the **debug key**. This APK is for testing only; it is not configured for
production distribution. Before publishing, choose a unique application ID,
create and securely back up an upload keystore, configure a release signing
configuration, and keep the keystore and passwords out of source control.
Follow [Flutter's Android signing instructions](https://docs.flutter.dev/deployment/android#sign-the-app);
do not ship with the debug key.

After release signing is configured, create a Play Store upload:

```sh
flutter build appbundle --release
```

The AAB is normally `build/app/outputs/bundle/release/app-release.aab`. It is
an upload artifact, not an APK that users install directly. Upload it through
Google Play Console, configure Play App Signing, and use an internal testing
track before release. A Play developer account is required.

## iOS: TestFlight or App Store

Use macOS with Flutter, Xcode, and the required Apple platform tooling.
Distribution through TestFlight or the App Store requires an Apple Developer
Program membership.

1. Run `flutter pub get` from the project root.
2. Open `ios/Runner.xcworkspace` in Xcode. For the **Runner** target, select
   your team under **Signing & Capabilities** and configure an appropriately
   registered, unique bundle identifier and provisioning.
3. Register the app in App Store Connect and check the deployment target,
   version, icons, and required capabilities.
4. Build the App Store archive and IPA:

   ```sh
   flutter build ipa --release
   ```

5. The archive is under `build/ios/archive/` and the IPA under
   `build/ios/ipa/`. Validate and distribute the archive using Xcode Organizer,
   or upload the IPA with Apple's Transporter. Add testers in App Store Connect
   for TestFlight, or submit for App Store review.

An IPA cannot generally be installed on arbitrary iPhones like an Android APK:
ad hoc or development distribution requires the appropriate provisioning
profile and registered devices. See
[Flutter's iOS release guide](https://docs.flutter.dev/deployment/ios) for
signing, alternative export methods, and upload details.

## Before any public release

- Replace template identifiers and icons; agree on versioning and supported OS
  versions. Changing an app identifier can affect access to existing app data.
- Resolve authentication, privacy, encryption, and backup requirements in
  [IMPLEMENTATION_TASKS.md](IMPLEMENTATION_TASKS.md).
- Test install, launch, data persistence, upgrade, and uninstall on each
  supported platform and architecture, including offline use.
- Configure and verify the appropriate signing, notarization, store metadata,
  permissions, and privacy disclosures for each distribution channel.
