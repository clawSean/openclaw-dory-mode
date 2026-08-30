import { chmod, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { applyDoryConfig } from "../src/config.js";

const configPath = path.resolve(process.argv[2] || "");
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(process.argv[3] || path.dirname(scriptDir));

if (!process.argv[2]) {
  throw new Error("Usage: node scripts/apply-live-config.mjs <openclaw.json> [plugin-root]");
}

const stateDir = path.dirname(configPath);
const raw = await readFile(configPath, "utf8");
const original = JSON.parse(raw);
const updated = applyDoryConfig(original, {
  pluginRoot,
  doryWorkspace: path.join(pluginRoot, "doryspace"),
  doryAgentDir: path.join(stateDir, "agents", "dory", "agent"),
});
const next = `${JSON.stringify(updated, null, 2)}\n`;

if (next === raw) {
  console.log("Dory config already current.");
  process.exit(0);
}

const currentStat = await stat(configPath);
const tempPath = `${configPath}.dory-${process.pid}.tmp`;
await writeFile(tempPath, next, { mode: currentStat.mode });
await chmod(tempPath, currentStat.mode);
await rename(tempPath, configPath);
console.log("Dory config applied atomically.");
