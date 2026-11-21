#ifndef AppVersion
  #error AppVersion must be supplied by package.ps1
#endif

[Setup]
AppId=com.subscriptiontracker.subscription_tracker
AppName=Subscription Tracker
AppVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\SubscriptionTracker
DefaultGroupName=Subscription Tracker
PrivilegesRequired=lowest
OutputDir=..\build\installers
OutputBaseFilename=SubscriptionTracker-Setup
Compression=lzma2
SolidCompression=yes

[Files]
Source: "..\build\windows\x64\runner\Release\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Subscription Tracker"; Filename: "{app}\subscription_tracker.exe"

[Run]
Filename: "{app}\subscription_tracker.exe"; Description: "Launch Subscription Tracker"; Flags: nowait postinstall skipifsilent
