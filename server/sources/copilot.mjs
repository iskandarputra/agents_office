// GitHub Copilot CLI. Recorded with 1.0.129. A helper has a session of its own that names its parent.
// permissionRequest also comes when Copilot allows the step by itself, so only its notification counts as a question.
import { fromHook } from './claude-code.mjs';
import { tell, known, QUESTION } from './tools.mjs';
const NAME = {
  sessionStart: 'SessionStart',
  sessionEnd: 'SessionEnd',
  userPromptSubmitted: 'UserPromptSubmit',
  preToolUse: 'PreToolUse',
  postToolUse: 'PostToolUse',
  postToolUseFailure: 'PostToolUseFailure',
  notification: 'Notification',
  agentStop: 'Stop',
  subagentStart: 'SubagentStart',
  subagentStop: 'SubagentStop',
  errorOccurred: 'StopFailure',
};
export const COPILOT_HOOKS = Object.keys(NAME);
/** event: the name the hook was installed for, because most of the messages don't carry it. */
export function fromCopilot(h, o = {}, event = h?.hookName) {
  const name = NAME[event];
  if (!name || !h) return [];
  const boss = h.parentAgentId;
  if (event === 'errorOccurred' && h.recoverable) return []; // it tries again by itself
  if (boss && ['agentStop', 'userPromptSubmitted'].includes(event)) return []; // subagentStart and subagentStop say it
  const l = fromHook(
    {
      hook_event_name: name,
      session_id: boss || h.sessionId,
      ...(boss ? { agent_id: h.agentId, agent_type: h.agentType || h.agentName } : {}),
      cwd: h.cwd,
      prompt: h.prompt,
      tool_name: known(h.toolName) === 'AskUserQuestion' ? 'AskUserQuestion' : h.toolName,
      tool_input: h.toolArgs,
      tool_use_id: h.toolCallId,
      notification_type: h.notification_type,
    },
    { ...o, source: 'copilot', tell },
  );
  return event === 'notification' && h.notification_type === 'elicitation_dialog' ? l.map((e) => ({ ...e, text: QUESTION })) : l;
}
