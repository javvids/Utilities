@echo off
setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
for %%I in ("%SCRIPT_DIR%..") do set "ROOT_DIR=%%~fI"
cd /d "%ROOT_DIR%"

set "OUT_DIR=%ROOT_DIR%\build\installers"
if not "%~1"=="" set "OUT_DIR=%~1"

where flutter >nul 2>nul
if errorlevel 1 (
    echo Flutter is required on PATH. >&2
    exit /b 1
)

where powershell >nul 2>nul
if errorlevel 1 (
    echo PowerShell is required. >&2
    exit /b 1
)

if not exist "%ROOT_DIR%\build\installers" mkdir "%ROOT_DIR%\build\installers"
if not exist "%OUT_DIR%" mkdir "%OUT_DIR%"

set "WIN_OUT=%ROOT_DIR%\build\installers\SubscriptionTracker-Setup.exe"
if exist "%WIN_OUT%" del /f /q "%WIN_OUT%"

echo Building Windows installer...
powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%package.ps1" -Target windows
if errorlevel 1 (
    echo Windows build failed. >&2
    exit /b 1
)
if /i not "%OUT_DIR%"=="%ROOT_DIR%\build\installers" (
    copy /y "%WIN_OUT%" "%OUT_DIR%\SubscriptionTracker-Setup.exe" >nul
)

set "HAS_ANDROID=0"
if defined ANDROID_HOME if exist "%ANDROID_HOME%" set "HAS_ANDROID=1"
if defined ANDROID_SDK_ROOT if exist "%ANDROID_SDK_ROOT%" set "HAS_ANDROID=1"
if exist "%LOCALAPPDATA%\Android\Sdk" set "HAS_ANDROID=1"

if "%HAS_ANDROID%"=="1" (
    set "APK_OUT=%ROOT_DIR%\build\installers\subscription-tracker-android-debug.apk"
    if exist "!APK_OUT!" del /f /q "!APK_OUT!"
    echo Building Android debug APK...
    powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%package.ps1" -Target android
    if errorlevel 1 (
        echo Android build failed. >&2
        exit /b 1
    )
    if /i not "%OUT_DIR%"=="%ROOT_DIR%\build\installers" (
        copy /y "!APK_OUT!" "%OUT_DIR%\subscription-tracker-android-debug.apk" >nul
    )
) else (
    echo Skipping Android APK: Android SDK not found.
)

echo.
echo === Build Summary ===
echo Output folder: %OUT_DIR%
if exist "%OUT_DIR%\SubscriptionTracker-Setup.exe" echo   - %OUT_DIR%\SubscriptionTracker-Setup.exe
if exist "%OUT_DIR%\subscription-tracker-android-debug.apk" echo   - %OUT_DIR%\subscription-tracker-android-debug.apk
echo Skipped: macOS, iOS, and Linux installers must be built on their respective host OSes.
endlocal
