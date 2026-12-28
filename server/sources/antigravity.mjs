// Turns a hook message of the Antigravity CLI ("agy") into office events. Runs inside the hook, so prompts, file contents, command
// arguments and results are dropped before anything leaves the process.
// Fields: https://antigravity.google/docs/hooks and the changelog of google-antigravity/antigravity-cli (1.6.4). Not yet tried with
// the real program, see docs/KNOWN-GAPS.md.
import path from 'node:path';
import { program, maker, describe } from './claude-code.mjs';
const base = (p) => (typeof p === 'string' && p ? path.basename(p.replace(/[\\/]+$/, '')) || p : '');
/** An argument by any of its names. Some versions send a string inside a string. */
const arg = (a, ...names) => {
  for (const k of names) {
    let v = a?.[k];
    if (typeof v === 'string' && /^".*"$/s.test(v))
      try {
        v = JSON.parse(v);
      } catch {
        /* it really has quotes */
      }
    if (typeof v === 'string' && v) return v;
  }
  return '';
};
const PLACE = ['Path', 'TargetFile', 'AbsolutePath', 'FilePath', 'path', 'target_file'];
export function tellAgy(tool, a) {
  const t = String(tool || ''),
    f = base(arg(a, ...PLACE)),
    with_ = (x, y, z) => (y ? `${x} ${y}` : z);
  if (t === 'run_command') return ['run', with_('Running', program(arg(a, 'CommandLine', 'command')), 'Running a command')];
  if (/^(command_status|send_command_input)$/.test(t)) return ['run', 'Watching a running command'];
  if (/^(read_file|view_file|view_file_outline|view_code_item)$/.test(t)) return ['read', with_('Reading', f, 'Reading a file')];
  if (/^(write_file|write_to_file)$/.test(t)) return ['edit', with_('Writing', f, 'Writing a file')];
  if (/^(edit_file|replace_file_content|multi_replace_file_content)$/.test(t)) return ['edit', with_('Editing', f, 'Editing a file')];
  if (/^(list_dir|grep_search|find_by_name|codebase_search)$/.test(t)) return ['read', 'Searching the files'];
  if (t === 'search_web') return ['web', 'Searching the web'];
  if (/^(read_url_content|view_web_document|browser_)/.test(t)) return ['web', 'Reading a web page'];
  if (/^(invoke_subagent|define_subagent|manage_subagents|send_message|run_workflow)$/.test(t)) return ['delegate', 'Handing work to a helper'];
  if (t === 'ask_question') return ['plan', 'Asking you a question'];
  if (t === 'call_mcp_tool') return ['web', with_('Using', arg(a, 'ServerName').replace(/_/g, ' ').slice(0, 50), 'Using a connected tool')];
  return describe(t.replace(/_/g, ' '), {});
}
export function fromAgy(h, { account = 'default', now = Date.now(), detail = false } = {}) {
  if (!h || typeof h !== 'object' || !h.conversationId) return [];
  const own = String(h.conversationId),
    root = h.rootConversationId ? String(h.rootConversationId) : own,
    sub = root !== own,
    model = typeof h.modelName === 'string' && h.modelName ? h.modelName : undefined;
  const b = {
    v: 1,
    source: 'antigravity',
    account,
    ts: now,
    agent: sub ? `${root}/${own}` : own,
    project: base(h.cwd) || base(h.workspacePaths?.[0]) || undefined,
    model,
    provider: maker(model),
    ...(sub ? { parent: root, name: 'Helper' } : {}),
  };
  const ev = (type, x) => [{ ...b, type, ...x }],
    c = h.toolCall || {},
    call = c.id ? String(c.id) : h.stepIdx !== undefined ? `step-${h.stepIdx}` : undefined;
  switch (h.hookEventName) {
    case 'SessionStart':
      return ev('agent.arrive');
    case 'PreInvocation':
      // runs before every request to the model; the count starts at 0 again with each message of yours
      if (h.invocationNum > 0) return [];
      return ev('turn.start', sub ? { role: 'auto' } : detail && typeof h.lastUserInput === 'string' ? { text: h.lastUserInput } : {});
    case 'PreToolUse': {
      const [kind, text] = tellAgy(c.name, c.args),
        o = ev('tool.start', { kind, text, tool: c.name, call });
      return c.name === 'ask_question' ? [...o, { ...b, ts: now + 1, type: 'input.needed', text: 'Has a question for you', tool: c.name }] : o;
    }
    case 'PostToolUse':
      return ev(h.error ? 'tool.error' : 'tool.end', { tool: c.name, call });
    case 'Stop':
      if (sub) return ev('agent.leave');
      if (h.fullyIdle === false) return []; // something still runs in the background, another Stop follows
      return h.error ? ev('turn.failed', { text: 'Stopped by an error' }) : ev('turn.end');
  }
  return [];
}
/** Which events, and whether agy wants them grouped by tool. */
export const AGY_HOOKS = { SessionStart: false, PreInvocation: false, PreToolUse: true, PostToolUse: true, Stop: false };
/** Before 1.5.30 agy refused a step when a hook had no opinion about it, so the office stays away from that event there. */
export const canSeeSteps = (v) => {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(v || '');
  if (!m) return false;
  const [a, b, c] = m.slice(1).map(Number);
  return a > 1 || (a === 1 && (b > 5 || (b === 5 && c >= 30)));
};
