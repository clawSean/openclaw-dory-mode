import { getSessionBindingService } from "openclaw/plugin-sdk/conversation-runtime";

import { createDoryModeController } from "./core.js";

export default function register(api) {
  const bindingService = getSessionBindingService();
  const controller = createDoryModeController({
    createBinding: (input) => bindingService.bind(input),
    resolveBinding: (conversation) => bindingService.resolveByConversation(conversation),
    unbindBinding: (input) => bindingService.unbind(input),
  });

  api.registerCommand({
    name: "dory",
    description: "Start a fresh, forgetful Dory session in this Nemo conversation",
    channels: ["telegram"],
    acceptsArgs: false,
    requireAuth: true,
    handler: (ctx) => controller.enter(ctx),
  });

  api.registerCommand({
    name: "nemo",
    description: "Leave Dory mode and return this conversation to Nemo",
    channels: ["telegram"],
    acceptsArgs: false,
    requireAuth: true,
    handler: (ctx) => controller.exit(ctx),
  });

  api.logger?.info?.("[dory-mode] Loaded: /dory enters a fresh Dory session; /nemo returns to Nemo");
}
