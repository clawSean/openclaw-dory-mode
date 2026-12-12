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
  assert.equal(result.agents.entries["nemo-guest"].tools.alsoAllow.includes("memory_search"), true);
  assert.deepEqual(applyGuestNemoConfig(result, options), result);
  assert.equal(original.agents.entries["nemo-guest"], undefined);
});

test("guest config refuses missing model and paths", () => {
  assert.throws(() => applyGuestNemoConfig({}, options), /Nemo must have a configured model/);
  assert.throws(() => applyGuestNemoConfig({ agents: { entries: { nemo: { model: { primary: "x" } } } } }, options), /explicit workspace/);
  assert.throws(() => applyGuestNemoConfig({}, {}), /guestWorkspace/);
});

 test("expanded guest policy rejects host execution and external memory sources", () => {
  const base = { agents: { entries: { nemo: { workspace: "/private/nemo", agentDir: "/private/agent", model: { primary: "local/test" } } } } };
  const good = applyGuestNemoConfig(base, options);
  for (const mutate of [
    g => g.tools.alsoAllow.push("exec"),
    g => g.tools.alsoAllow.push("gateway"),
    g => g.tools.deny.splice(g.tools.deny.indexOf("exec"), 1),
    g => g.tools.fs.workspaceOnly = false,
    g => g.memory.search.extraPaths.push("/private/nemo"),
    g => g.memory.search.sources.push("sessions"),
    g => g.memory.search.experimental.sessionMemory = true,
  ]) {
    const unsafe = structuredClone(good);
    mutate(unsafe.agents.entries["nemo-guest"]);
    assert.equal(isGuestNemoConfigured(unsafe), false);
  }
});
