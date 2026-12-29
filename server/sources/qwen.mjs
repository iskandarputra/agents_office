// Qwen Code: the same hooks as Claude Code, with other tool names. Recorded with Qwen Code 0.34.0.
import { fromHook } from './claude-code.mjs';
import { tell, known } from './tools.mjs';
export const QWEN_HOOKS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'PermissionRequest',
  'Notification',
  'SubagentStart',
  'SubagentStop',
  'Stop',
  'StopFailure',
  'PreCompact',
  'PostCompact',
];
export const fromQwen = (h, o = {}) => {
  const t = known(h?.tool_name);
  return fromHook({ ...h, ...(['AskUserQuestion', 'ExitPlanMode'].includes(t) ? { tool_name: t } : {}) }, { ...o, source: 'qwen', tell });
};
