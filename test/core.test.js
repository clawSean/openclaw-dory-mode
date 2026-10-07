import assert from "node:assert/strict";
import test from "node:test";

import {
  DORY_IDLE_TIMEOUT_MS,
  buildDorySessionKey,
  createDoryModeController,
  createNemoChatController,
  isDoryBinding,
  isGuestNemoBinding,
  isGuestNemoConfigured,
  resolveIMessageConversation,
  resolveTelegramConversation,
} from "../src/core.js";

const guestConfig = {
  agents: {
    entries: {
      nemo: { workspace: "/private/nemo", agentDir: "/private/agents/nemo" },
      "nemo-guest": {
        workspace: "/guest/nemo",
        agentDir: "/guest/agents/nemo",
        model: { primary: "local/example" },
        memory: { search: { enabled: false } },
        tools: {
          profile: "minimal",
          fs: { workspaceOnly: true },
          deny: ["memory_search", "memory_get", "read", "exec"],
        },
      },
    },
  },
};

function seanContext(overrides = {}) {
  return {
    channel: "imessage",
    accountId: "default",
    agentId: "mainelobster",
    from: "imessage:+15555550123",
    to: "imessage:+15555550123",
    config: guestConfig,
    ...overrides,
  };
}

function nemoContext(overrides = {}) {
  return {
    channel: "telegram",
    accountId: "nemo",
    from: "telegram:1234",
    to: "telegram:1234",
    ...overrides,
  };
}

test("resolves Telegram DMs, groups, and topics", () => {
  assert.deepEqual(resolveTelegramConversation(nemoContext()), {
    channel: "telegram",
    accountId: "nemo",
    conversationId: "1234",
    parentConversationId: "1234",
  });
  assert.equal(
    resolveTelegramConversation(nemoContext({ to: "telegram:-10042", messageThreadId: 77 }))
      ?.conversationId,
    "-10042:topic:77",
  );
  assert.equal(
    resolveTelegramConversation(nemoContext({ to: "telegram:-10042", from: "telegram:group:-10042" }))
      ?.conversationId,
    "-10042",
  );
});

test("rejects non-Telegram or unidentified conversations", () => {
  assert.equal(resolveTelegramConversation({ channel: "discord", accountId: "nemo" }), null);
  assert.equal(resolveTelegramConversation({ channel: "telegram", accountId: "nemo" }), null);
});

test("builds a Dory-owned unique session key", () => {
  assert.deepEqual(buildDorySessionKey(() => "ABC-123"), {
    activationId: "abc-123",
    sessionKey: "agent:dory:dory:abc-123",
  });
});

test("enter binds a fresh Dory session with a 48-hour idle timeout", async () => {
  const inputs = [];
  const controller = createDoryModeController({
    randomUUID: (() => {
      const ids = ["one", "two"];
      return () => ids.shift();
    })(),
    createBinding: async (input) => {
      inputs.push(input);
      return { bindingId: `b-${inputs.length}`, ...input };
    },
    resolveBinding: () => null,
    unbindBinding: async () => [],
  });

  await controller.enter(nemoContext());
  await controller.enter(nemoContext());
  assert.equal(inputs.length, 2);
  assert.notEqual(inputs[0].targetSessionKey, inputs[1].targetSessionKey);
  assert.equal(inputs[0].ttlMs, DORY_IDLE_TIMEOUT_MS);
  assert.equal(inputs[0].metadata.idleTimeoutMs, DORY_IDLE_TIMEOUT_MS);
  assert.equal(inputs[0].metadata.doryMode, true);
  assert.equal(inputs[0].conversation.conversationId, "1234");
});

test("enter inherits authorization but only operates behind the Nemo Telegram account", async () => {
  let calls = 0;
  const controller = createDoryModeController({
    createBinding: async () => {
      calls += 1;
      return null;
    },
    resolveBinding: () => null,
    unbindBinding: async () => [],
  });
  const result = await controller.enter(nemoContext({ accountId: "mainelobster" }));
  assert.match(result.text, /behind Nemo/);
  assert.equal(calls, 0);
});

test("exit removes only a Dory-owned binding", async () => {
  const doryRecord = {
    bindingId: "nemo:1234",
    targetSessionKey: "agent:dory:dory:one",
    conversation: { channel: "telegram", accountId: "nemo", conversationId: "1234" },
    metadata: { doryMode: true },
  };
  let unbindInput;
  const controller = createDoryModeController({
    createBinding: async () => null,
    resolveBinding: () => doryRecord,
    unbindBinding: async (input) => {
      unbindInput = input;
      return [doryRecord];
    },
  });
  const result = await controller.exit(nemoContext());
  assert.deepEqual(unbindInput, { bindingId: "nemo:1234", scope: doryRecord.conversation, reason: "dory-exit" });
  assert.match(result.text, /Back to Nemo/);
});

test("exit leaves unrelated bindings alone", async () => {
  let calls = 0;
  const controller = createDoryModeController({
    createBinding: async () => null,
    resolveBinding: () => ({
      bindingId: "other",
      targetSessionKey: "agent:other:session:one",
      metadata: {},
    }),
    unbindBinding: async () => {
      calls += 1;
      return [];
    },
  });
  const result = await controller.exit(nemoContext());
  assert.match(result.text, /Already swimming with Nemo/);
  assert.equal(calls, 0);
});

