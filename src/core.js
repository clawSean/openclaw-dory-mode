import { randomUUID as nodeRandomUUID } from "node:crypto";

export const DORY_AGENT_ID = "dory";
export const NEMO_TELEGRAM_ACCOUNT_ID = "nemo";
export const DORY_IDLE_TIMEOUT_MS = 48 * 60 * 60 * 1000;
export const NEMO_AGENT_ID = "nemo";
export const SEAN_AGENT_ID = "mainelobster";

function asText(value) {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

export function normalizeTelegramChatId(value) {
  let raw = asText(value);
  if (!raw) return "";

  raw = raw.replace(/^telegram:/i, "");
  raw = raw.replace(/^(group|channel|chat):/i, "");
  const topicIndex = raw.indexOf(":topic:");
  if (topicIndex >= 0) raw = raw.slice(0, topicIndex);

  return /^-?\d+$/.test(raw) ? raw : "";
}

function normalizeThreadId(value) {
  const text = asText(value);
  return text && text !== "0" ? text : "";
}

export function resolveTelegramConversation(ctx = {}) {
  if (asText(ctx.channel).toLowerCase() !== "telegram") return null;

  const chatId = [ctx.to, ctx.from, ctx.channelId]
    .map((candidate) => normalizeTelegramChatId(candidate))
    .find(Boolean);
  if (!chatId) return null;

  const threadId = normalizeThreadId(ctx.messageThreadId);
  return {
    channel: "telegram",
    accountId: asText(ctx.accountId) || "default",
    conversationId: threadId ? `${chatId}:topic:${threadId}` : chatId,
    parentConversationId: chatId,
  };
}

function normalizeIMessageConversationId(value) {
  let raw = asText(value);
  if (!raw) return "";
  raw = raw.replace(/^(imessage|sms|auto):/i, "");
  const group = raw.match(/^group:(\d+)$/i);
  if (group) return group[1];
  const chatId = raw.match(/^(?:chat_id|chatid|chat):(\d+)$/i);
  if (chatId) return chatId[1];
  const chatGuid = raw.match(/^(?:chat_guid|chatguid|guid):(.+)$/i);
  if (chatGuid) return chatGuid[1];
  const chatIdentifier = raw.match(/^(?:chat_identifier|chatidentifier|chatident):(.+)$/i);
  if (chatIdentifier) return chatIdentifier[1];
  if (/^\+\d{8,15}$/.test(raw)) return raw;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return raw.toLowerCase();
  return "";
}

function normalizeIMessageDirectHandle(value) {
  const raw = asText(value).replace(/^(imessage|sms|auto):/i, "");
  if (/^\+\d{8,15}$/.test(raw)) return raw;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return raw.toLowerCase();
  return "";
}

export function resolveIMessageConversation(ctx = {}) {
  if (asText(ctx.channel).toLowerCase() !== "imessage") return null;
  const from = asText(ctx.from);
  let conversationId = "";
  if (/^imessage:group:/i.test(from)) {
    const groupId = normalizeIMessageConversationId(from);
    const targetId = normalizeIMessageConversationId(ctx.to);
    if (/^\d+$/.test(groupId) && (!targetId || targetId === groupId)) {
      conversationId = groupId;
    }
  } else {
    // On current iMessage DM ingress, To is often chat_id:<row>, while From
    // is the routing handle. Binding to the chat row would miss the DM route.
    conversationId = normalizeIMessageDirectHandle(from);
    if (!from) conversationId = normalizeIMessageDirectHandle(ctx.to);
  }
  if (!conversationId) return null;
  return {
    channel: "imessage",
    accountId: asText(ctx.accountId) || "default",
    conversationId,
  };
}

export function resolveSeanConversation(ctx = {}) {
  return resolveTelegramConversation(ctx) ?? resolveIMessageConversation(ctx);
}

export function buildDorySessionKey(randomUUID = nodeRandomUUID) {
  const activationId = asText(randomUUID()).toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!activationId) throw new Error("Dory activation did not produce a usable session id");
  return {
    activationId,
    sessionKey: `agent:${DORY_AGENT_ID}:dory:${activationId}`,
  };
}

export function isDoryBinding(record) {
  return Boolean(
    record &&
      asText(record.targetSessionKey).startsWith(`agent:${DORY_AGENT_ID}:`) &&
      record.metadata?.doryMode === true,
  );
}

export function isNemoBinding(record) {
  return Boolean(record && record.metadata?.boundBy === "dory-mode" && (
    (asText(record.targetSessionKey).startsWith("agent:nemo:") && record.metadata?.nemoMode === true) ||
    (asText(record.targetSessionKey).startsWith("agent:nemo-guest:") && record.metadata?.guestNemoMode === true)
  ));
}

export function isNemoConfigured(config) {
  const nemo = config?.agents?.entries?.nemo;
  return Boolean(nemo?.workspace && nemo?.agentDir && nemo?.model?.primary);
}

// One-time operator-selected route migration. Never reads or copies transcripts.
export async function migrateNemoBinding(service, conversation) {
  const current = await service.resolveByConversationAsync(conversation);
  if (!isNemoBinding(current) || !current.targetSessionKey.startsWith("agent:nemo-guest:")) return false;
  const targetSessionKey = current.targetSessionKey.replace("agent:nemo-guest:", "agent:nemo:");
  const metadata = { ...current.metadata, agentId: NEMO_AGENT_ID, label: "Nemo", nemoMode: true };
  delete metadata.guestNemoMode;
  const result = await service.bind({ targetSessionKey, targetKind: "session", conversation,
    placement: "current", metadata });
  if (result?.targetSessionKey !== targetSessionKey) throw new Error("Nemo migration not confirmed");
  return true;
}

