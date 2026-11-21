param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('windows', 'android')]
    [string]$Target
)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if (-not (Get-Command flutter -ErrorAction SilentlyContinue)) {
    throw 'Flutter is required.'
}
New-Item -ItemType Directory -Force -Path 'build/installers' | Out-Null

if ($Target -eq 'android') {
    $output = 'build/installers/subscription-tracker-android-debug.apk'
    if (Test-Path $output) { throw "Remove or rename existing output: $output" }
    & flutter build apk --debug
    if ($LASTEXITCODE -ne 0) { throw "Flutter Android build failed: $LASTEXITCODE" }
    $apk = 'build/app/outputs/flutter-apk/app-debug.apk'
    if (-not (Test-Path $apk)) { throw "Missing APK: $apk" }
    Copy-Item $apk $output
    Write-Host "Created $output (debug-signed, for testing only)."
    exit 0
}

$iscc = Get-Command ISCC.exe -ErrorAction SilentlyContinue
if (-not $iscc) {
    $defaultIscc = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6/ISCC.exe'
    if (-not (Test-Path $defaultIscc)) { throw 'Inno Setup 6 (ISCC.exe) is required.' }
    $iscc = $defaultIscc
} else {
    $iscc = $iscc.Source
}
$output = 'build/installers/SubscriptionTracker-Setup.exe'
if (Test-Path $output) { throw "Remove or rename existing output: $output" }
$versionLine = Select-String -Path pubspec.yaml -Pattern '^version:\s*([0-9]+\.[0-9]+\.[0-9]+)'
if (-not $versionLine) { throw 'Could not read the app version from pubspec.yaml.' }
$version = $versionLine.Matches[0].Groups[1].Value
& flutter build windows --release
if ($LASTEXITCODE -ne 0) { throw "Flutter Windows build failed: $LASTEXITCODE" }
if (-not (Test-Path 'build/windows/x64/runner/Release/subscription_tracker.exe')) {
    throw 'Missing x64 Windows release bundle.'
}
& $iscc "/DAppVersion=$version" scripts/windows-installer.iss
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed: $LASTEXITCODE" }
if (-not (Test-Path $output)) { throw "Installer not found: $output" }
Write-Host "Created $output (code signing is not handled)."
