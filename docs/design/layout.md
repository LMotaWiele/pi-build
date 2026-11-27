<!-- SPDX-FileCopyrightText: 2026 LMotaWiele -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
# Project layout

The standard project tree that `AGENTS.md` files name by bucket. Read it when creating a module, adding a top-level directory, or deciding where a file belongs. Moved here from the always-loaded `~/AGENTS.md` on 2026-11-27 (refinement pass 2 catch-up, card S2: 337 tokens loaded 86 times in 30 days, 8% relevant).

```
project/
├── AGENTS.md              # this file
├── README.md              # human: what this is + how to run
├── pyproject.toml         # Python project (init: >=3.12, hatchling)
├── .venv/                 # local venv (init: Python 3.12; gitignored)
├── CHANGELOG.md           # optional
├── src/<package>/         # production code only
├── tests/                 # mirrors src/ one-to-one
├── scripts/               # runnable one-offs — never imported by src/
├── notebooks/             # demos/experiments — not production logic
├── docs/design/           # ADRs / design ("why") — sealed authority
├── docs/                  # other topics by folder
├── bench/                 # optional evals (runs|analysis|ref)
├── .agent/skills/         # shared SKILL.md (harness-agnostic)
├── .agent/notes/          # optional durable findings (see rule 7)
├── .agent/explain/        # walkthroughs the harness writes for the human — never written by hand
├── .pi/settings.json      # harness wiring: project overrides only
├── .pi/agents/            # subagent definitions (tier → pinned model)
├── .pi/extensions/        # project-local extensions, if any
└── .mcp.json              # optional extra MCP
```

## Why these buckets

| Path | Why |
|------|-----|
| `src/<package>/` | Single home for production code; scaffolding stays mechanical. |
| `tests/` mirror | Fixed mapping so new-module skills generate both halves without guessing. |
| `scripts/` vs `notebooks/` | Scripts are re-runnable automation; notebooks are demos and experiments. Splitting avoids a catch-all dump. |
| `docs/design/` | ADRs and design docs: planners look here for prior decisions before proposing new architecture. |
| `.agent/skills/` | Shared skills once, not cloned under every harness. |
| `.pi/` vs `.agent/` | Model routing and permissions differ per harness; knowledge should not. |

The rationale rows come from agent-orchestration-harness `docs/design/layout.md`.
