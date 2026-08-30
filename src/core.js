import { randomUUID as nodeRandomUUID } from "node:crypto";

export const DORY_AGENT_ID = "dory";
export const NEMO_TELEGRAM_ACCOUNT_ID = "nemo";
export const DORY_IDLE_TIMEOUT_MS = 48 * 60 * 60 * 1000;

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
        text: "🐟🫧 Dory's here — fresh slate. This mode forgets after 48 hours of quiet. Use /nemo anytime.",
      };
    },

    async exit(ctx = {}) {
      const surface = resolveSurface(ctx);
      if (surface.error) return { text: surface.error };

      const current = resolveBinding(surface.conversation);
      if (!isDoryBinding(current)) {
        return { text: "🐠 Already swimming with Nemo." };
      }

      const removed = await unbindBinding({
        bindingId: current.bindingId,
        reason: "dory-exit",
      });
      if (!Array.isArray(removed) || !removed.some((record) => record.bindingId === current.bindingId)) {
        throw new Error("OpenClaw did not confirm removal of the Dory binding");
      }

      return { text: "🐠 Back to Nemo. Dory's swim ends here." };
    },
  };
}
