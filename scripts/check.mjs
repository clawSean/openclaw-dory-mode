import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const files = ["src/core.js", "src/config.js", "src/guest-config.js", "src/index.js", "scripts/apply-live-config.mjs"];
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout);
    process.exit(result.status || 1);
  }
}

const runtimeEntry = await readFile("src/index.js", "utf8");
if (!runtimeEntry.includes("getSessionBindingService")) {
  throw new Error("runtime entry must use the current session binding service");
}
for (const removedExport of [
  "createConversationBindingRecord",
  "resolveConversationBindingRecord",
  "unbindConversationBindingRecord",
]) {
  if (runtimeEntry.includes(removedExport)) {
    throw new Error(`runtime entry still references removed SDK export: ${removedExport}`);
  }
}

const manifest = JSON.parse(await readFile("openclaw.plugin.json", "utf8"));
const pkg = JSON.parse(await readFile("package.json", "utf8"));
if (manifest.id !== "dory-mode") throw new Error("manifest id must be dory-mode");
if (manifest.activation?.onStartup !== true) throw new Error("chat commands require onStartup activation");
if (!["dory", "nemo", "sean"].every((command) => manifest.activation?.onCommands?.includes(command))) {
  throw new Error("manifest must declare all three chat commands");
}
if (!pkg.openclaw?.extensions?.includes("./src/index.js")) {
  throw new Error("package must expose src/index.js to OpenClaw");
}

console.log("Dory static checks passed.");
