import assert from "node:assert/strict";
import test from "node:test";

import { applyDoryConfig } from "../src/config.js";

function fixture() {
  return {
    agents: {
      list: [
        { id: "mainelobster", name: "Sean" },
        {
          id: "nemo",
          name: "Nemo",
          model: { primary: "local/example", fallbacks: [] },
        },
      ],
    },
    channels: {
      telegram: {
        allowFrom: [1, 2],
        groupAllowFrom: [1, 3],
        accounts: {
          mainelobster: { allowFrom: [1, 4], groupAllowFrom: [1, 5], dmPolicy: "pairing" },
          nemo: { allowFrom: [1, 6], groupAllowFrom: [1, 6], dmPolicy: "allowlist" },
        },
      },
    },
    plugins: {
      allow: ["telegram"],
      load: { paths: ["/existing"] },
      entries: {},
    },
  };
}

const options = {
  pluginRoot: "/plugins/dory-mode",
  doryWorkspace: "/plugins/dory-mode/doryspace",
  doryAgentDir: "/state/agents/dory/agent",
};

test("centralizes trusted Telegram lists without dropping existing entries", () => {
  const result = applyDoryConfig(fixture(), options);
  assert.deepEqual(result.channels.telegram.allowFrom, [1, 2, 4, 6]);
  assert.deepEqual(result.channels.telegram.groupAllowFrom, [1, 3, 5, 6]);
  assert.equal("allowFrom" in result.channels.telegram.accounts.mainelobster, false);
  assert.equal("groupAllowFrom" in result.channels.telegram.accounts.mainelobster, false);
  assert.equal("allowFrom" in result.channels.telegram.accounts.nemo, false);
  assert.equal("groupAllowFrom" in result.channels.telegram.accounts.nemo, false);
});

test("adds a model-configured but identity-neutral Dory agent with memory search off", () => {
  const result = applyDoryConfig(fixture(), options);
  const dory = result.agents.list.find((agent) => agent.id === "dory");
  assert.equal(dory.model.primary, "local/example");
  assert.deepEqual(dory.memorySearch, { enabled: false });
  assert.equal(dory.tools.alsoAllow.includes("memory_search"), false);
  assert.equal(dory.tools.alsoAllow.includes("memory_get"), false);
  assert.deepEqual(dory.tools.deny, ["memory_search", "memory_get"]);
  assert.equal(dory.workspace, options.doryWorkspace);
});

test("enables the canonical plugin source and is idempotent", () => {
  const once = applyDoryConfig(fixture(), options);
  const twice = applyDoryConfig(once, options);
  assert.deepEqual(twice, once);
  assert.equal(once.plugins.allow.includes("dory-mode"), true);
  assert.equal(once.plugins.load.paths.includes(options.pluginRoot), true);
  assert.equal(once.plugins.entries["dory-mode"].enabled, true);
  assert.equal(once.agents.list.filter((agent) => agent.id === "dory").length, 1);
});

test("refuses to invent a Dory model when Nemo has no configured default", () => {
  const input = fixture();
  delete input.agents.list[1].model;
  assert.throws(() => applyDoryConfig(input, options), /Nemo must have a configured default model/);
});
