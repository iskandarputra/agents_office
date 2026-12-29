// Gemini CLI: its hooks say the same as Claude Code's under other names. Recorded with Gemini CLI 0.74.1.
// It waits for its hooks, so there are few of them. PreCompress comes with every turn, also when nothing is condensed: left out.
import { fromHook } from './claude-code.mjs';
import { tell, known, asks } from './tools.mjs';
const NAME = {
  SessionStart: 'SessionStart',
  SessionEnd: 'SessionEnd',
  BeforeAgent: 'UserPromptSubmit',
  AfterAgent: 'Stop',
  BeforeTool: 'PreToolUse',
  AfterTool: 'PostToolUse',
  Notification: 'Notification',
};
export const GEMINI_HOOKS = Object.keys(NAME);
export function fromGemini(h, o = {}) {
  let name = NAME[h?.hook_event_name];
  if (!name) return [];
  const go = (x) => fromHook({ ...h, ...x }, { ...o, source: 'gemini', provider: 'Google', tell });
  if (name === 'Notification') {
    if (h.notification_type !== 'ToolPermission') return [];
    // it says what it wants to run, and the office only needs to know which kind
    const kind = { exec: 'run_shell_command', edit: 'replace', info: 'web_fetch' }[h.details?.type],
      [e] = go({ hook_event_name: 'Notification', notification_type: 'permission_prompt' });
    return e ? [{ ...e, text: kind ? asks(tell(kind, {})[1]) : e.text }] : [];
  }
  if (name === 'PostToolUse' && h.tool_response?.error) name = 'PostToolUseFailure';
  return go({ hook_event_name: name, tool_name: known(h.tool_name) === 'AskUserQuestion' ? 'AskUserQuestion' : h.tool_name });
}
