import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import {
  installPaths,
  startupContents,
  windowsArguments,
  persistentArgs,
} from "../src/install.js";
import { taskName, taskXml } from "../src/windows-task.js";
test("Windows login task uses a GUI launcher in the interactive session", () => {
  const paths = installPaths(
    "win32",
    {},
    "C:\\Users\\محمد O'Brien $user %data%",
  );
  const node = "C:\\Program Files\\nodejs\\node.exe";
  const args = windowsArguments(paths, node, [
    "--codex-home",
    "C:\\Codex & data\\",
  ]);
  const launcher = path.win32.join(
    paths.root,
    "presence-launcher-0123456789abcdef.exe",
  );
  const xml = taskXml(
    paths.root,
    launcher,
    '"' + node + '" ' + args,
    "S-1-5-21-123-1000",
  );
  assert.match(paths.root, /Programs\\Presence$/);
  assert.match(xml, /<LogonTrigger>/);
  assert.match(xml, /<LogonType>InteractiveToken<\/LogonType>/);
  assert.match(xml, /<RunLevel>LeastPrivilege<\/RunLevel>/);
  assert.match(xml, /<ExecutionTimeLimit>PT0S<\/ExecutionTimeLimit>/);
  assert.match(xml, /presence-launcher-0123456789abcdef.exe<\/Command>/);
  assert.ok(xml.includes("&quot;C:\\Program Files\\nodejs\\node.exe&quot;"));
  assert.ok(xml.includes("محمد O&apos;Brien $user %data%"));
  assert.ok(xml.includes("Codex &amp; data"));
  assert.ok(args.includes('"C:\\Codex & data\\\\"'));
  assert.doesNotMatch(
    xml,
    /EncodedCommand|powershell\.exe|wscript|cmd\.exe|HighestAvailable/i,
  );
  assert.equal(taskName(paths.root), taskName(paths.root.toUpperCase()));
  assert.notEqual(taskName(paths.root), taskName(paths.root + " other"));
  assert.throws(
    () => windowsArguments(paths, 'C:\\bad"node.exe'),
    /Unsupported quote/,
  );
});
test("macOS startup uses XML-safe arguments", () => {
  const s = startupContents(
    installPaths("darwin", {}, "/Users/Test & User"),
    "/opt/node",
  );
  assert.match(s, /Test &amp; User/);
  assert.match(s, /<key>RunAtLoad<\/key><true\/>/);
});
test("Linux startup quotes desktop field codes", () => {
  const s = startupContents(
    installPaths(
      "linux",
      { XDG_DATA_HOME: "/home/user/100%data" },
      "/home/user",
    ),
    "/usr/bin/node",
  );
  assert.match(s, /100%%data/);
  assert.match(s, /Terminal=false/);
});
test("saved Codex home is independent of login environment and cwd", () => {
  const cwd = process.cwd();
  const args = ["--hide-project", "--codex-home", "custom-codex"];
  assert.deepEqual(persistentArgs(args, { CODEX_HOME: "ignored" }, cwd), [
    "--hide-project",
    "--codex-home",
    path.resolve(cwd, "custom-codex"),
  ]);
  assert.equal(args[2], "custom-codex");
  assert.deepEqual(persistentArgs([], { CODEX_HOME: "env-codex" }, cwd), [
    "--codex-home",
    path.resolve(cwd, "env-codex"),
  ]);
  assert.deepEqual(persistentArgs(["--hide-project"], {}, cwd), [
    "--hide-project",
  ]);
});
test("Claude home is persisted absolutely for login startup", () => {
  const cwd = path.resolve("fixture");
  assert.deepEqual(persistentArgs(["--claude-home", "claude-data"], {}, cwd), [
    "--claude-home",
    path.join(cwd, "claude-data"),
  ]);
  assert.deepEqual(
    persistentArgs([], { CLAUDE_CONFIG_DIR: "claude-env" }, cwd),
    ["--claude-home", path.join(cwd, "claude-env")],
  );
});
test("Application ID must be a Discord snowflake and is never hard-coded", async () => {
  const { parseApplicationId } = await import("../src/config.js");
  assert.equal(parseApplicationId(" 1234567890123456789 "), "1234567890123456789");
  for (const bad of ["", "abc", "123", "12345678901234567890123", undefined])
    assert.throws(() => parseApplicationId(bad), /Invalid Discord Application ID/);
});
