<!-- agent-memory-schema: 1 -->
# Notes index — read this first

Agents: load **this file only**, then the **one** row matching the task. Do not bulk-read notes/.

This file is the **authority for what happens next**. Notes hold conditions; this holds the queue.

## Notes

| Topic | File | Status | One-liner |
|---|---|---|---|
| How to write notes | [README.md](README.md) | meta | layers, front-matter, access rules |
| Routing ladder | [routing-diagnosis.md](routing-diagnosis.md) | sealed | Closed by the translation spec. Sixteen tasks measured; no checker adopted |
| Host | [host-gotchas.md](host-gotchas.md) | sealed | Codex OAuth, tier map, cost divisor, package pins, explore can edit |
| Harness setup | [harness-diagnosis.md](harness-diagnosis.md) | sealed | Stage 4b kept; sections 5, 6, and 9 unrun; section 13 passed |

`Status` must match the `**Status:**` line in the linked file. Mismatch fails the pre-commit check.

## Active next

Ordered. Top row is what the next session picks up. One line each — detail lives in the source note.

| # | Item | Source | Added |
|---|---|---|---|
| 1 | Translation step 2 is graded. Step 3 waits for the next real spec. The session map views in tools/map/SPEC.md stay unbuilt, and the routing suite stays closed. | human | 2026-09-26 |
| 2 | bounded at max loop depth 60 (loop_index 60); wrote docs/specs/index.md, docs/specs/SPEC-0009-run.md, deps.txt, install.sh, README.md, NOTICE, extensions/quota-gate.ts, settings/hosts/machina.json, settings/hosts/example.json, agent/models.json, .pi/agents/implement.md, lib/models.ts, extensions/explain.ts, extensions/bounds.ts, lib/plan.ts, scripts/run-plan.mjs, tests/run-plan-thinking.test.ts, lib/settings-keys.ts, doctor.sh, scripts/pi-rework.ts, tests/bounds-split.test.ts, docs/specs/SPEC-0005-configure-production-harness.md, tests/pi-rework.test.ts, docs/specs/SPEC-0009-migrate-to-gpt6.md; resume from 0.8.0 | SPEC-delegation-ab §3.1 | 2026-09-29 |

`Source` is the note whose pre-committed condition fired, or `human` if you queued it directly.
Close a row by deleting it. Do not leave completed rows with a status marker — the queue is not a log.

## Do not

Standing constraints. These bind every session in this repo until removed here.

- The quota gate is installed. Do not add another extension; the ringmaster observer (2026-12-07, Lucas's pi-planner-observer decision) is the one exception. Sections 5 and 6 stay unrun. The routing suite stays closed.
- A prompt that adds a file under extensions/, or that names two or more harness stages, is pinned to openai-codex/gpt-5.6-sol. pi-smart-router was removed on 2026-12-07 (Lucas: pigeon is the dispatcher), and no router package is installed.

## Glossary (optional)

Project-specific verdicts, modes, and label names. If a label appears in a note's front-matter or in a routing question, it belongs here.

| Name | Means |
|---|---|
| Pass | Visible and held-out both exit 0 with at least one passing test, and the run was not stopped |
| Loud fail | Visible and held-out both fail to pass, and the run was not stopped |
| Silent fail | Visible passes and held-out does not, and the run was not stopped |
| Odd | Held-out passes and visible does not, and the run was not stopped |
| censored | The run stopped on a bound, pin, wall, or spawn |

## Verified

Checked 2026-09-26 against `@earendil-works/pi-coding-agent` 0.87.0. No fallback from the spec table was required. Print mode overwrites a returned exit code, so a headless hold uses `process.exit(75)`.

- ExtensionAPI is the imported extension type. `ctx.model.provider` is the provider id. `getApiKeyForProvider` returns `Promise<string | undefined>` and the gate does not refresh. `hasUI` is boolean and false in print mode. `ctx.ui.confirm(title, message)` returns `Promise<boolean>`; an optional dialog-options argument exists. `ctx.ui.notify(message, type?)` accepts `"warning"`. `after_provider_response` is `{ status, headers }`. `message_end` is awaited and the role is `message.role`. `before_agent_start` is awaited before inference. `agent_end` is `{ messages }` with no error object; status is joined from the preceding response onto `errorMessage`. `appendEntry(customType, data)` writes a session entry. The live token's account claim is `https://api.openai.com/auth` → `chatgpt_account_id`.
