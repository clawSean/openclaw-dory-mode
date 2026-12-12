/** Consolidate onto the existing Nemo identity; preserve unrelated config. */
export function applyNemoConfig(rawConfig, { workspace } = {}) {
  const config = structuredClone(rawConfig);
  const nemo = config.agents?.entries?.nemo;
  if (!nemo?.model?.primary || !nemo?.agentDir || !workspace) throw new Error("Nemo model, agentDir and workspace required");
  nemo.workspace = workspace;
  nemo.memory = { ...nemo.memory, search: { enabled: true, sources: ["memory"], extraPaths: [], experimental: { sessionMemory: false } } };
  nemo.tools = { profile: "minimal", fs: { workspaceOnly: true },
    alsoAllow: ["web_search", "web_fetch", "pdf", "read", "write", "edit", "apply_patch", "memory_search", "memory_get", "message"],
    deny: ["exec", "process", "gateway", "openclaw", "nodes", "lobster", "llm-task"] };
  delete config.agents.entries["nemo-guest"];
  return config;
}
