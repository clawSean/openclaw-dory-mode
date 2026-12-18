import path from "node:path";

/** Consolidate onto the existing Nemo identity; preserve unrelated config. */
export function applyNemoConfig(rawConfig, { workspace } = {}) {
  const config = structuredClone(rawConfig);
  const nemo = config.agents?.entries?.nemo;
  if (!nemo?.model?.primary || !nemo?.agentDir || !workspace) throw new Error("Nemo model, agentDir and workspace required");
  nemo.workspace = workspace;
  nemo.skills = ["web-use", "weather", "diagram-maker", "mermaid", "creative-project"];
  nemo.skillsLimits = { ...nemo.skillsLimits, maxSkillsPromptChars: 6000 };
  nemo.memory = { ...nemo.memory, search: { enabled: true, sources: ["memory"], extraPaths: [], experimental: { sessionMemory: false } } };
  nemo.tools = { profile: "minimal", fs: { workspaceOnly: true },
    alsoAllow: ["web_search", "web_fetch", "pdf", "image_generate", "video_generate", "music_generate", "tts", "read", "write", "edit", "apply_patch", "memory_search", "memory_get", "message", "exec"],
    exec: {
      host: "gateway",
      mode: "allowlist",
      notifyOnExit: true,
      safeBins: ["nemo-comfy-start", "nemo-comfy-stop"],
      safeBinTrustedDirs: [path.join(path.dirname(workspace), "scripts")],
      safeBinProfiles: {
        "nemo-comfy-start": { minPositional: 0, maxPositional: 0, allowedValueFlags: [], deniedFlags: ["*"] },
        "nemo-comfy-stop": { minPositional: 0, maxPositional: 0, allowedValueFlags: [], deniedFlags: ["*"] },
      },
    },
    deny: ["process", "gateway", "openclaw", "nodes", "lobster", "llm-task"] };
  config.plugins ??= {};
  config.plugins.entries ??= {};
  config.plugins.entries.comfy ??= {};
  const comfy = config.plugins.entries.comfy;
  comfy.enabled = true;
  comfy.config ??= {};
  comfy.config.mode = "local";
  comfy.config.baseUrl = "http://127.0.0.1:8188";
  comfy.config.video = {
    workflowPath: path.join(path.dirname(workspace), "assets/workflows/nemo-ltx25-i2v-api.json"),
    promptNodeId: "452:408",
    seedNodeId: "452:423",
    seedInputName: "noise_seed",
    inputImageNodeId: "cat-input",
    outputNodeId: "cat-save",
    pollIntervalMs: 3000,
    timeoutMs: 1800000,
  };
  comfy.config.music = {
    workflowPath: path.join(path.dirname(workspace), "assets/workflows/nemo-ace-step-15-api.json"),
    promptNodeId: "4",
    promptInputName: "tags",
    seedNodeId: "7",
    outputNodeId: "10",
    pollIntervalMs: 3000,
    timeoutMs: 1800000,
  };
  delete config.agents.entries["nemo-guest"];
  return config;
}
