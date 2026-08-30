import {
  createConversationBindingRecord,
  resolveConversationBindingRecord,
  unbindConversationBindingRecord,
} from "openclaw/plugin-sdk/conversation-runtime";

import { createDoryModeController } from "./core.js";

export default function register(api) {
  const controller = createDoryModeController({
    createBinding: createConversationBindingRecord,
    resolveBinding: resolveConversationBindingRecord,
    unbindBinding: unbindConversationBindingRecord,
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
