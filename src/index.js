import { getSessionBindingService } from "openclaw/plugin-sdk/session-binding-runtime";

import { createDoryModeController, createNemoChatController } from "./core.js";

export default function register(api) {
  const bindingService = getSessionBindingService();
  const bindings = {
    createBinding: (input) => bindingService.bind(input),
    resolveBinding: (conversation) => bindingService.resolveByConversationAsync(conversation),
    unbindBinding: (input) => bindingService.unbind(input),
  };
  const dory = createDoryModeController(bindings);
  const guestNemo = createNemoChatController(bindings);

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
    description: "Leave Dory on Nemo's bot, or switch a Sean chat to guest Nemo",
    channels: ["telegram", "imessage"],
    acceptsArgs: false,
    requireAuth: true,
    handler: (ctx) =>
      ctx.channel === "telegram" && ctx.accountId === "nemo"
        ? dory.exit(ctx)
        : guestNemo.enter(ctx),
  });

  api.registerCommand({
    name: "sean",
    description: "Return a guest Nemo chat to Sean",
    channels: ["telegram", "imessage"],
    acceptsArgs: false,
    requireAuth: true,
    handler: (ctx) => guestNemo.exit(ctx),
  });

  api.logger?.info?.("[dory-mode] Loaded: /dory, /nemo, and /sean");
}
