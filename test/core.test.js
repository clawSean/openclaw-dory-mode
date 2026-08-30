import assert from "node:assert/strict";
import test from "node:test";

import {
  DORY_IDLE_TIMEOUT_MS,
  buildDorySessionKey,
  createDoryModeController,
  isDoryBinding,
  resolveTelegramConversation,
} from "../src/core.js";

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
  assert.deepEqual(unbindInput, { bindingId: "nemo:1234", reason: "dory-exit" });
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
