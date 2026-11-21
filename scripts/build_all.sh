#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

out_dir="$root/build/installers"
include_ios=false
clean=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --out)
      [[ $# -ge 2 ]] || { echo "Missing directory after --out" >&2; exit 2; }
      out_dir="$2"
      shift 2
      ;;
    --include-ios)
      include_ios=true
      shift
      ;;
    --clean)
      clean=true
      shift
      ;;
    -h|--help)
      cat <<'EOF'
Usage: bash scripts/build_all.sh [--out <dir>] [--include-ios] [--clean]

Builds all installers/executables supported by the current host OS and stores
them in <dir> (default: build/installers).

Options:
  --out <dir>     Output directory for built installers
  --include-ios   Also build the signed iOS IPA (macOS with Xcode signing only)
  --clean         Remove existing files in <dir> before building
EOF
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

command -v flutter >/dev/null || { echo "Flutter is required." >&2; exit 1; }

mkdir -p "$root/build/installers" "$out_dir"
if [[ "$clean" == true ]]; then
  rm -f "$out_dir"/subscription-tracker-* "$out_dir"/SubscriptionTracker-Setup.exe
fi

has_android_sdk() {
  [[ -n "${ANDROID_HOME:-}" && -d "${ANDROID_HOME:-}" ]] && return 0
  [[ -n "${ANDROID_SDK_ROOT:-}" && -d "${ANDROID_SDK_ROOT:-}" ]] && return 0
  [[ -d "$HOME/Library/Android/sdk" || -d "$HOME/Android/Sdk" ]] && return 0
  command -v adb >/dev/null 2>&1 && return 0
  return 1
}

built=()
skipped=()

build_target() {
  local target="$1"
  local artifact="$2"
  rm -f "$root/build/installers/$artifact"
  bash "$root/scripts/package.sh" "$target"
  if [[ "$out_dir" != "$root/build/installers" ]]; then
    cp "$root/build/installers/$artifact" "$out_dir/$artifact"
  fi
  built+=("$out_dir/$artifact")
}

host="$(uname -s)"
case "$host" in
  Darwin)
    build_target macos "subscription-tracker-macos.dmg"

    if has_android_sdk; then
      build_target android "subscription-tracker-android-debug.apk"
    else
      skipped+=("android (Android SDK not found)")
    fi

    if [[ "$include_ios" == true ]]; then
      build_target ios "subscription-tracker-ios.ipa"
    else
      skipped+=("ios (pass --include-ios when Apple signing/provisioning is configured)")
    fi

    skipped+=("windows (must be built on Windows using scripts/build_all.bat)")
    skipped+=("linux (must be built on Linux using scripts/build_all.sh)")
    ;;
  Linux)
    if command -v snapcraft >/dev/null 2>&1; then
      build_target linux "subscription-tracker-linux.snap"
    else
      skipped+=("linux (snapcraft not found)")
    fi

    if has_android_sdk; then
      build_target android "subscription-tracker-android-debug.apk"
    else
      skipped+=("android (Android SDK not found)")
    fi

    skipped+=("macos (must be built on macOS)")
    skipped+=("ios (must be built on macOS)")
    skipped+=("windows (must be built on Windows using scripts/build_all.bat)")
    ;;
  *)
    echo "Unsupported host OS for build_all.sh: $host (use scripts/build_all.bat on Windows)" >&2
    exit 2
    ;;
esac

echo ""
echo "=== Build Summary ==="
echo "Output folder: $out_dir"
if [[ ${#built[@]} -gt 0 ]]; then
  echo "Built:"
  for item in "${built[@]}"; do
    echo "  - $item"
  done
fi
if [[ ${#skipped[@]} -gt 0 ]]; then
  echo "Skipped:"
  for item in "${skipped[@]}"; do
    echo "  - $item"
  done
fi
