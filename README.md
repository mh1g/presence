# Presence

Discord Rich Presence for **Claude Code** and **Codex**. It reads your local session files and shows
what you are working on (project name, model, activity) on your Discord profile. Private by default: no prompts, file paths, titles or outputs are ever published, and it
never reads credentials. The only network traffic is the local Discord IPC socket.

Based on the open-source [agent-presence](https://github.com/xD-Mohamed/agent-presence) (MIT).

## 1) Discord application (already set up, only needed if you want your own)

The installer ships with the Application ID of the maintainer's Discord application (`$DefaultApplicationId` in
`install.ps1`), so nobody has to create anything. To use your own application instead:

1. Open <https://discord.com/developers/applications> and sign in.
2. **New Application** → give it any name (for example **Presence**) → **Create**.
3. On *General Information*, copy the **Application ID** (17–20 digits).

## 2) Install on Windows (PowerShell)

Extract the zip, open PowerShell in the extracted folder, then run:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

It does not ask for anything, reuses your Node.js if it is 22.18+ (otherwise downloads a checksum-verified
private copy, no admin rights, no PATH changes), installs under `%LOCALAPPDATA%\Programs\Presence`,
adds a per-user login task and starts it. Use a different Discord application with `-ApplicationId 123456789012345678`.

Control it later:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Action stop
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Action start
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Action uninstall
```

`-ExecutionPolicy Bypass` applies to that one PowerShell process only; your system policy is not changed.

## Host it on GitHub and install with one line (like the original)

1. Create a **public** repository (for example `presence`) on GitHub.
2. Upload the *contents* of this folder so that `install.ps1`, `package.json` and `src/` are at the repository root
   (branch `main`).
3. Install from any Windows PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/mh1g/presence/main/install.ps1))) -Repo mh1g/presence
```

   Add `-ApplicationId 123456789012345678` to skip the question. To use the shorter
   `irm https://raw.githubusercontent.com/mh1g/presence/main/install.ps1 | iex`, no edit is needed:
   `$DefaultRepo` in `install.ps1` already points to `mh1g/presence`. If you name the repository
   differently, change that line.

## Preview without Discord

```powershell
node src/cli.js --dry-run --once
```

Prints exactly the public payload that would be sent. Options: `--hide-project`, `--hide-model`,
`--hide-diff`, `--no-image`, `--pet <name>`, `--claude-home <dir>`, `--codex-home <dir>`.

## Tests

```
npm test
```

## Licence

MIT for the source code (see `LICENSE`). The Claude and ChatGPT artwork shown on Discord is owned by
Anthropic and OpenAI respectively and is loaded from the upstream project's repository; it is not covered by
the MIT licence (see `THIRD_PARTY.md`). Use `--no-image` for a text-only activity.
