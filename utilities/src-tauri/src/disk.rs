use serde::Serialize;
use std::ffi::{OsStr, OsString};
use std::fs::{self, Metadata};
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};
use tauri::ipc::Channel;
use walkdir::WalkDir;

#[derive(Serialize)]
pub(crate) struct DiskEntry {
  name: String,
  path: String,
  protected_reason: Option<String>,
  browsable: bool,
  hidden: bool,
  file_size: Option<u64>,
  size_on_expand: bool,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub(crate) struct DiskSize {
  bytes: u64,
  incomplete_reason: Option<String>,
}

fn is_hidden(name: &OsStr, metadata: &Metadata) -> bool {
  if name.to_string_lossy().starts_with('.') {
    return true;
  }
  #[cfg(windows)]
  {
    use std::os::windows::fs::MetadataExt;
    metadata.file_attributes() & 0x2 != 0
  }
  #[cfg(target_os = "macos")]
  {
    use std::os::macos::fs::MetadataExt;
    metadata.st_flags() & 0x8000 != 0
  }
  #[cfg(not(any(windows, target_os = "macos")))]
  {
    let _ = metadata;
    false
  }
}

fn is_link(metadata: &Metadata) -> bool {
  #[cfg(windows)]
  {
    use std::os::windows::fs::MetadataExt;
    metadata.file_attributes() & 0x400 != 0
  }
  #[cfg(not(windows))]
  {
    metadata.file_type().is_symlink()
  }
}

fn checked_directory(path: &Path) -> Result<PathBuf, String> {
  if !path.is_absolute() || path.components().any(|part| matches!(part, Component::ParentDir)) {
    return Err("An absolute path without parent traversal is required.".into());
  }
  let mut current = PathBuf::new();
  for part in path.components() {
    current.push(part.as_os_str());
    if matches!(part, Component::Prefix(_)) {
      continue;
    }
    let metadata = fs::symlink_metadata(&current)
      .map_err(|error| format!("Cannot inspect {}: {error}", current.display()))?;
    if is_link(&metadata) {
      return Err(format!("Links and junctions are not supported: {}", current.display()));
    }
  }
  if !fs::metadata(path).map_err(|error| error.to_string())?.is_dir() {
    return Err("The selected path is not a directory.".into());
  }
  fs::canonicalize(path).map_err(|error| format!("Cannot resolve {}: {error}", path.display()))
}

fn home_directory() -> Result<PathBuf, String> {
  #[cfg(windows)]
  let home = std::env::var_os("USERPROFILE");
  #[cfg(not(windows))]
  let home = std::env::var_os("HOME");
  let home = home.ok_or("Cannot determine the current user's home directory.")?;
  checked_directory(Path::new(&home))
}

fn validate_deletion(path: &Path, home: &Path) -> Result<PathBuf, String> {
  let target = checked_directory(path)?;
  let relative = target.strip_prefix(home)
    .map_err(|_| "Only folders inside your home directory can be deleted.")?;
  let components: Vec<_> = relative.components().collect();
  if components.is_empty() || home.parent().is_none() {
    return Err("The home directory and filesystem roots are protected.".into());
  }
  let home_metadata = fs::metadata(home).map_err(|error| error.to_string())?;
  let target_metadata = fs::metadata(&target).map_err(|error| error.to_string())?;
  if !same_device(&home_metadata, &target_metadata) {
    return Err("Folders on mounted filesystems are protected.".into());
  }
  let mut current = home.to_path_buf();
  for component in &components {
    current.push(component.as_os_str());
    let metadata = fs::symlink_metadata(&current).map_err(|error| error.to_string())?;
    if is_hidden(component.as_os_str(), &metadata) {
      return Err("Hidden folders are protected.".into());
    }
  }
  let first = components[0].as_os_str().to_string_lossy().to_lowercase();
  if matches!(first.as_str(), "library" | "appdata" | "applications") {
    return Err("Application and system folders are protected.".into());
  }
  if components.len() == 1 && matches!(
    first.as_str(),
    "desktop" | "documents" | "downloads" | "movies" | "music" | "pictures"
      | "public" | "onedrive" | "contacts" | "favorites" | "links"
      | "saved games" | "searches" | "templates"
  ) {
    return Err("This standard home folder is protected.".into());
  }
  Ok(target)
}

#[cfg(unix)]
fn same_device(first: &Metadata, second: &Metadata) -> bool {
  use std::os::unix::fs::MetadataExt;
  first.dev() == second.dev()
}

#[cfg(not(unix))]
fn same_device(_: &Metadata, _: &Metadata) -> bool {
  true
}

fn entry(path: PathBuf, home: &Result<PathBuf, String>) -> Result<DiskEntry, String> {
  let metadata = fs::symlink_metadata(&path).map_err(|error| error.to_string())?;
  let browsable = metadata.is_dir() && !is_link(&metadata);
  let hidden = path.file_name().is_some_and(|name| is_hidden(name, &metadata));
  let file_size = (metadata.is_file() && !is_link(&metadata)).then_some(metadata.len());
  let name = path.file_name()
    .map(|name| name.to_string_lossy().into_owned())
    .unwrap_or_else(|| path.display().to_string());
  let path_string = path.to_str().ok_or("A folder path is not valid Unicode.")?.to_owned();
  let protected_reason = if file_size.is_some() {
    Some("File deletion is not supported.".into())
  } else if hidden && browsable {
    Some("Hidden folders are protected.".into())
  } else {
    match home {
      Ok(home) => validate_deletion(&path, home).err(),
      Err(error) => Some(error.clone()),
    }
  };
  Ok(DiskEntry { name, path: path_string, protected_reason, browsable, hidden, file_size, size_on_expand: false })
}

fn list_roots() -> Result<Vec<DiskEntry>, String> {
  let home = home_directory();
  #[cfg(windows)]
  let roots: Vec<PathBuf> = ('A'..='Z')
    .map(|letter| PathBuf::from(format!("{letter}:\\")))
    .filter(|path| path.exists())
    .collect();
  #[cfg(not(windows))]
  let roots = vec![PathBuf::from("/")];
  let result: Vec<DiskEntry> = roots.into_iter().map(|path| entry(path, &home)).collect::<Result<_, _>>()?;
  #[cfg(target_os = "macos")]
  let result = {
    let mut result = result;
    add_macos_shortcuts(&mut result, &home, Path::new("/Volumes"))?;
    result
  };
  Ok(result)
}

#[cfg(target_os = "macos")]
fn add_macos_shortcuts(
  roots: &mut Vec<DiskEntry>,
  home: &Result<PathBuf, String>,
  volumes: &Path,
) -> Result<(), String> {
  let mut add = |path: PathBuf, name: &str| -> Result<(), String> {
    if path.try_exists().map_err(|error| format!("Cannot inspect {}: {error}", path.display()))? {
      let mut shortcut = entry(path, home)?;
      shortcut.name = name.into();
      shortcut.hidden = false;
      shortcut.size_on_expand = true;
      roots.push(shortcut);
    }
    Ok(())
  };
  add(volumes.to_path_buf(), "Mounted volumes")?;
  if let Ok(home_path) = home {
    add(home_path.join("Library/Mobile Documents/com~apple~CloudDocs"), "iCloud Drive")?;
  }
  Ok(())
}

fn list_children(path: &Path) -> Result<Vec<DiskEntry>, String> {
  checked_directory(path)?;
  let home = home_directory();
  let mut result = Vec::new();
  for item in fs::read_dir(path).map_err(|error| format!("Cannot read {}: {error}", path.display()))? {
    let item = item.map_err(|error| error.to_string())?;
    let metadata = fs::symlink_metadata(item.path()).map_err(|error| error.to_string())?;
    if metadata.is_dir() || is_link(&metadata) || (metadata.is_file() && is_hidden(&item.file_name(), &metadata)) {
      result.push(entry(item.path(), &home)?);
    }
  }
  result.sort_by_key(|item| item.name.to_lowercase());
  Ok(result)
}

fn folder_open_command(path: &Path) -> Command {
  #[cfg(target_os = "macos")]
  let mut command = {
    let mut command = Command::new("/usr/bin/open");
    command.args(["-a", "Finder"]);
    command
  };
  #[cfg(windows)]
  let mut command = Command::new("explorer.exe");
  #[cfg(not(any(windows, target_os = "macos")))]
  let mut command = Command::new("xdg-open");
  command.arg(path);
  command
}

fn open_folder(path: &Path) -> Result<(), String> {
  let path = checked_directory(path)?;
  #[cfg(windows)]
  {
    folder_open_command(&path).spawn().map_err(|error| format!("Cannot open the folder: {error}"))?;
  }
  #[cfg(not(windows))]
  {
    let output = folder_open_command(&path).output().map_err(|error| format!("Cannot open the folder: {error}"))?;
    if !output.status.success() {
      return Err(format!("Cannot open the folder ({}): {}", output.status, String::from_utf8_lossy(&output.stderr).trim()));
    }
  }
  Ok(())
}

#[cfg(test)]
fn calculate_size(path: &Path) -> Result<DiskSize, String> {
  calculate_size_with_limit(path, None)
}

#[cfg(test)]
fn calculate_size_with_limit(path: &Path, limit: Option<usize>) -> Result<DiskSize, String> {
  scan_size(path, limit, None, |_| Ok(()))
}

fn scan_size(
  path: &Path,
  limit: Option<usize>,
  time_limit: Option<Duration>,
  mut progress: impl FnMut(u64) -> Result<(), String>,
) -> Result<DiskSize, String> {
  let root = checked_directory(path)?;
  let root_metadata = fs::symlink_metadata(&root).map_err(|error| error.to_string())?;
  fs::read_dir(&root).map_err(|error| format!("Cannot read {}: {error}", root.display()))?;
  let mut entries = WalkDir::new(&root).follow_links(false).max_open(16).into_iter();
  let started = Instant::now();
  let mut last_update = started;
  let mut total = 0u64;
  let mut visited = 0usize;
  let mut inaccessible = false;
  let mut limited = false;
  let mut mounted = false;
  let mut timed_out = false;
  progress(0)?;
  while let Some(item) = entries.next() {
    if time_limit.is_some_and(|limit| started.elapsed() >= limit) {
      timed_out = true;
      break;
    }
    if last_update.elapsed() >= Duration::from_millis(250) {
      progress(total)?;
      last_update = Instant::now();
    }
    let item = match item {
      Ok(item) => item,
      Err(_) => {
        inaccessible = true;
        continue;
      }
    };
    if item.depth() == 0 {
      continue;
    }
    visited += 1;
    if limit.is_some_and(|limit| visited > limit) {
      limited = true;
      break;
    }
    let metadata = match fs::symlink_metadata(item.path()) {
      Ok(metadata) => metadata,
      Err(_) => {
        if item.file_type().is_dir() {
          entries.skip_current_dir();
        }
        inaccessible = true;
        continue;
      }
    };
    if is_link(&metadata) {
      if item.file_type().is_dir() {
        entries.skip_current_dir();
      }
      continue;
    }
    if !same_device(&root_metadata, &metadata) {
      if metadata.is_dir() {
        entries.skip_current_dir();
      }
      mounted = true;
      continue;
    }
    if metadata.is_file() {
      total = total.checked_add(metadata.len()).ok_or("Folder size exceeds the supported range.")?;
    }
  }
  let mut reasons = Vec::new();
  if inaccessible { reasons.push("Some entries could not be read.".to_string()); }
  if limited { reasons.push(format!("The {}-entry scan limit was reached.", limit.unwrap_or_default())); }
  if mounted { reasons.push("Mounted filesystems were excluded.".to_string()); }
  if timed_out { reasons.push("The automatic scan stopped early. Use Reload to scan fully.".to_string()); }
  let incomplete_reason = (!reasons.is_empty()).then(|| reasons.join(" "));
  Ok(DiskSize { bytes: total, incomplete_reason })
}

fn delete_folder(path: &Path, home: &Path) -> Result<(), String> {
  let target = validate_deletion(path, home)?;
  let home_handle = open_absolute_directory_nofollow(home)?;
  let relative = target.strip_prefix(home).map_err(|_| "The folder is outside your home directory.")?;
  let home_metadata = home_handle.metadata().map_err(|error| error.to_string())?;
  let (parent, name, directory) = open_target_folder(home_handle, relative, &home_metadata)?;
  let mut count = 0;
  let plan = inspect_folder(&directory, &home_metadata, &mut count)?;
  remove_planned_folder(parent, &name, directory, &home_metadata, &plan)
    .map_err(|error| format!("Could not delete {}; it may have been partially removed: {error}", target.display()))
}

fn open_absolute_directory_nofollow(path: &Path) -> Result<fs::File, String> {
  if !path.is_absolute() {
    return Err("An absolute home directory is required.".into());
  }
  let root = path.ancestors().last().ok_or("The home directory has no filesystem root.")?;
  let mut directory = cap_std::fs::Dir::open_ambient_dir(root, cap_std::ambient_authority())
    .map_err(|error| format!("Cannot open the filesystem root: {error}"))?
    .into_std_file();
  let relative = path.strip_prefix(root).map_err(|error| error.to_string())?;
  for component in relative.components() {
    if !matches!(component, Component::Normal(_)) {
      return Err("The home directory contains an invalid component.".into());
    }
    directory = cap_primitives::fs::open_dir_nofollow(&directory, Path::new(component.as_os_str()))
      .map_err(|error| format!("The home directory changed or cannot be opened: {error}"))?;
    if is_link(&directory.metadata().map_err(|error| error.to_string())?) {
      return Err("Links and junctions in the home path are protected.".into());
    }
  }
  Ok(directory)
}

fn open_target_folder(
  mut parent: fs::File,
  relative: &Path,
  home_metadata: &Metadata,
) -> Result<(fs::File, OsString, fs::File), String> {
  let components: Vec<_> = relative.components().collect();
  let (leaf, ancestors) = components.split_last().ok_or("The home directory is protected.")?;
  if !matches!(leaf, Component::Normal(_)) {
    return Err("The selected folder is protected.".into());
  }
  for component in ancestors {
    if !matches!(component, Component::Normal(_)) {
      return Err("The selected folder is protected.".into());
    }
    let child = cap_primitives::fs::open_dir_nofollow(&parent, Path::new(component.as_os_str()))
      .map_err(|error| format!("The folder path changed or cannot be opened: {error}"))?;
    let metadata = child.metadata().map_err(|error| error.to_string())?;
    if is_hidden(component.as_os_str(), &metadata) {
      return Err("Hidden folders are protected.".into());
    }
    if is_link(&metadata) || !same_device(home_metadata, &metadata) {
      return Err("Links, junctions and mounted filesystems are protected.".into());
    }
    parent = child;
  }
  let child = cap_primitives::fs::open_dir_nofollow(&parent, Path::new(leaf.as_os_str()))
    .map_err(|error| format!("The folder changed or cannot be opened: {error}"))?;
  let metadata = child.metadata().map_err(|error| error.to_string())?;
  if is_hidden(leaf.as_os_str(), &metadata) {
    return Err("Hidden folders are protected.".into());
  }
  if is_link(&metadata) || !same_device(home_metadata, &metadata) {
    return Err("Links, junctions and mounted filesystems are protected.".into());
  }
  Ok((parent, leaf.as_os_str().to_os_string(), child))
}

#[derive(Debug, PartialEq, Eq)]
struct Fingerprint {
  directory: bool,
  size: u64,
  #[cfg(unix)]
  device: u64,
  #[cfg(unix)]
  inode: u64,
  #[cfg(unix)]
  modified: (i64, i64),
  #[cfg(unix)]
  changed: (i64, i64),
  #[cfg(windows)]
  attributes: u32,
  #[cfg(windows)]
  created: u64,
  #[cfg(windows)]
  modified: u64,
}

fn fingerprint(metadata: &cap_primitives::fs::Metadata) -> Fingerprint {
  use cap_primitives::fs::MetadataExt;
  Fingerprint {
    directory: metadata.is_dir(),
    size: metadata.len(),
    #[cfg(unix)]
    device: metadata.dev(),
    #[cfg(unix)]
    inode: metadata.ino(),
    #[cfg(unix)]
    modified: (metadata.mtime(), metadata.mtime_nsec()),
    #[cfg(unix)]
    changed: (metadata.ctime(), metadata.ctime_nsec()),
    #[cfg(windows)]
    attributes: metadata.file_attributes(),
    #[cfg(windows)]
    created: metadata.creation_time(),
    #[cfg(windows)]
    modified: metadata.last_write_time(),
  }
}

fn protected_entry(metadata: &cap_primitives::fs::Metadata, home: &Metadata) -> bool {
  #[cfg(unix)]
  {
    use cap_primitives::fs::MetadataExt as CapMetadataExt;
    use std::os::unix::fs::MetadataExt as StdMetadataExt;
    metadata.is_symlink() || CapMetadataExt::dev(metadata) != StdMetadataExt::dev(home)
  }
  #[cfg(windows)]
  {
    use cap_primitives::fs::MetadataExt;
    let _ = home;
    metadata.file_attributes() & 0x400 != 0
  }
}

struct FolderPlan {
  fingerprint: Fingerprint,
  entries: Vec<PlannedEntry>,
}

struct PlannedEntry {
  name: OsString,
  fingerprint: Fingerprint,
  children: Option<FolderPlan>,
}

fn inspect_folder(directory: &fs::File, home: &Metadata, count: &mut usize) -> Result<FolderPlan, String> {
  inspect_folder_with_limit(directory, home, count, 100_000)
}

fn inspect_folder_with_limit(
  directory: &fs::File,
  home: &Metadata,
  count: &mut usize,
  limit: usize,
) -> Result<FolderPlan, String> {
  let before = cap_primitives::fs::Metadata::from_file(directory).map_err(|error| error.to_string())?;
  if protected_entry(&before, home) {
    return Err("Links, junctions and mounted filesystems are protected.".into());
  }
  let view = cap_std::fs::Dir::from_std_file(directory.try_clone().map_err(|error| error.to_string())?);
  let mut entries = Vec::new();
  for item in view.entries().map_err(|error| error.to_string())? {
    let item = item.map_err(|error| error.to_string())?;
    *count += 1;
    if *count > limit {
      return Err(format!("Folder exceeds the {limit}-entry deletion inspection limit."));
    }
    let name = item.file_name();
    let metadata = view.symlink_metadata(&name).map_err(|error| error.to_string())?;
    if protected_entry(&metadata, home) {
      return Err(format!("A link, junction or mounted filesystem is protected: {}", name.to_string_lossy()));
    }
    let expected = fingerprint(&metadata);
    let children = if metadata.is_dir() {
      if name.to_string_lossy().starts_with('.') {
        return Err(format!("Hidden folders are protected: {}", name.to_string_lossy()));
      }
      let child = cap_primitives::fs::open_dir_nofollow(directory, Path::new(&name))
        .map_err(|error| format!("The folder changed or cannot be opened: {error}"))?;
      let child_metadata = child.metadata().map_err(|error| error.to_string())?;
      if is_hidden(&name, &child_metadata) {
        return Err(format!("Hidden folders are protected: {}", name.to_string_lossy()));
      }
      if is_link(&child_metadata) || !same_device(home, &child_metadata) {
        return Err("Links, junctions and mounted filesystems are protected.".into());
      }
      let plan = inspect_folder_with_limit(&child, home, count, limit)?;
      if plan.fingerprint != expected {
        return Err("The folder changed during inspection.".into());
      }
      Some(plan)
    } else if metadata.is_file() {
      None
    } else {
      return Err(format!("Unsupported file type: {}", name.to_string_lossy()));
    };
    entries.push(PlannedEntry { name, fingerprint: expected, children });
  }
  let after = cap_primitives::fs::Metadata::from_file(directory).map_err(|error| error.to_string())?;
  let before = fingerprint(&before);
  if fingerprint(&after) != before {
    return Err("The folder changed during inspection.".into());
  }
  Ok(FolderPlan { fingerprint: before, entries })
}

fn remove_planned_folder(
  parent: fs::File,
  name: &std::ffi::OsStr,
  directory: fs::File,
  home: &Metadata,
  plan: &FolderPlan,
) -> Result<(), String> {
  let parent_view = cap_std::fs::Dir::from_std_file(parent.try_clone().map_err(|error| error.to_string())?);
  let current = parent_view.symlink_metadata(name).map_err(|error| error.to_string())?;
  let opened = cap_primitives::fs::Metadata::from_file(&directory).map_err(|error| error.to_string())?;
  if protected_entry(&current, home) || fingerprint(&current) != plan.fingerprint || fingerprint(&opened) != plan.fingerprint {
    return Err("The selected folder changed after inspection.".into());
  }
  let view = cap_std::fs::Dir::from_std_file(directory.try_clone().map_err(|error| error.to_string())?);
  for item in &plan.entries {
    let current = view.symlink_metadata(&item.name).map_err(|error| error.to_string())?;
    if protected_entry(&current, home) || fingerprint(&current) != item.fingerprint {
      return Err(format!("An entry changed after inspection: {}", item.name.to_string_lossy()));
    }
    if let Some(children) = &item.children {
      let child = cap_primitives::fs::open_dir_nofollow(&directory, Path::new(&item.name))
        .map_err(|error| format!("A folder changed or cannot be opened: {error}"))?;
      let metadata = child.metadata().map_err(|error| error.to_string())?;
      if is_link(&metadata) || !same_device(home, &metadata) {
        return Err("Links, junctions and mounted filesystems are protected.".into());
      }
      remove_planned_folder(
        directory.try_clone().map_err(|error| error.to_string())?,
        &item.name,
        child,
        home,
        children,
      )?;
    } else {
      cap_primitives::fs::remove_file(&directory, Path::new(&item.name))
        .map_err(|error| error.to_string())?;
    }
  }
  drop(view);
  drop(directory);
  cap_primitives::fs::remove_dir(&parent, Path::new(name)).map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) async fn disk_roots() -> Result<Vec<DiskEntry>, String> {
  tauri::async_runtime::spawn_blocking(list_roots).await.map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn disk_children(path: String) -> Result<Vec<DiskEntry>, String> {
  tauri::async_runtime::spawn_blocking(move || list_children(Path::new(&path)))
    .await.map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn disk_size(path: String, full: bool, on_progress: Channel<u64>) -> Result<DiskSize, String> {
  tauri::async_runtime::spawn_blocking(move || {
    let time_limit = if full { None } else { Some(Duration::from_secs(2)) };
    scan_size(Path::new(&path), None, time_limit, |bytes| {
      on_progress.send(bytes).map_err(|error| format!("Could not report scan progress: {error}"))
    })
  })
    .await.map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn disk_open_folder(path: String) -> Result<(), String> {
  tauri::async_runtime::spawn_blocking(move || open_folder(Path::new(&path)))
    .await.map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn disk_delete_folder(path: String) -> Result<(), String> {
  tauri::async_runtime::spawn_blocking(move || {
    let home = home_directory()?;
    delete_folder(Path::new(&path), &home)
  }).await.map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
  use super::*;
  use std::sync::atomic::{AtomicU64, Ordering};

  static NEXT_ID: AtomicU64 = AtomicU64::new(0);

  struct Fixture(PathBuf);

  impl Fixture {
    fn new() -> Self {
      let temp = fs::canonicalize(std::env::temp_dir()).unwrap();
      let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
      let path = temp.join(format!("utilities-disk-test-{}-{id}", std::process::id()));
      fs::create_dir(&path).unwrap();
      Self(path)
    }
  }

  impl Drop for Fixture {
    fn drop(&mut self) {
      fs::remove_dir_all(&self.0).unwrap();
    }
  }

  #[test]
  fn protects_roots_home_standard_hidden_and_external_folders() {
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let outside = fixture.0.join("outside");
    for path in [&home, &outside, &home.join("Documents"), &home.join("Library"), &home.join(".ssh")] {
      fs::create_dir_all(path).unwrap();
    }
    assert!(validate_deletion(&home, &home).is_err());
    assert!(validate_deletion(&outside, &home).is_err());
    assert!(validate_deletion(Path::new("/"), &home).is_err());
    assert!(validate_deletion(&home.join("Documents"), &home).is_err());
    assert!(validate_deletion(&home.join("Library"), &home).is_err());
    assert!(validate_deletion(&home.join(".ssh"), &home).is_err());
    assert!(validate_deletion(&home.join("Documents/../Library"), &home).is_err());
  }

  #[test]
  fn lists_directories_calculates_sizes_and_deletes_eligible_folder() {
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let folder = home.join("Documents/project");
    fs::create_dir_all(folder.join("nested")).unwrap();
    fs::write(folder.join("one"), b"12345").unwrap();
    fs::write(folder.join("nested/two"), b"123").unwrap();
    let children = list_children(&home.join("Documents")).unwrap();
    assert_eq!(children.len(), 1);
    assert_eq!(children[0].name, "project");
    assert_eq!(calculate_size(&folder).unwrap(), DiskSize { bytes: 8, incomplete_reason: None });
    delete_folder(&folder, &home).unwrap();
    assert!(!folder.exists());
    assert!(home.join("Documents").exists());
  }

  #[cfg(unix)]
  #[test]
  fn refuses_symlinks_and_folders_containing_symlinks() {
    use std::os::unix::fs::symlink;
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let outside = fixture.0.join("outside");
    let folder = home.join("project");
    fs::create_dir_all(&folder).unwrap();
    fs::create_dir_all(&outside).unwrap();
    fs::write(outside.join("keep"), b"keep").unwrap();
    fs::write(folder.join("local"), b"123").unwrap();
    symlink(&outside, folder.join("link")).unwrap();
    assert_eq!(calculate_size(&folder).unwrap(), DiskSize { bytes: 3, incomplete_reason: None });
    assert!(validate_deletion(&folder.join("link"), &home).is_err());
    assert!(delete_folder(&folder, &home).is_err());
    assert!(outside.join("keep").exists());
    assert_eq!(fs::read(folder.join("local")).unwrap(), b"123");
    assert!(folder.exists());
  }

  #[cfg(unix)]
  #[test]
  fn deletion_rejects_a_replaced_parent_pointing_outside() {
    use std::os::unix::fs::symlink;
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let outside = fixture.0.join("outside");
    fs::create_dir_all(&home).unwrap();
    fs::create_dir_all(outside.join("protected")).unwrap();
    fs::write(outside.join("protected/keep"), b"keep").unwrap();
    let home_handle = cap_std::fs::Dir::open_ambient_dir(&home, cap_std::ambient_authority()).unwrap().into_std_file();
    let home_metadata = home_handle.metadata().unwrap();
    symlink(&outside, home.join("replaced")).unwrap();
    assert!(open_target_folder(home_handle, Path::new("replaced/protected"), &home_metadata).is_err());
    assert!(outside.join("protected/keep").exists());
  }

  #[cfg(unix)]
  #[test]
  fn deletion_rejects_a_parent_replaced_with_a_link_to_protected_home_data() {
    use std::os::unix::fs::symlink;
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let protected = home.join("Library");
    fs::create_dir_all(protected.join("protected")).unwrap();
    fs::write(protected.join("protected/keep"), b"keep").unwrap();
    let home_handle = open_absolute_directory_nofollow(&home).unwrap();
    let home_metadata = home_handle.metadata().unwrap();
    symlink(&protected, home.join("replaced")).unwrap();
    assert!(open_target_folder(home_handle, Path::new("replaced/protected"), &home_metadata).is_err());
    assert!(protected.join("protected/keep").exists());
  }

  #[test]
  fn deletion_refuses_folder_populated_after_validation() {
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let folder = home.join("project");
    fs::create_dir_all(&folder).unwrap();
    let validated = validate_deletion(&folder, &home).unwrap();
    let home_handle = open_absolute_directory_nofollow(&home).unwrap();
    let home_metadata = home_handle.metadata().unwrap();
    let (parent, name, directory) = open_target_folder(
      home_handle, validated.strip_prefix(&home).unwrap(), &home_metadata,
    ).unwrap();
    let plan = inspect_folder(&directory, &home_metadata, &mut 0).unwrap();
    fs::write(folder.join("new"), b"keep").unwrap();
    assert!(remove_planned_folder(parent, &name, directory, &home_metadata, &plan).is_err());
    assert_eq!(fs::read(folder.join("new")).unwrap(), b"keep");
  }

  #[cfg(unix)]
  #[test]
  fn deletion_refuses_a_directory_replaced_by_a_link_after_inspection() {
    use std::os::unix::fs::symlink;
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let folder = home.join("project");
    let outside = fixture.0.join("outside");
    fs::create_dir_all(folder.join("child")).unwrap();
    fs::create_dir_all(&outside).unwrap();
    fs::write(outside.join("keep"), b"keep").unwrap();
    let home_handle = open_absolute_directory_nofollow(&home).unwrap();
    let home_metadata = home_handle.metadata().unwrap();
    let (parent, name, directory) = open_target_folder(home_handle, Path::new("project"), &home_metadata).unwrap();
    let plan = inspect_folder(&directory, &home_metadata, &mut 0).unwrap();
    fs::rename(folder.join("child"), folder.join("saved")).unwrap();
    symlink(&outside, folder.join("child")).unwrap();
    assert!(remove_planned_folder(parent, &name, directory, &home_metadata, &plan).is_err());
    assert_eq!(fs::read(outside.join("keep")).unwrap(), b"keep");
    assert!(folder.join("saved").exists());
  }

  #[cfg(unix)]
  #[test]
  fn deletion_refuses_a_nested_link_added_after_inspection() {
    use std::os::unix::fs::symlink;
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let folder = home.join("project");
    let outside = fixture.0.join("outside");
    fs::create_dir_all(folder.join("child")).unwrap();
    fs::create_dir_all(&outside).unwrap();
    fs::write(outside.join("keep"), b"keep").unwrap();
    let home_handle = open_absolute_directory_nofollow(&home).unwrap();
    let home_metadata = home_handle.metadata().unwrap();
    let (parent, name, directory) = open_target_folder(home_handle, Path::new("project"), &home_metadata).unwrap();
    let plan = inspect_folder(&directory, &home_metadata, &mut 0).unwrap();
    symlink(&outside, folder.join("child/link")).unwrap();
    assert!(remove_planned_folder(parent, &name, directory, &home_metadata, &plan).is_err());
    assert_eq!(fs::read(outside.join("keep")).unwrap(), b"keep");
    assert!(folder.join("child/link").is_symlink());
  }

  #[test]
  fn refuses_folders_containing_hidden_directories() {
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let folder = home.join("project");
    fs::create_dir_all(folder.join(".git")).unwrap();
    assert!(delete_folder(&folder, &home).is_err());
    assert!(folder.exists());
  }

  #[test]
  fn lists_hidden_files_and_folders_without_adding_ordinary_files() {
    let fixture = Fixture::new();
    fs::create_dir(fixture.0.join("visible")).unwrap();
    fs::create_dir(fixture.0.join(".hidden")).unwrap();
    fs::write(fixture.0.join(".secret"), b"abc").unwrap();
    fs::write(fixture.0.join("ordinary"), b"test").unwrap();
    let entries = list_children(&fixture.0).unwrap();
    assert_eq!(entries.len(), 3);
    let hidden_folder = entries.iter().find(|entry| entry.name == ".hidden").unwrap();
    assert!(hidden_folder.hidden && hidden_folder.browsable);
    assert!(hidden_folder.protected_reason.is_some());
    let hidden_file = entries.iter().find(|entry| entry.name == ".secret").unwrap();
    assert!(hidden_file.hidden && !hidden_file.browsable);
    assert_eq!(hidden_file.file_size, Some(3));
    assert!(hidden_file.protected_reason.is_some());
    assert!(!entries.iter().find(|entry| entry.name == "visible").unwrap().hidden);
  }

  #[cfg(target_os = "macos")]
  #[test]
  fn protects_macos_hidden_flagged_folders() {
    let fixture = Fixture::new();
    let parent = fixture.0.join("parent");
    let folder = parent.join("flagged");
    let file = parent.join("flagged-file");
    fs::create_dir_all(folder.join("child")).unwrap();
    fs::write(&file, b"abc").unwrap();
    assert!(std::process::Command::new("chflags").arg("hidden").arg(&folder).status().unwrap().success());
    assert!(std::process::Command::new("chflags").arg("hidden").arg(&file).status().unwrap().success());
    let entries = list_children(&parent).unwrap();
    assert!(entries.iter().find(|entry| entry.name == "flagged").unwrap().hidden);
    let file_entry = entries.iter().find(|entry| entry.name == "flagged-file").unwrap();
    assert!(file_entry.hidden);
    assert_eq!(file_entry.file_size, Some(3));
    assert!(validate_deletion(&folder, &fixture.0).is_err());
    assert!(validate_deletion(&folder.join("child"), &fixture.0).is_err());
    assert!(delete_folder(&folder, &fixture.0).is_err());
    assert!(delete_folder(&parent, &fixture.0).is_err());
  }

  #[cfg(windows)]
  #[test]
  fn protects_windows_hidden_flagged_folders() {
    let fixture = Fixture::new();
    let parent = fixture.0.join("parent");
    let folder = parent.join("flagged");
    let file = parent.join("flagged-file");
    fs::create_dir_all(folder.join("child")).unwrap();
    fs::write(&file, b"abc").unwrap();
    assert!(std::process::Command::new("attrib").arg("+h").arg(&folder).status().unwrap().success());
    assert!(std::process::Command::new("attrib").arg("+h").arg(&file).status().unwrap().success());
    let entries = list_children(&parent).unwrap();
    assert!(entries.iter().find(|entry| entry.name == "flagged").unwrap().hidden);
    let file_entry = entries.iter().find(|entry| entry.name == "flagged-file").unwrap();
    assert!(file_entry.hidden);
    assert_eq!(file_entry.file_size, Some(3));
    assert!(validate_deletion(&folder, &fixture.0).is_err());
    assert!(validate_deletion(&folder.join("child"), &fixture.0).is_err());
    assert!(delete_folder(&folder, &fixture.0).is_err());
    assert!(delete_folder(&parent, &fixture.0).is_err());
  }

  #[test]
  fn size_scan_returns_a_partial_result_when_entry_limit_is_exceeded() {
    let fixture = Fixture::new();
    fs::write(fixture.0.join("one"), b"a").unwrap();
    fs::write(fixture.0.join("two"), b"bc").unwrap();
    assert_eq!(calculate_size_with_limit(&fixture.0, Some(2)).unwrap(), DiskSize { bytes: 3, incomplete_reason: None });
    let partial = calculate_size_with_limit(&fixture.0, Some(1)).unwrap();
    assert!(partial.bytes > 0 && partial.bytes < 3);
    assert!(partial.incomplete_reason.unwrap().contains("scan limit"));
  }

  #[test]
  fn automatic_size_scan_reports_progress_and_an_explicit_time_limit() {
    let fixture = Fixture::new();
    fs::write(fixture.0.join("file"), b"abc").unwrap();
    let mut updates = Vec::new();
    let partial = scan_size(&fixture.0, None, Some(Duration::ZERO), |bytes| {
      updates.push(bytes);
      Ok(())
    }).unwrap();
    assert_eq!(updates, vec![0]);
    assert_eq!(partial.bytes, 0);
    assert!(partial.incomplete_reason.unwrap().contains("Reload"));
    let full = scan_size(&fixture.0, None, None, |_| Ok(())).unwrap();
    assert_eq!(full, DiskSize { bytes: 3, incomplete_reason: None });
  }

  #[cfg(target_os = "macos")]
  #[test]
  #[ignore = "opens a temporary folder in Finder"]
  fn opens_a_temporary_folder_in_finder() {
    let fixture = Fixture::new();
    open_folder(&fixture.0).unwrap();
  }

  #[cfg(unix)]
  #[test]
  #[ignore = "creates 100,001 temporary filesystem entries"]
  fn size_scan_exceeds_the_previous_entry_cap() {
    let fixture = Fixture::new();
    let mut source = PathBuf::new();
    for index in 0..100_001 {
      let path = fixture.0.join(format!("entry-{index}"));
      if index % 5_000 == 0 {
        fs::write(&path, b"x").unwrap();
        source = path;
      } else {
        fs::hard_link(&source, &path).unwrap();
      }
    }
    assert_eq!(calculate_size(&fixture.0).unwrap(), DiskSize { bytes: 100_001, incomplete_reason: None });
  }

  #[cfg(target_os = "macos")]
  #[test]
  fn macos_shortcuts_include_hidden_volumes_and_available_icloud() {
    let fixture = Fixture::new();
    let home = fixture.0.join("home");
    let cloud = home.join("Library/Mobile Documents/com~apple~CloudDocs");
    let volumes = fixture.0.join("Volumes");
    fs::create_dir_all(&cloud).unwrap();
    fs::create_dir_all(&volumes).unwrap();
    assert!(std::process::Command::new("chflags").arg("hidden").arg(&volumes).status().unwrap().success());
    let mut roots = Vec::new();
    add_macos_shortcuts(&mut roots, &Ok(home), &volumes).unwrap();
    assert_eq!(roots.len(), 2);
    for (name, path) in [("Mounted volumes", &volumes), ("iCloud Drive", &cloud)] {
      let shortcut = roots.iter().find(|entry| entry.name == name).unwrap();
      assert_eq!(shortcut.path, path.to_str().unwrap());
      assert!(shortcut.browsable && !shortcut.hidden && shortcut.size_on_expand);
      assert!(shortcut.protected_reason.is_some());
    }
    let mut missing = Vec::new();
    add_macos_shortcuts(&mut missing, &Ok(fixture.0.join("absent")), &fixture.0.join("missing")).unwrap();
    assert!(missing.is_empty());
  }

  #[test]
  fn folder_open_uses_a_single_literal_path_argument_and_rejects_relative_paths() {
    let path = Path::new("/a folder/with ; symbols");
    let command = folder_open_command(path);
    assert_eq!(command.get_args().last(), Some(path.as_os_str()));
    assert!(open_folder(Path::new("relative/path")).is_err());
    #[cfg(target_os = "macos")]
    {
      assert_eq!(command.get_program(), OsStr::new("/usr/bin/open"));
      assert_eq!(command.get_args().take(2).collect::<Vec<_>>(), vec![OsStr::new("-a"), OsStr::new("Finder")]);
    }
  }

  #[cfg(unix)]
  #[test]
  fn size_scan_marks_inaccessible_descendants_as_incomplete() {
    use std::os::unix::fs::PermissionsExt;
    let fixture = Fixture::new();
    let restricted = fixture.0.join("restricted");
    fs::create_dir(&restricted).unwrap();
    fs::write(fixture.0.join("visible"), b"abc").unwrap();
    fs::set_permissions(&restricted, fs::Permissions::from_mode(0o0)).unwrap();
    let inaccessible = fs::read_dir(&restricted).is_err();
    let size = calculate_size(&fixture.0).unwrap();
    fs::set_permissions(&restricted, fs::Permissions::from_mode(0o700)).unwrap();
    if inaccessible {
      assert_eq!(size.bytes, 3);
      assert!(size.incomplete_reason.unwrap().contains("could not be read"));
    }
  }

  #[test]
  fn deletion_inspection_reports_when_entry_limit_is_exceeded() {
    let fixture = Fixture::new();
    fs::write(fixture.0.join("one"), b"a").unwrap();
    fs::write(fixture.0.join("two"), b"bc").unwrap();
    let directory = open_absolute_directory_nofollow(&fixture.0).unwrap();
    let metadata = directory.metadata().unwrap();
    assert!(inspect_folder_with_limit(&directory, &metadata, &mut 0, 2).is_ok());
    assert!(inspect_folder_with_limit(&directory, &metadata, &mut 0, 1).is_err());
    assert!(fixture.0.join("one").exists());
    assert!(fixture.0.join("two").exists());
  }
}
