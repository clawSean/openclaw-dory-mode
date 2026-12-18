# OpenClaw Dory Mode

[![OpenClaw](https://img.shields.io/badge/OpenClaw-plugin-ef4444)](https://openclaw.ai)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Dory Mode registers three authenticated commands:

- `/dory` starts a fresh Dory session on Nemo's Telegram account.
- `/nemo` exits Dory on Nemo's Telegram account. In ordinary Sean Telegram or
  iMessage chats, it switches the whole conversation to the same Nemo agent used by its own bot.
- `/sean` removes only the Nemo binding and returns that conversation to
  its configured Sean route.

Each activation gets a unique session key, so an old Dory or Nemo session
is never resumed by a new switch. Binding expiry follows the channel's runtime
idle policy. A `ttlMs` requested by the older Dory command is not enforced by
the current Telegram adapter; do not assume a 48-hour rollover.

## Design

- Uses native runtime conversation bindings; no parallel router or scheduler.
- Nemo works in Sean-owned Telegram DMs/groups/topics and iMessage
  DMs/groups. A group switch changes the route for the entire group.
- One `nemo` agent, workspace and memory scope serves both entry points.
  Old guest conversation bindings can be migrated through the supported binding service.
- Nemo supports workspace-confined files, Nemo-owned memory search and
  authorized messaging, public web/PDF research, image generation, and a compact
  creative/diagram skill set. Shell, process control and host administration stay denied.
  Memory indexes workspace memory files only, with no extra paths or session corpus.
  Existing private memory archives are preserved outside the shared workspace.
- Switching refuses to replace an unrelated active conversation binding.
- Inherits normal OpenClaw sender authorization; the plugin adds no user list.
- Keeps the agent's model in OpenClaw config, not in its identity files.
- Treats "forgetful" as fresh conversational state, not forensic deletion of
  provider logs, channel history, or backups.

## Package layout

- `src/index.js` — OpenClaw command registration.
- `src/core.js` — conversation resolution and binding controller.
- `src/config.js` — legacy Dory config transformation used by the initial rollout.
- `src/nemo-config.js` — pure, idempotent Nemo config config transformation;
  it does not write or activate live config.
- `doryspace/` — minimal, model-agnostic Dory workspace.
- `nemospace/` — canonical shared Nemo workspace.
- `test/` — focused positive and negative tests.

## Validation

```bash
npm test
openclaw plugins doctor
openclaw config validate
```

Changing the plugin's source does not activate new commands in a running
Gateway. OpenClaw's external-source `plugins reload dory-mode` path can replace
this plugin without restarting the Gateway; changing the agent configuration
is a separate, reviewable operation. This repository contains no channel
tokens, user IDs, or private conversation fixtures.
