// SPDX-FileCopyrightText: 2026 LMotaWiele
// SPDX-License-Identifier: Apache-2.0

import { spawnSync } from "node:child_process";
import { homedir } from "node:os";

// Planner seat. The worker copy returns unless PIGEON_RINGMASTER_FIRE is set
// and always passes seat "worker". Planners have neither that variable nor a
// per-attempt fire log, so rows go to the state directory the sweep reads.
export function fire(cli, event, payload) {
  const emitter = process.env.PIGEON_RINGMASTER_FIRE
    || `${homedir()}/.local/share/ringmaster/hooks/ringmaster_fire.py`;
  const env = { ...process.env };
  if (process.env.PIGEON_RINGMASTER_STATE_HOME) {
    env.XDG_STATE_HOME = process.env.PIGEON_RINGMASTER_STATE_HOME;
  }
  try {
    spawnSync("python3", [emitter, cli, "planner", event], {
      input: JSON.stringify({ hook_event_name: event, ...payload }),
      stdio: ["pipe", "ignore", "ignore"],
      env,
      // Allow for Python startup in addition to Ringmaster's own 45 ms budget.
      timeout: 150,
      killSignal: "SIGKILL",
    });
  } catch {
    // Circular tool data and subprocess failures are never planner failures.
  }
}