function resolveSurface(ctx) {
  const conversation = resolveTelegramConversation(ctx);
  if (!conversation) {
    return {
      error: "🐟 Dory mode needs a Telegram DM, group, or topic it can identify.",
    };
  }
  if (conversation.accountId !== NEMO_TELEGRAM_ACCOUNT_ID) {
    return {
      error: "🐟 Dory lives behind Nemo. Open Nemo's Telegram bot and use /dory there.",
    };
  }
  return { conversation };
}

export function createDoryModeController({
  createBinding,
  resolveBinding,
  unbindBinding,
  randomUUID = nodeRandomUUID,
} = {}) {
  if (typeof createBinding !== "function") throw new TypeError("createBinding is required");
  if (typeof resolveBinding !== "function") throw new TypeError("resolveBinding is required");
  if (typeof unbindBinding !== "function") throw new TypeError("unbindBinding is required");

  return {
    async enter(ctx = {}) {
      const surface = resolveSurface(ctx);
      if (surface.error) return { text: surface.error };

      const { activationId, sessionKey } = buildDorySessionKey(randomUUID);
      const record = await createBinding({
        targetSessionKey: sessionKey,
        targetKind: "session",
        conversation: surface.conversation,
        placement: "current",
        ttlMs: DORY_IDLE_TIMEOUT_MS,
        metadata: {
          agentId: DORY_AGENT_ID,
          label: "Dory",
          boundBy: "dory-mode",
          doryMode: true,
          activationId,
          idleTimeoutMs: DORY_IDLE_TIMEOUT_MS,
        },
      });

      if (!record || record.targetSessionKey !== sessionKey) {
        throw new Error("OpenClaw did not confirm the Dory conversation binding");
      }

      return {
        text: "🐟🫧 Dory's here — fresh slate. Use /nemo anytime.",
      };
    },

    async exit(ctx = {}) {
      const surface = resolveSurface(ctx);
      if (surface.error) return { text: surface.error };

      const current = await resolveBinding(surface.conversation);
      if (!isDoryBinding(current)) {
        return { text: "🐠 Already swimming with Nemo." };
      }

      const removed = await unbindBinding({
        bindingId: current.bindingId,
        scope: current.conversation,
        reason: "dory-exit",
      });
      if (!Array.isArray(removed) || !removed.some((record) => record.bindingId === current.bindingId)) {
        throw new Error("OpenClaw did not confirm removal of the Dory binding");
      }

      return { text: "🐠 Back to Nemo. Dory's swim ends here." };
    },
  };
}

export function createNemoChatController({
  createBinding,
  resolveBinding,
  unbindBinding,
  randomUUID = nodeRandomUUID,
} = {}) {
  if (typeof createBinding !== "function") throw new TypeError("createBinding is required");
  if (typeof resolveBinding !== "function") throw new TypeError("resolveBinding is required");
  if (typeof unbindBinding !== "function") throw new TypeError("unbindBinding is required");

  return {
    async enter(ctx = {}) {
      const conversation = resolveSeanConversation(ctx);
      if (!conversation) return { text: "🐠 /nemo needs an identifiable Telegram or iMessage chat." };
      if (conversation.channel === "telegram" && conversation.accountId === NEMO_TELEGRAM_ACCOUNT_ID) {
        return { text: "🐠 Use /nemo here to leave Dory mode." };
      }
      if (!isNemoConfigured(ctx.config)) {
        return { text: "🐠 Nemo isn't configured yet; this chat stayed with Sean." };
      }

      const current = await resolveBinding(conversation);
      if (isNemoBinding(current)) return { text: "🐠 Already swimming with Nemo. Use /sean to switch back." };
      if (current) return { text: "🐠 This chat has another active binding. Leave it before switching to Nemo." };
      if (asText(ctx.agentId) !== SEAN_AGENT_ID) {
        return { text: "🐠 /nemo switches Sean chats only; this chat wasn't changed." };
      }

      const activationId = asText(randomUUID()).toLowerCase().replace(/[^a-z0-9-]/g, "");
      if (!activationId) throw new Error("Nemo activation did not produce a usable session id");
      const sessionKey = `agent:${NEMO_AGENT_ID}:nemo:${activationId}`;
      const record = await createBinding({
        targetSessionKey: sessionKey,
        targetKind: "session",
        conversation,
        placement: "current",
        metadata: {
          agentId: NEMO_AGENT_ID,
          label: "Nemo",
          boundBy: "dory-mode",
          nemoMode: true,
          activationId,
        },
      });
      if (!record || record.targetSessionKey !== sessionKey) {
        throw new Error("OpenClaw did not confirm the Nemo conversation binding");
      }
      return { text: "🐠 Nemo's here. Use /sean to switch back." };
    },

    async exit(ctx = {}) {
      const conversation = resolveSeanConversation(ctx);
      if (!conversation) return { text: "🦞 /sean needs an identifiable Telegram or iMessage chat." };
      if (conversation.channel === "telegram" && conversation.accountId === NEMO_TELEGRAM_ACCOUNT_ID) {
        return { text: "🦞 /sean works in Sean chats, not Nemo's Telegram bot." };
      }
      const current = await resolveBinding(conversation);
      if (!isNemoBinding(current)) {
        return { text: "🦞 This chat isn't switched to Nemo." };
      }
      const removed = await unbindBinding({
        bindingId: current.bindingId,
        scope: current.conversation,
        reason: "nemo-exit",
      });
      if (!Array.isArray(removed) || !removed.some((record) => record.bindingId === current.bindingId)) {
        throw new Error("OpenClaw did not confirm removal of the Nemo binding");
      }
      return { text: "🦞 Back to Sean." };
    },
  };
}
