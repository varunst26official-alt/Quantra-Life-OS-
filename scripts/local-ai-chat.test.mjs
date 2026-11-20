import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  editWorkspaceFile,
  executeAgentTool,
  getAutomaticPromptContext,
  readWorkspaceFile,
  setWorkspaceForTest,
} from "./local-ai-chat.mjs";

function createTempWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quantrix-chat-test-"));
  return dir;
}

test("readWorkspaceFile supports 1-indexed line ranges and preserves raw read when omitted", () => {
  const dir = createTempWorkspace();
  try {
    setWorkspaceForTest(dir);
    fs.writeFileSync(path.join(dir, "sample.txt"), "alpha\nbeta\ngamma\ndelta\n", "utf8");

    const full = readWorkspaceFile("sample.txt");
    assert.equal(full, "alpha\nbeta\ngamma\ndelta\n");

    const ranged = readWorkspaceFile("sample.txt", 2, 3);
    assert.equal(ranged, "2: beta\n3: gamma");

    const tail = readWorkspaceFile("sample.txt", 4, null);
    assert.equal(tail, "4: delta\n5: ");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("editWorkspaceFile replaces unique target and rejects missing or ambiguous targets", () => {
  const dir = createTempWorkspace();
  try {
    setWorkspaceForTest(dir);
    const filePath = path.join(dir, "app.js");
    fs.writeFileSync(filePath, "const a = 1;\nconst b = 2;\nconst a2 = 1;\n", "utf8");

    const result = editWorkspaceFile("app.js", "const b = 2;", "const b = 42;");
    assert.deepEqual(result, { path: "app.js", status: "edited" });
    assert.equal(fs.readFileSync(filePath, "utf8"), "const a = 1;\nconst b = 42;\nconst a2 = 1;\n");

    assert.throws(
      () => editWorkspaceFile("app.js", "const missing = 0;", "const missing = 1;"),
      /Target text not found/,
    );

    fs.writeFileSync(filePath, "dup\ndup\n", "utf8");
    assert.throws(
      () => editWorkspaceFile("app.js", "dup", "unique"),
      /appears multiple times/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("run_command enforces permission gating and executes PowerShell when allowed", async () => {
  const dir = createTempWorkspace();
  try {
    setWorkspaceForTest(dir);
    const mockRes = {
      destroyed: false,
      writableEnded: false,
      write() {},
    };
    const controller = new AbortController();

    await assert.rejects(
      () =>
        executeAgentTool(
          "run_command",
          { command: "Write-Output 'hi'" },
          mockRes,
          controller.signal,
          { run_command: "deny" },
        ),
      /blocked by its permission setting/,
    );

    const output = await executeAgentTool(
      "run_command",
      { command: "Write-Output 'quantrix-ok'" },
      mockRes,
      controller.signal,
      { run_command: "allow" },
    );
    assert.equal(output.exitCode, 0);
    assert.equal(output.timedOut, false);
    assert.match(output.output, /quantrix-ok/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("getAutomaticPromptContext auto-includes AI Management/handoff.md alongside backlog.md", () => {
  const dir = createTempWorkspace();
  try {
    setWorkspaceForTest(dir);
    fs.mkdirSync(path.join(dir, "AI Management"), { recursive: true });
    fs.writeFileSync(path.join(dir, "AI Management", "handoff.md"), "# Handoff\nNext step: verify build.\n", "utf8");
    fs.writeFileSync(path.join(dir, "AI Management", "backlog.md"), "# Backlog\n- Item 1\n", "utf8");

    const ctx = getAutomaticPromptContext("continue");
    assert.match(ctx, /AI Management\/handoff\.md/);
    assert.match(ctx, /Next step: verify build/);
    assert.match(ctx, /AI Management\/backlog\.md/);
    assert.match(ctx, /Item 1/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
