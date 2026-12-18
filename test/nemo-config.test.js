import assert from "node:assert/strict";
import test from "node:test";
import { applyNemoConfig } from "../src/nemo-config.js";
import { migrateNemoBinding } from "../src/core.js";

test("one Nemo retains model and identity while removing duplicate config", () => {
  const source = { agents: { entries: { nemo: { agentDir: "/state/nemo", model: { primary: "local/test" }, models: { "local/extra": {} } }, "nemo-guest": {}, dory: { name: "Dory" } } } };
  const result = applyNemoConfig(source, { workspace: "/shared/nemo" });
  assert.equal(result.agents.entries["nemo-guest"], undefined);
  assert.deepEqual(result.agents.entries.nemo.models, source.agents.entries.nemo.models);
  assert.deepEqual(result.agents.entries.dory, source.agents.entries.dory);
  assert.equal(result.agents.entries.nemo.tools.fs.workspaceOnly, true);
  assert.ok(!result.agents.entries.nemo.tools.deny.includes("exec"));
  assert.equal(result.agents.entries.nemo.tools.exec.mode, "allowlist");
  assert.deepEqual(result.agents.entries.nemo.tools.exec.safeBins, ["nemo-comfy-start", "nemo-comfy-stop"]);
  assert.deepEqual(result.agents.entries.nemo.tools.exec.safeBinTrustedDirs, ["/shared/scripts"]);
  assert.ok(result.agents.entries.nemo.tools.alsoAllow.includes("message"));
  assert.ok(result.agents.entries.nemo.tools.alsoAllow.includes("image_generate"));
  assert.ok(result.agents.entries.nemo.tools.alsoAllow.includes("video_generate"));
  assert.ok(result.agents.entries.nemo.tools.alsoAllow.includes("music_generate"));
  assert.ok(result.agents.entries.nemo.tools.alsoAllow.includes("tts"));
  assert.deepEqual(result.agents.entries.nemo.skills, ["web-use", "weather", "diagram-maker", "mermaid", "creative-project"]);
  assert.equal(result.agents.entries.nemo.skillsLimits.maxSkillsPromptChars, 6000);
  assert.deepEqual(result.agents.entries.nemo.memory.search.sources, ["memory"]);
  assert.equal(result.plugins.entries.comfy.config.video.workflowPath, "/shared/assets/workflows/nemo-ltx25-i2v-api.json");
  assert.equal(result.plugins.entries.comfy.config.video.inputImageNodeId, "cat-input");
  assert.equal(result.plugins.entries.comfy.config.music.promptInputName, "tags");
  assert.equal(result.plugins.entries.comfy.config.music.workflowPath, "/shared/assets/workflows/nemo-ace-step-15-api.json");
  assert.deepEqual(applyNemoConfig(result, { workspace: "/shared/nemo" }), result);
  assert.ok(source.agents.entries["nemo-guest"]);
});

test("legacy route migration is bounded, verified, idempotent and retains original transcript", async () => {
  const conversation = { channel: "telegram", accountId: "test", conversationId: "123:topic:18" };
  let current = { targetSessionKey: "agent:nemo-guest:nemo:old", metadata: { boundBy: "dory-mode", guestNemoMode: true } };
  let calls = 0;
  const service = {
    resolveByConversationAsync: async () => current,
    bind: async (input) => { calls++; assert.deepEqual(input.conversation, conversation); return current = input; },
  };
  assert.equal(await migrateNemoBinding(service, conversation), true);
  assert.equal(current.targetSessionKey, "agent:nemo:nemo:old");
  assert.equal(current.metadata.guestNemoMode, undefined);
  assert.equal(await migrateNemoBinding(service, conversation), false);
  assert.equal(calls, 1);
  current = { targetSessionKey: "agent:other:one", metadata: {} };
  assert.equal(await migrateNemoBinding(service, conversation), false);
  current = { targetSessionKey: "agent:nemo-guest:nemo:old", metadata: { boundBy: "dory-mode", guestNemoMode: true } };
  service.bind = async () => null;
  await assert.rejects(migrateNemoBinding(service, conversation), /not confirmed/);
});
