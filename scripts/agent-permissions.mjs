const TOOL_MODES = Object.freeze(["allow", "ask", "deny"]);

export const DEFAULT_AGENT_TOOL_POLICY = Object.freeze({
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

const TOOL_NAMES = Object.freeze(Object.keys(DEFAULT_AGENT_TOOL_POLICY));
const TOOL_NAME_SET = new Set(TOOL_NAMES);
const TOOL_MODE_SET = new Set(TOOL_MODES);

export function normalizeAgentToolPolicy(overrides = {}) {
  if (
    overrides === null ||
    typeof overrides !== "object" ||
    Array.isArray(overrides)
  ) {
    throw new TypeError("Agent tool policy overrides must be an object.");
  }

  const policy = { ...DEFAULT_AGENT_TOOL_POLICY };

  for (const [toolName, mode] of Object.entries(overrides)) {
    if (!TOOL_NAME_SET.has(toolName)) {
      throw new RangeError(`Unknown agent tool: ${toolName}`);
    }
    if (!TOOL_MODE_SET.has(mode)) {
      throw new TypeError(
        `Invalid permission mode for ${toolName}: ${String(mode)}`,
      );
    }
    policy[toolName] = mode;
  }

  return policy;
}

export function decideAgentToolPermission(toolName, policy = DEFAULT_AGENT_TOOL_POLICY) {
  if (!TOOL_NAME_SET.has(toolName)) {
    throw new RangeError(`Unknown agent tool: ${String(toolName)}`);
  }

  return normalizeAgentToolPolicy(policy)[toolName];
}

export default DEFAULT_AGENT_TOOL_POLICY;
