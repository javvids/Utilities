import { spawnSync } from "node:child_process";
import { mkdir, readdir, copyFile, readFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const utilitiesDirectory = resolve(scriptDirectory, "..");
const repositoryDirectory = resolve(utilitiesDirectory, "..");
const { productName, version } = JSON.parse(
  await readFile(join(utilitiesDirectory, "src-tauri", "tauri.conf.json"), "utf8"),
);

const platformInstallers = {
  darwin: { name: "macos", extensions: [".dmg"] },
  win32: { name: "windows", extensions: [".msi", ".exe"] },
  linux: { name: "linux", extensions: [".deb", ".rpm", ".appimage"] },
};

const platform = platformInstallers[process.platform];
if (!platform) {
  console.error(`Unsupported build platform: ${process.platform}`);
  process.exit(1);
}

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const build = spawnSync(npm, ["run", "tauri:build"], {
  cwd: utilitiesDirectory,
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (build.error) {
  throw build.error;
}
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

const bundleDirectory = join(
  utilitiesDirectory,
  "src-tauri",
  "target",
  "release",
  "bundle",
);
const outputDirectory = join(
  repositoryDirectory,
  "build",
  "installers",
  platform.name,
);
const installerExtensions = new Set(platform.extensions);

async function findInstallers(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const installers = [];

  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      installers.push(...(await findInstallers(path)));
    } else if (
      installerExtensions.has(extname(entry.name).toLowerCase()) &&
      (entry.name.startsWith(`${productName}_${version}_`) ||
        entry.name.startsWith(`${productName}-${version}-`))
    ) {
      installers.push(path);
    }
  }

  return installers;
}

const installers = await findInstallers(bundleDirectory);
if (installers.length === 0) {
  throw new Error(`No ${platform.name} installers found in ${bundleDirectory}`);
}

await mkdir(outputDirectory, { recursive: true });
for (const installer of installers) {
  const destination = join(outputDirectory, basename(installer));
  await copyFile(installer, destination);
  console.log(`Created ${destination}`);
}
