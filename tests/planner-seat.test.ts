import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import observer from "../extensions/ringmaster-observer.ts";
import { fire } from "../lib/ringmaster-fire.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const launcher = path.join(root, "bin/pi-planner");

function tmp(t: test.TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-planner-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function recorder(dir: string): { cli: string; record: string } {
  const cli = path.join(dir, "cli.js");
  const record = path.join(dir, "record.json");
  fs.writeFileSync(cli, `#!/usr/bin/env node
import fs from "node:fs";
fs.writeFileSync(process.env.PI_PLANNER_RECORD, JSON.stringify({
  argv: process.argv.slice(2),
  telemetry: Object.hasOwn(process.env, "PI_TELEMETRY") ? process.env.PI_TELEMETRY : null,
  offline: Object.hasOwn(process.env, "PI_OFFLINE") ? process.env.PI_OFFLINE : null,
}));
`);
  fs.chmodSync(cli, 0o755);
  return { cli, record };
}

function launch(dir: string, args: string[], extra: Record<string, string> = {}) {
  const { cli, record } = recorder(dir);
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== "PI_CODING_AGENT_DIR" && key !== "PI_OFFLINE" && key !== "PI_TELEMETRY") {
      env[key] = value;
    }
  }
  env.PI_PLANNER_CLI = cli;
  env.PI_PLANNER_RECORD = record;
  env.HOME = dir;
  Object.assign(env, extra);
  execFileSync(launcher, args, { env });
  return JSON.parse(fs.readFileSync(record, "utf8")) as {
    argv: string[];
    telemetry: string | null;
    offline: string | null;
  };
}

test("a planner launch forces telemetry off, offline on, and excludes subagent", (t) => {
  const got = launch(tmp(t), ["--version"], { PI_TELEMETRY: "1" });
  assert.equal(got.telemetry, "0");
  assert.equal(got.offline, "1");
  assert.deepEqual(got.argv, ["--version", "--exclude-tools", "subagent"]);
});

test("an existing exclude list keeps subagent on the value pi will use", (t) => {
  const got = launch(tmp(t), ["--exclude-tools", "bash", "-xt", "edit", "-p", "hi"]);
  assert.deepEqual(got.argv, ["--exclude-tools", "bash,subagent", "-xt", "edit,subagent", "-p", "hi"]);
});

test("exclude-tools is inserted before --", (t) => {
  const got = launch(tmp(t), ["-p", "hi", "--", "--exclude-tools", "bash"]);
  assert.deepEqual(got.argv, ["-p", "hi", "--exclude-tools", "subagent", "--", "--exclude-tools", "bash"]);
});

test("package, config, mcp, and auth stay online and keep their argv", (t) => {
  const dir = tmp(t);
  for (const cmd of ["install", "update", "remove", "uninstall", "list", "config", "mcp", "auth"]) {
    const got = launch(dir, [cmd, "source"], { PI_OFFLINE: "1", PI_TELEMETRY: "1" });
    assert.equal(got.telemetry, "0", cmd);
    assert.equal(got.offline, null, cmd);
    assert.deepEqual(got.argv, [cmd, "source"], cmd);
  }
});

test("a pigeon agent dir is passed through unchanged", (t) => {
  const dir = tmp(t);
  const got = launch(dir, ["--version"], {
    PI_CODING_AGENT_DIR: path.join(dir, "pigeon-pi-agent"),
    PI_TELEMETRY: "1",
    PI_OFFLINE: "1",
  });
  assert.equal(got.telemetry, "1");
  assert.equal(got.offline, "1");
  assert.deepEqual(got.argv, ["--version"]);
});

test("the planner agent dir, including a trailing slash, is the planner seat", (t) => {
  const dir = tmp(t);
  const got = launch(dir, [], { PI_CODING_AGENT_DIR: path.join(dir, ".pi/agent/") });
  assert.equal(got.offline, "1");
  assert.deepEqual(got.argv, ["--exclude-tools", "subagent"]);
});

test("install.sh wraps pi after npm i -g and before package installs", () => {
  const install = fs.readFileSync(path.join(root, "install.sh"), "utf8");
  const npm = install.indexOf('npm i -g "${PI_PACKAGE}@${PI_VERSION}"');
  const wrap = install.indexOf('exec $(printf \'%q\' "$REPO/bin/pi-planner")');
  const firstInstall = install.indexOf("env -u PI_OFFLINE pi install ");
  assert.ok(npm !== -1 && wrap !== -1 && firstInstall !== -1);
  assert.ok(npm < wrap && wrap < firstInstall);
  assert.equal(install.match(/env -u PI_OFFLINE pi install /g)?.length, 4);
  assert.match(install, /PI_VERSION="\$\{PI_VERSION:-0\.99\.1\}"/);
});