test("Dory binding detection requires both Dory ownership and plugin metadata", () => {
  assert.equal(
    isDoryBinding({ targetSessionKey: "agent:dory:dory:one", metadata: { doryMode: true } }),
    true,
  );
  assert.equal(isDoryBinding({ targetSessionKey: "agent:dory:dory:one", metadata: {} }), false);
  assert.equal(
    isDoryBinding({ targetSessionKey: "agent:other:dory:one", metadata: { doryMode: true } }),
    false,
  );
});

test("resolves installed iMessage DM and group command shapes to their routing ids", () => {
  assert.deepEqual(resolveIMessageConversation(seanContext()), {
    channel: "imessage",
    accountId: "default",
    conversationId: "+15555550123",
  });
  assert.equal(resolveIMessageConversation(seanContext({ from: "auto:+15555550123", to: "chat_id:42" }))?.conversationId, "+15555550123");
  assert.equal(resolveIMessageConversation(seanContext({ from: "imessage:group:30", to: "chat_id:30" }))?.conversationId, "30");
  assert.equal(resolveIMessageConversation(seanContext({ from: "imessage:group:30", to: "chat_id:31" })), null);
  assert.equal(resolveIMessageConversation(seanContext({ from: "", to: "chat_id:42" })), null);
  assert.equal(resolveIMessageConversation(seanContext({ from: "", to: "imessage:+15555550123" }))?.conversationId, "+15555550123");
  assert.equal(resolveIMessageConversation(seanContext({ to: "garbage", from: "also garbage" })), null);
});

test("guest Nemo binding is fresh, isolated, and scoped to the current chat", async () => {
  const created = [];
  const controller = createNemoChatController({
    randomUUID: () => "ONE",
    createBinding: async (input) => {
      created.push(input);
      return { bindingId: "b-1", ...input };
    },
    resolveBinding: async () => null,
    unbindBinding: async () => [],
  });
  const result = await controller.enter(seanContext());
  assert.match(result.text, /separate guest Nemo/);
  assert.equal(created[0].targetSessionKey, "agent:nemo-guest:nemo:one");
  assert.equal(created[0].conversation.conversationId, "+15555550123");
  assert.equal(created[0].metadata.guestNemoMode, true);
  assert.equal(created[0].ttlMs, undefined);
});

test("guest Nemo also handles an ordinary Sean Telegram chat", async () => {
  let bound;
  const controller = createNemoChatController({
    createBinding: async (input) => (bound = { bindingId: "b-1", ...input }),
    resolveBinding: async () => null,
    unbindBinding: async () => [],
  });
  await controller.enter(seanContext({
    channel: "telegram", accountId: "mainelobster", to: "telegram:1234",
  }));
  assert.equal(bound?.conversation.channel, "telegram");
  assert.equal(bound?.conversation.conversationId, "1234");
});

test("guest Nemo refuses unsafe config, non-Sean routes, and unrelated bindings", async () => {
  let binds = 0;
  let current = null;
  const controller = createNemoChatController({
    createBinding: async () => { binds++; return null; },
    resolveBinding: async () => current,
    unbindBinding: async () => [],
  });
  const unsafe = structuredClone(guestConfig);
  unsafe.agents.entries["nemo-guest"].workspace = "/private/nemo/guest";
  assert.equal(isGuestNemoConfigured(unsafe), false);
  unsafe.agents.entries["nemo-guest"].workspace = "/private";
  assert.equal(isGuestNemoConfigured(unsafe), false);
  assert.match((await controller.enter(seanContext({ config: unsafe }))).text, /isn't configured/);
  current = { bindingId: "other", targetSessionKey: "agent:other:session:x" };
  assert.match((await controller.enter(seanContext())).text, /another active binding/);
  current = null;
  assert.match((await controller.enter(seanContext({ agentId: "another" }))).text, /Sean chats only/);
  assert.equal(binds, 0);
});

test("/sean removes only the guest Nemo binding in its channel/account", async () => {
  const record = {
    bindingId: "b-1",
    targetSessionKey: "agent:nemo-guest:nemo:one",
    conversation: { channel: "imessage", accountId: "default", conversationId: "+15555550123" },
    metadata: { boundBy: "dory-mode", guestNemoMode: true },
  };
  let unbindInput;
  const controller = createNemoChatController({
    createBinding: async () => null,
    resolveBinding: async () => record,
    unbindBinding: async (input) => { unbindInput = input; return [record]; },
  });
  assert.equal(isGuestNemoBinding(record), true);
  assert.match((await controller.exit(seanContext())).text, /Back to Sean/);
  assert.deepEqual(unbindInput, {
    bindingId: "b-1",
    scope: record.conversation,
    reason: "guest-nemo-exit",
  });
});

test("/sean will not remove a Dory or unrelated binding", async () => {
  let unbinds = 0;
  const controller = createNemoChatController({
    createBinding: async () => null,
    resolveBinding: async () => ({
      bindingId: "dory",
      targetSessionKey: "agent:dory:dory:one",
      metadata: { doryMode: true },
    }),
    unbindBinding: async () => { unbinds++; return []; },
  });
  assert.match((await controller.exit(seanContext())).text, /isn't switched/);
  assert.equal(unbinds, 0);
});
