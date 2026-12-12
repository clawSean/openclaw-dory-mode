import { getSessionBindingService } from "openclaw/plugin-sdk/session-binding-runtime";

import { createDoryModeController, createNemoChatController, migrateNemoBinding } from "./core.js";

export default function register(api) {
  const bindingService = getSessionBindingService();
  const bindings = {
    createBinding: (input) => bindingService.bind(input),
    resolveBinding: (conversation) => bindingService.resolveByConversationAsync(conversation),
    unbindBinding: (input) => bindingService.unbind(input),
  };
  let migrationTimer;
  api.registerService({
    id: "nemo-route-consolidation",
    start() {
      // Channel adapters start after plugin services. Do not block generation
      // activation on a binding mutation against the retiring channel owner.
      migrationTimer = setTimeout(async () => {
        migrationTimer = undefined;
        for (const conversation of api.pluginConfig?.migrateNemoConversations ?? []) {
          try {
            const migrated = await migrateNemoBinding(getSessionBindingService(), conversation);
            api.logger?.info?.(`[dory-mode] Nemo route consolidation: ${migrated ? "migrated" : "already settled"} ${conversation.conversationId}`);
          } catch (error) {
            // Never replay an uncertain write. Operator inspects before retry.
            api.logger?.error?.(`[dory-mode] Nemo route consolidation failed: ${error.message}`);
          }
        }
      }, 3000);
    },
    stop() { clearTimeout(migrationTimer); migrationTimer = undefined; },
  });
  const dory = createDoryModeController(bindings);
  const nemo = createNemoChatController(bindings);

  api.registerCommand({
    name: "dory",
    description: "Start a fresh, forgetful Dory session in this Nemo conversation",
    channels: ["telegram"],
    acceptsArgs: false,
    requireAuth: true,
    handler: (ctx) => dory.enter(ctx),
  });

  api.registerCommand({
    name: "nemo",
    description: "Leave Dory on Nemo's bot, or switch a Sean chat to Nemo",
    channels: ["telegram", "imessage"],
    acceptsArgs: false,
    requireAuth: true,
    handler: (ctx) =>
      ctx.channel === "telegram" && ctx.accountId === "nemo"
        ? dory.exit(ctx)
        : nemo.enter(ctx),
  });

  api.registerCommand({
    name: "sean",
    description: "Return a Nemo chat to Sean",
    channels: ["telegram", "imessage"],
    acceptsArgs: false,
    requireAuth: true,
    handler: (ctx) => nemo.exit(ctx),
  });

  api.logger?.info?.("[dory-mode] Loaded: /dory, /nemo, and /sean");
}
