import assert from "node:assert/strict";
import test from "node:test";

import { applyGuestNemoConfig } from "../src/guest-config.js";
import { isGuestNemoConfigured } from "../src/core.js";

const options = {
  guestWorkspace: "/plugins/dory-mode/guestspace",
  guestAgentDir: "/state/agents/nemo-guest/agent",
};

test("guest config adds an isolated agent without changing private Nemo", () => {
  const original = {
    agents: {
      entries: {
        nemo: {
          workspace: "/state/nemospace",
          agentDir: "/state/agents/nemo/agent",
          model: { primary: "local/example", fallbacks: [] },
          tools: { profile: "minimal", alsoAllow: ["memory_search"] },
        },
      },
    },
  };
  const result = applyGuestNemoConfig(original, options);
  assert.deepEqual(result.agents.entries.nemo, original.agents.entries.nemo);
  assert.equal(result.agents.entries["nemo-guest"].workspace, options.guestWorkspace);
  assert.equal(result.agents.entries["nemo-guest"].model.primary, "local/example");
  assert.equal(isGuestNemoConfigured(result), true);
  assert.equal(result.agents.entries["nemo-guest"].tools.alsoAllow.includes("memory_search"), false);
  assert.deepEqual(applyGuestNemoConfig(result, options), result);
  assert.equal(original.agents.entries["nemo-guest"], undefined);
});

test("guest config refuses missing model and paths", () => {
  assert.throws(() => applyGuestNemoConfig({}, options), /Nemo must have a configured model/);
  assert.throws(() => applyGuestNemoConfig({ agents: { entries: { nemo: { model: { primary: "x" } } } } }, options), /explicit workspace/);
  assert.throws(() => applyGuestNemoConfig({}, {}), /guestWorkspace/);
});
