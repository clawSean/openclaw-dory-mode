import { GUEST_NEMO_AGENT_ID, isGuestNemoConfigured } from "./core.js";

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

/** Build an isolated guest agent entry; does not write or activate live config. */
export function applyGuestNemoConfig(rawConfig, { guestWorkspace, guestAgentDir } = {}) {
  if (!guestWorkspace || !guestAgentDir) {
    throw new Error("guestWorkspace and guestAgentDir are required");
  }
  const config = structuredClone(asObject(rawConfig));
  config.agents = asObject(config.agents);
  config.agents.entries = asObject(config.agents.entries);
  const nemo = config.agents.entries.nemo;
  if (!nemo?.model?.primary) {
    throw new Error("Nemo must have a configured model before guest Nemo can inherit it");
  }
  if (!nemo.workspace || !nemo.agentDir) {
    throw new Error("Nemo must have explicit workspace and agent directory paths");
  }

  config.agents.entries[GUEST_NEMO_AGENT_ID] = {
    name: "Nemo (guest)",
    workspace: guestWorkspace,
    agentDir: guestAgentDir,
    model: structuredClone(nemo.model),
    memory: { search: { enabled: true, sources: ["memory"], extraPaths: [], experimental: { sessionMemory: false } } },
    tools: {
      profile: "minimal",
      alsoAllow: ["web_search", "web_fetch", "pdf", "read", "write", "edit", "apply_patch", "memory_search", "memory_get", "message"],
      deny: ["exec", "process", "gateway", "openclaw", "nodes", "lobster", "llm-task"],
      fs: { workspaceOnly: true },
    },
    skills: ["web-use", "weather"],
  };
  if (!isGuestNemoConfigured(config)) {
    throw new Error("Guest Nemo paths or tool policy would not isolate it from private Nemo");
  }
  return config;
}
