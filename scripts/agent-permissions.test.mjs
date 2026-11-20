import assert from "node:assert/strict";
import test from "node:test";

import DEFAULT_AGENT_TOOL_POLICY, {
  decideAgentToolPermission,
  normalizeAgentToolPolicy,
} from "./agent-permissions.mjs";

test("default policy allows read-only tools and asks for other tools", () => {
  assert.deepEqual(DEFAULT_AGENT_TOOL_POLICY, {
    list_workspace_files: "allow",
    read_workspace_file: "allow",
    search_workspace_files: "allow",
    list_background_tasks: "allow",
    create_directory: "ask",
    write_workspace_file: "ask",
    edit_workspace_file: "ask",
    run_project_check: "ask",
    run_command: "ask",
    kill_background_task: "ask",
    delete_workspace_file: "ask",
  });
  assert.equal(decideAgentToolPermission("read_workspace_file"), "allow");
  assert.equal(decideAgentToolPermission("list_background_tasks"), "allow");
  assert.equal(decideAgentToolPermission("write_workspace_file"), "ask");
  assert.equal(decideAgentToolPermission("edit_workspace_file"), "ask");
  assert.equal(decideAgentToolPermission("run_command"), "ask");
  assert.equal(decideAgentToolPermission("kill_background_task"), "ask");
});

test("normalization merges valid overrides without changing defaults", () => {
  const policy = normalizeAgentToolPolicy({
    write_workspace_file: "allow",
    delete_workspace_file: "deny",
  });

  assert.equal(policy.write_workspace_file, "allow");
  assert.equal(policy.delete_workspace_file, "deny");
  assert.equal(policy.read_workspace_file, "allow");
  assert.notStrictEqual(policy, DEFAULT_AGENT_TOOL_POLICY);
  assert.equal(decideAgentToolPermission("delete_workspace_file", policy), "deny");
});

test("normalization rejects malformed override inputs", () => {
  for (const overrides of [null, [], "allow", 1]) {
    assert.throws(() => normalizeAgentToolPolicy(overrides), TypeError);
  }
  assert.throws(
    () => normalizeAgentToolPolicy({ imaginary_tool: "allow" }),
    /Unknown agent tool/,
  );
  assert.throws(
    () => normalizeAgentToolPolicy({ write_workspace_file: "sometimes" }),
    /Invalid permission mode/,
  );
});

test("decision rejects unknown tools and invalid policy modes", () => {
  assert.throws(
    () => decideAgentToolPermission("imaginary_tool"),
    /Unknown agent tool/,
  );
  assert.throws(
    () =>
      decideAgentToolPermission("write_workspace_file", {
        write_workspace_file: "sometimes",
      }),
    /Invalid permission mode/,
  );
  assert.throws(
    () =>
      decideAgentToolPermission("write_workspace_file", {
        imaginary_tool: "allow",
      }),
    /Unknown agent tool/,
  );
});

test("normalizing and deciding do not mutate the exported default policy", () => {
  const original = { ...DEFAULT_AGENT_TOOL_POLICY };
  const policy = normalizeAgentToolPolicy({ read_workspace_file: "deny" });
  policy.read_workspace_file = "allow";
  decideAgentToolPermission("write_workspace_file");

  assert.deepEqual(DEFAULT_AGENT_TOOL_POLICY, original);
  assert.throws(() => {
    DEFAULT_AGENT_TOOL_POLICY.write_workspace_file = "allow";
  }, TypeError);
});
