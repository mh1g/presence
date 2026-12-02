// The Discord Application ID is NOT stored here. Each person uses their own Discord
// application (any name works; Discord needs its Application ID to accept the activity).
// Create one at https://discord.com/developers/applications and pass its ID with
// --application-id (saved by `install`) or the PRESENCE_APPLICATION_ID environment variable.
export function parseApplicationId(value) {
  const id = typeof value === "string" ? value.trim() : "";
  if (!/^\d{17,20}$/.test(id))
    throw new Error(
      "Invalid Discord Application ID. Copy the 17-20 digit Application ID from https://discord.com/developers/applications.",
    );
  return id;
}
// Artwork is third-party (OpenAI / Anthropic) and is hosted by the upstream project at
// immutable commits. Override with --artwork-base, or hide it with --no-image.
export const CLAUDE_LOGO =
  "https://raw.githubusercontent.com/xD-Mohamed/agent-presence/6a1a3df7ed59d286178faad5b1be9cd64662d603/artwork/branding/claude-mark-transparent.png";
export const CLAWD_ARTWORK_BASE =
  "https://raw.githubusercontent.com/xD-Mohamed/agent-presence/26aa89074664122834400c8f1f0e4206bea70fd7/artwork/claude-native";
export const CHATGPT_LOGO =
  "https://raw.githubusercontent.com/xD-Mohamed/agent-presence/eb22919fb9e380496cd0f93b59cb354ebc2ddfe0/artwork/branding/chatgpt-mark-transparent.png";
export const ARTWORK_BASE =
  "https://raw.githubusercontent.com/xD-Mohamed/agent-presence/b638f26eafe331ee0c771901c871f30fdc9602d7/artwork/natural";
export const BUILTIN_PETS = [
  "codex",
  "dewey",
  "fireball",
  "hoots",
  "rocky",
  "seedy",
  "stacky",
  "bsod",
  "null-signal",
];
