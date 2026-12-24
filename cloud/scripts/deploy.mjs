import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const cloudDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(cloudDir, "..");

function parseEnv(path) {
  const values = {};
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return values;
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    values[key] = value;
  }
  return values;
}

const dotenv = parseEnv(resolve(repoRoot, ".env"));
const workerUrl = (process.env.WORKER_URL || dotenv.WORKER_URL || "").replace(
  /\/$/,
  "",
);

const humanConfirmation =
  (process.env.HUMAN_CONFIRMATION || dotenv.HUMAN_CONFIRMATION || "0") === "1"
    ? "1"
    : "0";

const args = ["wrangler", "deploy", "--var", `HUMAN_CONFIRMATION:${humanConfirmation}`];
if (workerUrl) {
  args.push("--var", `MCP_RESOURCE:${workerUrl}/mcp`);
} else {
  console.log(
    "WORKER_URL is empty. Deploying once so Wrangler can print the Worker URL.",
  );
}

const result = spawnSync("npx", args, {
  cwd: cloudDir,
  stdio: "inherit",
  shell: process.platform === "win32",
});

if ((result.status ?? 1) !== 0) {
  process.exit(result.status ?? 1);
}

if (!workerUrl) {
  console.log(
    "Put the printed Worker URL in .env as WORKER_URL, then run npm run cloud:deploy again.",
  );
}
