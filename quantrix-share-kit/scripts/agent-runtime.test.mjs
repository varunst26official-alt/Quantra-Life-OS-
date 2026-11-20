import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { createAgentRuntime } from "./agent-runtime.mjs";

function makeTempWorkspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "quantrix-runtime-test-"));
}

test("path guards reject traversal, outside absolute paths, excluded dirs, and sensitive files, while normalizing in-workspace absolute paths", () => {
  const dir = makeTempWorkspace();
  try {
    fs.writeFileSync(path.join(dir, "notes.md"), "hello\n", "utf8");
    const runtime = createAgentRuntime({
      getWorkspace: () => dir,
      requestToolApproval: async () => ({ approved: true }),
    });

    assert.throws(() => runtime.resolveWorkspacePath("../outside.txt", { file: true }), /outside/);
    assert.throws(() => runtime.resolveWorkspacePath(path.resolve(dir, "..", "outside.txt"), { file: true }), /outside/);
    assert.throws(() => runtime.resolveWorkspacePath("node_modules/pkg/index.js", { file: true }), /outside/);
    assert.throws(() => runtime.resolveWorkspacePath(".env", { file: true }), /outside/);
    assert.throws(() => runtime.resolveWorkspacePath("secrets.json", { file: true }), /outside/);

    const insideAbs = path.join(dir, "notes.md");
    const resolved = runtime.resolveWorkspacePath(insideAbs, { file: true });
    assert.equal(resolved.relativePath, "notes.md");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("approval decline and timeout prevent tool execution", async () => {
  const dir = makeTempWorkspace();
  try {
    fs.writeFileSync(path.join(dir, "file.txt"), "before", "utf8");
    const runtimeDecline = createAgentRuntime({
      getWorkspace: () => dir,
      requestToolApproval: async (_res, _tool, summary) => {
        assert.match(summary, /Edit file\.txt/);
        return { approved: false, reason: "User denied approval." };
      },
    });

    const controller = new AbortController();
    const declined = await runtimeDecline.executeAgentTool(
      "edit_workspace_file",
      { path: "file.txt", target: "before", replacement: "after" },
      {},
      controller.signal,
      { edit_workspace_file: "ask" },
    );
    assert.equal(declined.approved, false);
    assert.equal(fs.readFileSync(path.join(dir, "file.txt"), "utf8"), "before");

    const runtimeTimeout = createAgentRuntime({
      getWorkspace: () => dir,
      requestToolApproval: async () => ({ approved: false, reason: "User approval timed out." }),
    });
    const timedOut = await runtimeTimeout.executeAgentTool(
      "run_command",
      { command: "Write-Output 'never'" },
      {},
      controller.signal,
      { run_command: "ask" },
    );
    assert.equal(timedOut.approved, false);
    assert.match(timedOut.reason, /timed out/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("cancellation aborts runPowerShellCommand cleanly", async () => {
  const dir = makeTempWorkspace();
  try {
    const runtime = createAgentRuntime({
      getWorkspace: () => dir,
      requestToolApproval: async () => ({ approved: true }),
    });
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      () => runtime.runPowerShellCommand("Write-Output 'hi'", {}, controller.signal),
      /cancelled/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("background task lifecycle supports daemon start, list, and kill", async () => {
  const dir = makeTempWorkspace();
  try {
    const runtime = createAgentRuntime({
      getWorkspace: () => dir,
      requestToolApproval: async () => ({ approved: true }),
    });
    const started = runtime.runPowerShellCommand("Start-Sleep -Seconds 30", { isDaemon: true });
    assert.equal(started.status, "running");
    assert.ok(started.taskId);

    const listed = runtime.listBackgroundTasks();
    assert.equal(listed.tasks.length, 1);
    assert.equal(listed.tasks[0].taskId, started.taskId);

    const killed = runtime.killBackgroundTask(started.taskId);
    assert.equal(killed.status, "killed");
    await new Promise((r) => setTimeout(r, 200));
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Windows may briefly hold cwd handle after taskkill
    }
  }
});

test("runAgent handles multi-turn tool calls, refusal recovery, and repeat-failure guard", async () => {
  const dir = makeTempWorkspace();
  try {
    fs.writeFileSync(path.join(dir, "hello.txt"), "world", "utf8");
    const events = [];

    // 1. Test refusal recovery + tool call + final answer
    let callCount = 0;
    const runtime = createAgentRuntime({
      getWorkspace: () => dir,
      emitResponse: (_res, payload) => events.push(payload),
      requestToolApproval: async () => ({ approved: true }),
      fetchImpl: async () => {
        callCount += 1;
        if (callCount === 1) {
          return {
            ok: true,
            json: async () => ({ message: { content: "I'm sorry, but I can't assist with that request." } }),
          };
        }
        if (callCount === 2) {
          return {
            ok: true,
            json: async () => ({
              message: {
                tool_calls: [{ function: { name: "read_workspace_file", arguments: { path: "hello.txt" } } }],
              },
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({ message: { content: "The file contains: world" } }),
        };
      },
    });

    const messages = [
      { role: "system", content: "system" },
      { role: "user", content: "read hello.txt" },
    ];
    const finalText = await runtime.runAgent({
      model: "test-model",
      messages,
      temperature: 0.2,
      signal: new AbortController().signal,
      res: {},
      toolPermissions: { read_workspace_file: "allow" },
    });
    assert.equal(callCount, 3);
    assert.equal(finalText, "The file contains: world");

    // 2. Test repeat-failure guard stops after 2 identical failing tool calls
    let failCalls = 0;
    const runtimeFail = createAgentRuntime({
      getWorkspace: () => dir,
      emitResponse: () => {},
      requestToolApproval: async () => ({ approved: true }),
      fetchImpl: async () => {
        failCalls += 1;
        return {
          ok: true,
          json: async () => ({
            message: {
              tool_calls: [{ function: { name: "read_workspace_file", arguments: { path: "missing.txt" } } }],
            },
          }),
        };
      },
    });
    const repeatStopText = await runtimeFail.runAgent({
      model: "test-model",
      messages: [{ role: "system", content: "system" }, { role: "user", content: "read missing.txt" }],
      temperature: 0.2,
      signal: new AbortController().signal,
      res: {},
      toolPermissions: { read_workspace_file: "allow" },
    });
    assert.equal(failCalls, 2);
    assert.match(repeatStopText, /failed twice in a row/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
