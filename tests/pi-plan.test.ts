import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const launcher = path.join(root, "bin/pi-plan");

// Pi reads HOME for its agent dir. A temporary HOME keeps bin/pi-planner on the
// planner seat path instead of the pass-through that a pinned agent dir takes.
function launch(args: string[]): string[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-plan-"));
  try {
    const cli = path.join(dir, "cli.js");
    fs.writeFileSync(
      cli,
      `#!/usr/bin/env node\nconsole.log(JSON.stringify(process.argv.slice(2)));\n`,
    );
    fs.chmodSync(cli, 0o755);
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (value === undefined) continue;
      if (key === "PI_CODING_AGENT_DIR" || key === "PI_OFFLINE" || key === "PI_TELEMETRY") continue;
      env[key] = value;
    }
    env.PI_PLANNER_CLI = cli;
    env.HOME = dir;
    const out = execFileSync(launcher, args, { env, encoding: "utf8" });
    return JSON.parse(out) as string[];
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("pi-plan runs the planner seat on Kimi and keeps the launcher flags", () => {
  const argv = launch(["--version"]);
  assert.deepEqual(argv.slice(0, 2), ["--model", "opencode-go/kimi-k3.1-pro"]);
  assert.deepEqual(argv.slice(2), ["--version", "--exclude-tools", "subagent"]);
});

test("pi-plan keeps every form of a caller's --model", () => {
  for (const args of [
    ["--model", "caller/model", "-p", "hi"],
    ["--model=caller/model", "-p", "hi"],
  ]) {
    const argv = launch(args);
    assert.ok(!argv.includes("opencode-go/kimi-k3.1-pro"), argv.join(" "));
    assert.ok(
      argv.includes("caller/model") || argv.includes("--model=caller/model"),
      argv.join(" "),
    );
    assert.deepEqual(argv.slice(-2), ["--exclude-tools", "subagent"]);
  }
});

test("pi-plan keeps the caller's exclude-tools value and adds subagent", () => {
  const argv = launch(["--exclude-tools", "read"]);
  assert.deepEqual(argv.slice(0, 2), ["--model", "opencode-go/kimi-k3.1-pro"]);
  assert.deepEqual(argv.slice(2), ["--exclude-tools", "read,subagent"]);
});
