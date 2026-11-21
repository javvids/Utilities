#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

if [[ $# -ne 1 ]]; then
  echo "Usage: bash scripts/package.sh {macos|ios|linux|android}" >&2
  exit 2
fi

target="$1"
host="$(uname -s)"
case "$target:$host" in
  macos:Darwin|ios:Darwin|linux:Linux|android:Darwin|android:Linux) ;;
  macos:*|ios:*|linux:*|android:*)
    echo "Target $target cannot be built on $host with this script." >&2
    exit 2 ;;
  *)
    echo "Unknown target: $target" >&2
    exit 2 ;;
esac
command -v flutter >/dev/null || { echo "Flutter is required." >&2; exit 1; }
mkdir -p build/installers

case "$target" in
  macos)
    command -v hdiutil >/dev/null || { echo "hdiutil is required." >&2; exit 1; }
    output="$root/build/installers/subscription-tracker-macos.dmg"
    [[ ! -e "$output" ]] || { echo "Remove or rename existing output: $output" >&2; exit 1; }
    flutter build macos --release
    app="build/macos/Build/Products/Release/subscription_tracker.app"
    [[ -d "$app" ]] || { echo "Missing app: $app" >&2; exit 1; }
    hdiutil create -volname "Subscription Tracker" -srcfolder "$app" -format UDZO "$output"
    hdiutil verify "$output"
    echo "Created $output (signing and notarization are not handled)."
    ;;
  ios)
    output="$root/build/installers/subscription-tracker-ios.ipa"
    [[ ! -e "$output" ]] || { echo "Remove or rename existing output: $output" >&2; exit 1; }
    flutter build ipa --release
    shopt -s nullglob
    ipas=(build/ios/ipa/*.ipa)
    [[ ${#ipas[@]} -eq 1 ]] || { echo "Expected exactly one IPA in build/ios/ipa; found ${#ipas[@]}." >&2; exit 1; }
    cp "${ipas[0]}" "$output"
    echo "Created $output; distribution requires appropriate Apple provisioning."
    ;;
  linux)
    command -v snapcraft >/dev/null || { echo "Snapcraft and a configured build provider are required." >&2; exit 1; }
    output="$root/build/installers/subscription-tracker-linux.snap"
    [[ ! -e "$output" ]] || { echo "Remove or rename existing output: $output" >&2; exit 1; }
    snapcraft --output "$output"
    [[ -f "$output" ]] || { echo "Snapcraft did not produce $output" >&2; exit 1; }
    echo "Created $output (development-grade snap)."
    ;;
  android)
    output="$root/build/installers/subscription-tracker-android-debug.apk"
    [[ ! -e "$output" ]] || { echo "Remove or rename existing output: $output" >&2; exit 1; }
    flutter build apk --debug
    apk="build/app/outputs/flutter-apk/app-debug.apk"
    [[ -f "$apk" ]] || { echo "Missing APK: $apk" >&2; exit 1; }
    cp "$apk" "$output"
    echo "Created $output (debug-signed, for testing only)."
    ;;
esac
