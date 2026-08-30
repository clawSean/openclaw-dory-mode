function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function unique(values) {
  const seen = new Set();
  const result = [];
  for (const value of values) {
    const key = String(value);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function clone(value) {
  return value == null ? value : structuredClone(value);
}

export function applyDoryConfig(rawConfig, { pluginRoot, doryWorkspace, doryAgentDir } = {}) {
  if (!pluginRoot || !doryWorkspace || !doryAgentDir) {
    throw new Error("pluginRoot, doryWorkspace, and doryAgentDir are required");
  }

  const config = clone(asObject(rawConfig));
  config.channels = asObject(config.channels);
  config.channels.telegram = asObject(config.channels.telegram);
  const telegram = config.channels.telegram;
  telegram.accounts = asObject(telegram.accounts);

  const sean = asObject(telegram.accounts.mainelobster);
  const nemo = asObject(telegram.accounts.nemo);
  telegram.allowFrom = unique([
    ...list(telegram.allowFrom),
    ...list(sean.allowFrom),
    ...list(nemo.allowFrom),
  ]);
  telegram.groupAllowFrom = unique([
    ...list(telegram.groupAllowFrom),
    ...list(sean.groupAllowFrom),
    ...list(nemo.groupAllowFrom),
  ]);
  delete sean.allowFrom;
  delete sean.groupAllowFrom;
  delete nemo.allowFrom;
  delete nemo.groupAllowFrom;
  telegram.accounts.mainelobster = sean;
  telegram.accounts.nemo = nemo;

  config.agents = asObject(config.agents);
  const agents = list(config.agents.list);
  const nemoAgent = agents.find((agent) => agent?.id === "nemo");
  if (!nemoAgent?.model?.primary) {
    throw new Error("Nemo must have a configured default model before Dory can inherit it");
  }

  const doryAgent = {
    id: "dory",
    name: "Dory",
    workspace: doryWorkspace,
    agentDir: doryAgentDir,
    model: clone(nemoAgent.model),
    memorySearch: { enabled: false },
    tools: {
      profile: "minimal",
      alsoAllow: ["web_search", "web_fetch", "pdf"],
      deny: ["memory_search", "memory_get"],
    },
    skills: ["web-use", "weather"],
  };
  config.agents.list = [...agents.filter((agent) => agent?.id !== "dory"), doryAgent];

  config.plugins = asObject(config.plugins);
  config.plugins.allow = unique([...list(config.plugins.allow), "dory-mode"]);
  config.plugins.load = asObject(config.plugins.load);
  config.plugins.load.paths = unique([...list(config.plugins.load.paths), pluginRoot]);
  config.plugins.entries = asObject(config.plugins.entries);
  config.plugins.entries["dory-mode"] = {
    ...asObject(config.plugins.entries["dory-mode"]),
    enabled: true,
  };

  return config;
}
