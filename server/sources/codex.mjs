// Codex hooks use the same shape as Claude Code's, with other tool names. https://learn.chatgpt.com/docs/hooks (checked with Codex 0.180.0)
import { fromHook, describe, program } from './claude-code.mjs';
const shell = (i) => {
  const c = i?.command ?? i?.cmd;
  return Array.isArray(c) ? (/(^|\/)(ba|z|da|)sh$/.test(c[0]) && c.length > 2 ? c[c.length - 1] : c.join(' ')) : c;
};
/** File names a patch touches. Nothing else in the patch is read. */
export function patched(t) {
  const m =
    typeof t === 'string'
      ? [...t.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)].map((x) => x[1].trim().split(/[\\/]/).pop())
      : [];
  return m.length > 1 ? `${m.length} files` : m[0];
}
export function tell(tool, input) {
  const t = String(tool || '').replace(/^functions[._]/, '');
  if (/^(Bash|shell|shell_command|local_shell|exec_command|unified_exec|container\.exec)$/.test(t)) {
    const p = program(shell(input));
    return ['run', p ? `Running ${p}` : 'Running a command'];
  }
  if (t === 'write_stdin') return ['run', 'Watching a running command'];
  if (t === 'apply_patch') {
    const f = patched(input?.command ?? input?.input ?? input?.patch ?? (typeof input === 'string' ? input : ''));
    return ['edit', f ? `Editing ${f}` : 'Editing files'];
  }
  if (t === 'update_plan') return ['plan', 'Updating the plan'];
  if (t === 'view_image') return ['read', 'Looking at an image'];
  if (/^web[_.]?search|^web/.test(t)) return ['web', 'Searching the web'];
  if (/^(spawn_agent|send_input|send_message|followup_task|assign_task)$/.test(t))
    return ['delegate', 'Handing work to a helper'];
  if (/^wait/.test(t)) return ['plan', 'Waiting for a helper'];
  if (t === 'request_user_input') return ['plan', 'Asking you a question'];
  return describe(t, input && typeof input === 'object' ? input : {});
}
export const fromCodex = (h, o = {}) => fromHook(h, { ...o, source: 'codex', tell });
/** SessionEnd and Interrupt may take at most 3 seconds. */
export const CODEX_HOOKS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PermissionRequest',
  'SubagentStart',
  'SubagentStop',
  'Stop',
  'Interrupt',
  'PreCompact',
  'PostCompact',
];