test("both host files turn install telemetry off", () => {
  for (const host of ["settings/hosts/example.json", "settings/hosts/machina.json"]) {
    const settings = JSON.parse(fs.readFileSync(path.join(root, host), "utf8"));
    assert.equal(settings.enableInstallTelemetry, false, host);
  }
});

function pythonRecorder(dir: string): string {
  const script = path.join(dir, "emit.py");
  fs.writeFileSync(script, `import json, os, sys
open(os.environ["FIRE_RECORD"], "w").write(json.dumps({
  "argv": sys.argv[1:],
  "stdin": sys.stdin.read(),
  "xdg": os.environ.get("XDG_STATE_HOME"),
}))
`);
  return script;
}

function withFire<T>(dir: string, extra: Record<string, string | undefined>, fn: () => T): { result: T; row: { argv: string[]; stdin: string; xdg: string | null } } {
  const record = path.join(dir, "fire.json");
  const previous = {
    PIGEON_RINGMASTER_FIRE: process.env.PIGEON_RINGMASTER_FIRE,
    PIGEON_RINGMASTER_STATE_HOME: process.env.PIGEON_RINGMASTER_STATE_HOME,
    XDG_STATE_HOME: process.env.XDG_STATE_HOME,
    FIRE_RECORD: process.env.FIRE_RECORD,
  };
  process.env.PIGEON_RINGMASTER_FIRE = pythonRecorder(dir);
  process.env.FIRE_RECORD = record;
  for (const [key, value] of Object.entries(extra)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    const result = fn();
    return { result, row: JSON.parse(fs.readFileSync(record, "utf8")) };
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("the planner emitter names seat planner and leaves XDG_STATE_HOME alone", (t) => {
  const dir = tmp(t);
  const { row } = withFire(dir, { PIGEON_RINGMASTER_STATE_HOME: undefined, XDG_STATE_HOME: "/kept" }, () => {
    fire("pi", "SessionStart", { session_id: "s1", cwd: "/work" });
  });
  assert.deepEqual(row.argv, ["pi", "planner", "SessionStart"]);
  assert.equal(row.xdg, "/kept");
  assert.deepEqual(JSON.parse(row.stdin), { hook_event_name: "SessionStart", session_id: "s1", cwd: "/work" });
});

test("PIGEON_RINGMASTER_STATE_HOME overrides XDG_STATE_HOME", (t) => {
  const dir = tmp(t);
  const { row } = withFire(dir, { PIGEON_RINGMASTER_STATE_HOME: "/state", XDG_STATE_HOME: "/kept" }, () => {
    fire("pi", "SessionEnd", { session_id: "s1" });
  });
  assert.equal(row.xdg, "/state");
  assert.equal(row.argv[1], "planner");
});

test("a missing emitter and circular tool input fail open", () => {
  const previous = process.env.PIGEON_RINGMASTER_FIRE;
  process.env.PIGEON_RINGMASTER_FIRE = path.join(os.tmpdir(), "pi-planner-missing.py");
  try {
    assert.doesNotThrow(() => fire("pi", "SessionStart", { session_id: "s" }));
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    assert.doesNotThrow(() => fire("pi", "PreToolUse", { tool_input: circular }));
  } finally {
    if (previous === undefined) delete process.env.PIGEON_RINGMASTER_FIRE;
    else process.env.PIGEON_RINGMASTER_FIRE = previous;
  }
});

test("SessionEnd carries the session file only when the planner quits", (t) => {
  const dir = tmp(t);
  const handlers = new Map<string, (event: unknown, ctx: unknown) => void>();
  observer({
    on(event: string, handler: (event: unknown, ctx: unknown) => void) {
      handlers.set(event, handler);
      return () => undefined;
    },
  });
  const ctx = {
    cwd: "/work",
    sessionManager: {
      getSessionId: () => "sess-1",
      getSessionFile: () => "/home/planner/.pi/agent/sessions/sess-1.jsonl",
    },
  };
  const shutdown = handlers.get("session_shutdown");
  assert.ok(shutdown);
  const quit = withFire(dir, {}, () => shutdown({ reason: "quit" }, ctx));
  assert.equal(JSON.parse(quit.row.stdin).transcript_path, "/home/planner/.pi/agent/sessions/sess-1.jsonl");
  assert.equal(quit.row.argv[2], "SessionEnd");
  const reload = withFire(dir, {}, () => shutdown({ reason: "reload" }, ctx));
  assert.equal(JSON.parse(reload.row.stdin).transcript_path, undefined);
  const start = handlers.get("session_start");
  assert.ok(start);
  const started = withFire(dir, {}, () => start({ reason: "startup" }, ctx));
  assert.deepEqual(JSON.parse(started.row.stdin), {
    hook_event_name: "SessionStart",
    session_id: "sess-1",
    cwd: "/work",
    source: "startup",
  });
});
