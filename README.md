# OpenClaw Dory Mode

[![OpenClaw](https://img.shields.io/badge/OpenClaw-plugin-ef4444)](https://openclaw.ai)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Dory Mode adds two authenticated Telegram commands to OpenClaw:

- `/dory` binds the current conversation to a brand-new session owned by a
  separate Dory agent.
- `/nemo` removes only that Dory binding and returns the conversation to its
  configured agent.

Each activation receives a unique session key, so an old Dory conversation is
never resumed accidentally. The binding rolls off after 48 hours of inactivity
using OpenClaw's native Telegram conversation-binding lifecycle.

## Design

- Uses native runtime conversation bindings; no parallel router or scheduler.
- Works in Telegram DMs, groups, and forum topics.
- Inherits normal OpenClaw sender authorization; the plugin adds no user list.
- Keeps the agent's model in OpenClaw config, not in its identity files.
- Treats "forgetful" as fresh conversational state, not forensic deletion of
  provider logs, channel history, or backups.

## Package layout

- `src/index.js` — OpenClaw command registration.
- `src/core.js` — conversation resolution and binding controller.
- `src/config.js` — idempotent config transformation used by the local rollout.
- `doryspace/` — minimal, model-agnostic Dory workspace.
- `test/` — focused positive and negative tests.

## Validation

```bash
npm test
openclaw plugins doctor
openclaw config validate
```

This repository contains no Telegram tokens, user IDs, or private conversation
fixtures.
