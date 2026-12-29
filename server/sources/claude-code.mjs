// Turns a Claude Code hook message into office events. Codex sends almost the same messages, so codex.mjs builds on this. Runs inside the hook, so prompts, file contents,
// command arguments and answers are dropped before anything leaves the process.
// Field names: https://code.claude.com/docs/en/hooks (checked with Claude Code 2.1.358)
import path from 'node:path';

const base = (p) => (typeof p === 'string' && p ? path.basename(p.replace(/[\\/]+$/, '')) || p : '');
const host = (u) => {
  try {
    return new URL(u).hostname;
  } catch {
    return '';
  }
};
/** The program a shell line starts with, never its arguments: "FOO=1 sudo npm test" gives "npm". */
export function program(cmd) {
  if (typeof cmd !== 'string') return '';
  let s = cmd.trim();
  for (let i = 0; i < 6; i++) {
    const n = s.replace(
      /^(?:cd\s+(?:"[^"]*"|'[^']*'|\S+)\s*(?:&&|;|\n)\s*|export\s+\w+=(?:"[^"]*"|'[^']*'|[^\s;&]*)\s*(?:&&|;|\n)\s*|[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|\S*)\s+|(?:sudo|env|time|nohup|exec|command)\s+|\(\s*)/,
      '',
    );
    if (n === s) break;
    s = n;
  }
  const w = base((s.match(/^[^\s;&|<>()"'$`]+/) || [''])[0]);
  return /^[A-Za-z0-9_.][\w.+-]{0,29}$/.test(w) ? w : '';
}
export function describe(tool, input = {}) {
  input ||= {};
  const f = base(input.file_path || input.notebook_path || input.path),
    with_ = (a, b) => (b ? `${a} ${b}` : null);
  switch (tool) {
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return ['edit', with_('Editing', f) || 'Editing a file'];
    case 'Write':
      return ['edit', with_('Writing', f) || 'Writing a file'];
    case 'Read':
      return ['read', with_('Reading', f) || 'Reading a file'];
    case 'Grep':
    case 'Glob':
    case 'LS':
    case 'LSP':
      return ['read', 'Searching the files'];
    case 'Bash':
    case 'PowerShell':
      return ['run', with_('Running', program(input.command)) || 'Running a command'];
    case 'BashOutput':
    case 'Monitor':
    case 'TaskOutput':
      return ['run', 'Watching a running command'];
    case 'WebFetch':
      return ['web', with_('Reading', host(input.url)) || 'Reading a web page'];
    case 'WebSearch':
      return ['web', 'Searching the web'];
    case 'Task':
    case 'Agent':
      return ['delegate', 'Handing work to a helper'];
    case 'TodoWrite':
    case 'TaskCreate':
    case 'TaskUpdate':
    case 'TaskList':
    case 'TaskGet':
      return ['plan', 'Updating the plan'];
    case 'ExitPlanMode':
    case 'EnterPlanMode':
      return ['plan', 'Planning'];
    case 'AskUserQuestion':
      return ['plan', 'Asking you a question'];
    case 'Skill':
      return ['read', 'Loading a skill'];
  }
  const m = /^mcp__(.+?)__(.+)$/.exec(tool || '');
  if (m) return ['web', `Using ${m[1].replace(/_/g, ' ')}`.slice(0, 60)];
  return ['other', tool ? `Using ${tool}` : 'Using a tool'];
}

export function fromHook(
  h,
  { account = 'default', now = Date.now(), detail = false, source = 'claude-code', project, provider, billing, via, tell = describe } = {},
) {
  if (!h || typeof h !== 'object' || !h.session_id) return [];
  const session = String(h.session_id),
    sub = h.agent_id ? `${session}/${h.agent_id}` : null,
    me = sub || session;
  const b = {
    v: 1,
    source,
    account,
    ts: now,
    agent: me,
    project: base(project || h.cwd) || undefined,
    model: typeof h.model === 'string' ? h.model : undefined,
    provider: provider || maker(h.model),
  };
  if (sub) {
    b.parent = session;
    b.name = h.agent_type || 'Helper';
  }
  const ev = (type, x) => [{ ...b, type, ...x }];
  switch (h.hook_event_name) {
    case 'SessionStart':
      return h.source === 'compact'
        ? ev('notes.done')
        : ev('agent.arrive', { billing, via, ...(detail && h.session_title ? { name: h.session_title } : {}) });
    case 'SessionEnd':
      return ev('agent.leave', { agent: session, parent: undefined, name: undefined });
    case 'UserPromptSubmit':
      if (/^\s*<(task-notification|agent-message|teammate-message)/.test(h.prompt || ''))
        return ev('turn.start', { role: 'auto' });
      return ev('turn.start', { billing, via, ...(detail && typeof h.prompt === 'string' ? { text: h.prompt } : {}) });
    case 'PreToolUse': {
      const [kind, text] = tell(h.tool_name, h.tool_input);
      const o = ev('tool.start', { kind, text, tool: h.tool_name, call: h.tool_use_id });
      return h.tool_name === 'AskUserQuestion'
        ? [...o, { ...b, ts: now + 1, type: 'input.needed', text: 'Has a question for you' }]
        : o;
    }
    case 'PostToolUse':
      return ev('tool.end', { tool: h.tool_name, call: h.tool_use_id });
    case 'PostToolUseFailure':
      return ev(h.is_interrupt ? 'turn.stopped' : 'tool.error', { tool: h.tool_name, call: h.tool_use_id });
    case 'PermissionRequest': {
      const [, text] = tell(h.tool_name, h.tool_input);
      if (h.tool_name === 'AskUserQuestion') return ev('input.needed', { text: 'Has a question for you', tool: h.tool_name });
      if (h.tool_name === 'ExitPlanMode') return ev('input.needed', { text: 'Has a plan for you to approve', tool: h.tool_name });
      return ev('input.needed', { text: `Needs permission: ${text[0].toLowerCase()}${text.slice(1)}`, tool: h.tool_name });
    }
    case 'PermissionDenied':
      return ev('input.cleared', { tool: h.tool_name });
    case 'Elicitation':
      return ev('input.needed', { text: 'A connected tool needs an answer from you' });
    case 'ElicitationResult':
      return ev('input.cleared');
    case 'Notification':
      if (['agent_needs_input', 'elicitation_dialog', 'elicitation_url_dialog'].includes(h.notification_type))
        return ev('input.needed', { text: 'Is waiting for your answer' });
      if (h.notification_type === 'permission_prompt') return ev('input.needed', { text: 'Needs your permission' }); // normally PermissionRequest came first and says more
      return []; // an idle prompt adds nothing to Stop
    case 'SubagentStart':
      return ev('agent.arrive');
    case 'SubagentStop':
      return ev('agent.leave');
    case 'Stop':
      return ev('turn.end');
    case 'StopFailure':
      return ev('turn.failed', { text: 'Stopped by an error' });
    case 'Interrupt':
      return ev('turn.stopped');
    case 'PreCompact':
      return ev('notes.tidy');
    case 'PostCompact':
      return ev('notes.done');
    case 'TaskCreated':
      return ev('task.add', detail ? { text: h.task_subject } : {});
    case 'TaskCompleted':
      return ev('task.done', detail ? { text: h.task_subject } : {});
  }
  return [];
}
/** Who makes a model, from its name. */
export const maker = (m) => {
  m = String(m || '').toLowerCase();
  return [
    ['deepseek', 'DeepSeek'],
    ['claude', 'Anthropic'],
    ['gpt', 'OpenAI'],
    ['codex', 'OpenAI'],
    ['qwen', 'Qwen'],
    ['gemini', 'Google'],
    ['kimi', 'Moonshot'],
    ['glm', 'Z.ai'],
    ['mistral', 'Mistral'],
    ['llama', 'Llama'],
    ['grok', 'xAI'],
  ].find(([k]) => m.includes(k))?.[1];
};
/** Where Claude Code sends its requests, if it isn't Anthropic: only the host name is looked at, never a key. */
export const service = (u) => {
  const h = host(u || '');
  if (!h || /(^|\.)anthropic\.com$/.test(h)) return undefined;
  return /(^|\.)deepseek\.com$/.test(h) ? 'DeepSeek' : /^(localhost|127\.|\[::1\])/.test(h) ? 'A server on this computer' : h;
};
/** 'api' when this session's environment points to paying per token. Only whether a setting exists is looked at, never its value. */
export const paidPerToken = (env) =>
  [
    'ANTHROPIC_API_KEY',
    'ANTHROPIC_AUTH_TOKEN',
    'CLAUDE_CODE_USE_BEDROCK',
    'CLAUDE_CODE_USE_VERTEX',
    'CLAUDE_CODE_USE_FOUNDRY',
  ].some((k) => env[k]) || service(env.ANTHROPIC_BASE_URL)
    ? 'api'
    : undefined;
/** Hook events the office listens to. */
export const HOOKS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'PermissionRequest',
  'PermissionDenied',
  'Notification',
  'Elicitation',
  'ElicitationResult',
  'SubagentStart',
  'SubagentStop',
  'Stop',
  'StopFailure',
  'Interrupt',
  'PreCompact',
  'PostCompact',
  'TaskCreated',
  'TaskCompleted',
];
