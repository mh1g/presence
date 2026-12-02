import { installTask, uninstallTask } from "./windows-task.js";
import { buildLauncher, launcherPattern } from "./windows-launcher.js";
import { homedir } from "node:os";
import { rm as removeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  mkdirSync,
  readdirSync,
  copyFileSync,
  writeFileSync,
  readFileSync,
  existsSync,
  lstatSync,
  rmSync,
  rmdirSync,
} from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { stopInstance, instanceStatus, waitForStop } from "./instance.js";

// Stable identity of this installation: paths, login task and saved preferences hang off it.
// It is deliberately different from the upstream project so both can be installed side by side.
const ID = "presence";
export function installPaths(
  platform = process.platform,
  env = process.env,
  home = homedir(),
) {
  const p = platform === "win32" ? path.win32 : path.posix;
  if (platform === "win32")
    return {
      platform,
      root: p.join(
        env.LOCALAPPDATA || p.join(home, "AppData", "Local"),
        "Programs",
        "Presence",
      ),
      startup: p.join(
        env.APPDATA || p.join(home, "AppData", "Roaming"),
        "Microsoft",
        "Windows",
        "Start Menu",
        "Programs",
        "Startup",
        "Presence.lnk",
      ),
    };
  if (platform === "darwin")
    return {
      platform,
      root: p.join(home, "Library", "Application Support", ID),
      startup: p.join(
        home,
        "Library",
        "LaunchAgents",
        `local.presence.${ID}.plist`,
      ),
    };
  if (platform === "linux")
    return {
      platform,
      root: p.join(env.XDG_DATA_HOME || p.join(home, ".local", "share"), ID),
      startup: p.join(
        env.XDG_CONFIG_HOME || p.join(home, ".config"),
        "autostart",
        `${ID}.desktop`,
      ),
    };
  throw new Error(
    "Automatic installation supports Windows, macOS and Linux desktops.",
  );
}
const xml = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function startupContents(paths, node, args = []) {
  const p = paths.platform === "win32" ? path.win32 : path.posix,
    argv = [
      node,
      "--disable-warning=ExperimentalWarning",
      p.join(paths.root, "src", "cli.js"),
      ...args,
    ];
  if (paths.platform === "win32") {
    throw new Error("Windows uses a managed login task, not a startup file.");
  }
  if (paths.platform === "darwin")
    return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>local.presence.${ID}</string><key>ProgramArguments</key><array>${argv.map((x) => `<string>${xml(x)}</string>`).join("")}</array><key>RunAtLoad</key><true/></dict></plist>\n`;
  const quote = (s) =>
    '"' +
    s
      .replaceAll("\\", "\\\\")
      .replaceAll('"', '\\"')
      .replaceAll("$", "\\$")
      .replaceAll("`", "\\`")
      .replaceAll("%", "%%") +
    '"';
  return `[Desktop Entry]\nType=Application\nName=Presence\nComment=${ID} managed startup\nExec=${argv.map(quote).join(" ")}\nTerminal=false\nX-GNOME-Autostart-enabled=true\n`;
}
export function windowsArguments(paths, node, args = []) {
  const argv = [
    "--disable-warning=ExperimentalWarning",
    path.win32.join(paths.root, "src", "cli.js"),
    ...args,
  ];
  if ([node, ...argv].some((x) => /["\r\n]/.test(x)))
    throw new Error("Unsupported quote in startup path.");
  // Task Scheduler passes these arguments directly to Node using Windows argv rules.
  const command = argv
    .map((x) => '"' + x.replace(/(\\+)$/g, "$1$1") + '"')
    .join(" ");
  return command;
}
function rejectLink(file) {
  if (existsSync(file) && lstatSync(file).isSymbolicLink())
    throw new Error(
      "Installation target contains a symbolic link; refusing to overwrite it.",
    );
}
async function stopIfRunning() {
  try {
    await stopInstance();
  } catch (e) {
    if (!e.message.startsWith("No running")) throw e;
  }
}
async function awaitStopped() {
  await waitForStop();
}
export async function startInstalled(paths = installPaths()) {
  if (await instanceStatus()) return { alreadyRunning: true };
  const record = JSON.parse(
    readFileSync(path.join(paths.root, "install-record.json"), "utf8"),
  );
  if (record.id !== ID || !Array.isArray(record.args))
    throw new Error("No valid Presence installation. Run install first.");
  const child = spawn(
    record.node,
    [
      "--disable-warning=ExperimentalWarning",
      path.join(paths.root, "src", "cli.js"),
      ...record.args,
    ],
    { cwd: paths.root, detached: true, stdio: "ignore", windowsHide: true },
  );
  let failure;
  child.on("error", (e) => {
    failure = e;
  });
  child.unref();
  for (let i = 0; i < 25; i++) {
    if (failure)
      throw new Error(
        "Could not start Node.js. Reinstall using a working Node 22.18+ installation.",
      );
    if (await instanceStatus()) return { started: true };
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(
    "Background startup was not confirmed. Try foreground mode to inspect the diagnostic.",
  );
}
export function persistentArgs(args, env = process.env, cwd = process.cwd()) {
  const saved = [...args];
  for (const [flag, value] of [
    ["--codex-home", env.CODEX_HOME],
    ["--claude-home", env.CLAUDE_CONFIG_DIR],
  ]) {
    const index = saved.indexOf(flag);
    if (index >= 0) {
      if (!saved[index + 1]) throw new Error(`Missing ${flag} path.`);
      saved[index + 1] = path.resolve(cwd, saved[index + 1]);
    } else if (value) saved.push(flag, path.resolve(cwd, value));
  }
  return saved;
}
export async function install(args = []) {
  const paths = installPaths(),
    source = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  rejectLink(paths.root);
  rejectLink(path.join(paths.root, "src"));
  rejectLink(paths.startup);
  const previousRecord = path.join(paths.root, "install-record.json");
  rejectLink(previousRecord);
  const hasRecord = existsSync(previousRecord);
  if (
    !hasRecord &&
    existsSync(paths.root) &&
    readdirSync(paths.root).some((name) => name !== "state")
  )
    throw new Error("Installation directory contains unrelated files.");
  let previousLaunchers = [];
  if (hasRecord) {
    const previous = JSON.parse(readFileSync(previousRecord, "utf8"));
    if (previous.id !== ID)
      throw new Error("Installation directory belongs to another application.");
    if (Array.isArray(previous.files))
      previousLaunchers = previous.files.filter((f) => launcherPattern.test(f));
    if (Array.isArray(previous.args)) {
      if (args.length === 0) args = previous.args;
      else if (!args.includes("--application-id")) {
        // Explicit options replace the saved ones, but the Discord app identity is kept.
        const at = previous.args.indexOf("--application-id");
        if (at >= 0 && previous.args[at + 1])
          args = [...args, "--application-id", previous.args[at + 1]];
      }
    }
  }
  if (!args.includes("--application-id"))
    throw new Error(
      "Application ID missing. Create a Discord application (any name) at https://discord.com/developers/applications, then install with --application-id <its Application ID>.",
    );
  if (
    paths.platform !== "win32" &&
    existsSync(paths.startup) &&
    !readFileSync(paths.startup, "utf8").includes(ID)
  )
    throw new Error(
      "An unrelated startup file already exists at the target path.",
    );
  args = persistentArgs(args);
  await stopIfRunning();
  await awaitStopped();
  mkdirSync(path.join(paths.root, "src"), { recursive: true });
  mkdirSync(path.dirname(paths.startup), { recursive: true });
  const files = [
    "package.json",
    ...readdirSync(path.join(source, "src"))
      .filter(
        (f) =>
          f.endsWith(".js") ||
          (paths.platform === "win32" && f === "windows-launcher.cs"),
      )
      .map((f) => `src/${f}`),
  ];
  for (const f of files) {
    const target = path.join(paths.root, f);
    rejectLink(target);
    if (path.resolve(source) !== path.resolve(paths.root))
      copyFileSync(path.join(source, f), target);
  }
  let launcher;
  if (paths.platform === "win32") {
    launcher = buildLauncher(paths.root);
    files.push(...new Set([...previousLaunchers, launcher]));
  }
  writeFileSync(
    path.join(paths.root, "install-record.json"),
    JSON.stringify({ id: ID, node: process.execPath, args, files }, null, 2),
  );
  if (paths.platform === "win32") {
    installTask(
      paths.root,
      path.join(paths.root, launcher),
      '"' +
        process.execPath +
        '" ' +
        windowsArguments(paths, process.execPath, args),
    );
  } else {
    writeFileSync(
      paths.startup,
      startupContents(paths, process.execPath, args),
    );
  }
  if (process.platform === "darwin") {
    const domain = `gui/${process.getuid()}`;
    try {
      execFileSync("launchctl", ["bootout", domain, paths.startup], {
        stdio: "ignore",
      });
    } catch {}
    execFileSync("launchctl", ["bootstrap", domain, paths.startup], {
      stdio: "ignore",
    });
  }
  await startInstalled(paths);
  return paths;
}
export async function uninstall() {
  const paths = installPaths(),
    recordPath = path.join(paths.root, "install-record.json");
  rejectLink(paths.root);
  rejectLink(path.join(paths.root, "src"));
  rejectLink(recordPath);
  rejectLink(paths.startup);
  if (!existsSync(recordPath))
    throw new Error("No managed installation found.");
  const record = JSON.parse(readFileSync(recordPath, "utf8"));
  if (record.id !== ID) throw new Error("Installation marker does not match.");
  await stopIfRunning();
  await awaitStopped();
  if (process.platform === "darwin")
    try {
      execFileSync(
        "launchctl",
        ["bootout", `gui/${process.getuid()}`, paths.startup],
        { stdio: "ignore" },
      );
    } catch {}
  if (paths.platform === "win32") uninstallTask(paths.root);
  if (
    paths.platform !== "win32" &&
    existsSync(paths.startup) &&
    readFileSync(paths.startup, "utf8").includes(ID)
  )
    rmSync(paths.startup);
  // Delete only files recorded by this installer, never recursively delete a directory.
  for (const f of record.files || []) {
    if (
      f !== "package.json" &&
      f !== "src/windows-launcher.cs" &&
      !launcherPattern.test(f) &&
      !/^src\/[a-z-]+\.js$/.test(f)
    )
      continue;
    const target = path.resolve(paths.root, f);
    if (!target.startsWith(path.resolve(paths.root) + path.sep))
      throw new Error("Invalid managed file path.");
    rejectLink(target);
    for (let attempt = 0; ; attempt++) {
      try {
        await removeFile(target, { force: true });
        break;
      } catch (error) {
        if (
          !launcherPattern.test(f) ||
          !["EPERM", "EBUSY", "EACCES"].includes(error.code) ||
          attempt >= 50
        )
          throw error;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  }
  rmSync(recordPath);
  try {
    rmdirSync(path.join(paths.root, "src"));
  } catch {}
  try {
    rmdirSync(paths.root);
  } catch {}
}
