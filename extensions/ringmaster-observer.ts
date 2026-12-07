// SPDX-FileCopyrightText: 2026 LMotaWiele
// SPDX-License-Identifier: Apache-2.0

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import path from "node:path";
import { fire } from "../lib/ringmaster-fire.mjs";

export default function observer(pi: ExtensionAPI) {
  const emit = (event: string, ctx: ExtensionContext, fields = {}) => {
    fire("pi", event, { session_id: ctx.sessionManager.getSessionId(), cwd: ctx.cwd, ...fields });
  };
  pi.on("session_start", (event, ctx) => emit("SessionStart", ctx, { source: event.reason }));
  pi.on("tool_call", (event, ctx) => emit("PreToolUse", ctx, {
    tool_name: event.toolName, tool_input: event.input, tool_use_id: event.toolCallId,
  }));
  pi.on("tool_result", (event, ctx) => emit("PostToolUse", ctx, {
    tool_name: event.toolName, tool_input: event.input, tool_use_id: event.toolCallId,
  }));
  pi.on("session_shutdown", (event, ctx) => {
    const fields: { transcript_path?: string } = {};
    // Only a quit has a finished session file. A transcript_path on reload, new,
    // resume, or fork would start observe on a live session, and the sessionend
    // row would mark it ended for the next sweep.
    if (event.reason === "quit") {
      const transcript = ctx.sessionManager.getSessionFile();
      if (transcript && path.isAbsolute(transcript)) fields.transcript_path = transcript;
    }
    emit("SessionEnd", ctx, fields);
  });
}
