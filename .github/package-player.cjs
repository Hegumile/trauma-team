const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(process.argv[2]);
if (fs.existsSync(path.join(root, "developer.local.mjs")) ||
    fs.existsSync(path.join(root, ".git"))) {
  throw new Error("Expected a clean staging directory");
}
fs.writeFileSync(path.join(root, "edition.mjs"), "export const developer = false;\nexport const togglePlayerPreview = null;\n");
for (const [file, name] of [["editor", "CampaignEditor"], ["operations", "OperationEditor"]]) {
  const target = path.join(root, "solo/scripts", file + ".mjs");
  const source = fs.readFileSync(target, "utf8");
  // Keep the shared validation, UI helpers and mission logic.
  const player = source.replace(/\/\/ BEGIN EDITOR\r?\n[\s\S]*?\/\/ END EDITOR/,
    "export const " + name + " = null;");
  if (player === source || player.includes("class " + name)) throw new Error(target);
  fs.writeFileSync(target, player);
  execFileSync(process.execPath, ["--check", target]);
}
