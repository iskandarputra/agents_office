// What a step looks like in words, for tools that call the same few things by other names. Only file names, site names and the
// first word of a command come out of here.
import { describe, program } from './claude-code.mjs';
const SAME = [
  [/^(read|read_file|view|view_image|read_many_files)$/, 'Read'],
  [/^(edit|replace|multiedit|str_replace|notebook_edit)$/, 'Edit'],
  [/^(write|write_file|create)$/, 'Write'],
  [/^(grep|glob|list|ls|lsp|grep_search|search_file_content|list_directory|rg|codesearch)$/, 'Grep'],
  [/^(bash|powershell|run_shell_command|shell)$/, 'Bash'],
  [/^(read_bash|read_powershell|list_bash|stop_bash|task_output|read_agent)$/, 'BashOutput'],
  [/^(webfetch|web_fetch)$/, 'WebFetch'],
  [/^(websearch|web_search|google_web_search)$/, 'WebSearch'],
  [/^(task|agent|write_agent|invoke_agent)$/, 'Task'],
  [/^(todowrite|todoread|todo_write|write_todos|update_topic|tracker_\w+)$/, 'TodoWrite'],
  [/^(enter_plan_mode|plan_enter)$/, 'EnterPlanMode'],
  [/^(exit_plan_mode|plan_exit)$/, 'ExitPlanMode'],
  [/^(ask_user|question|ask_user_question)$/, 'AskUserQuestion'],
  [/^(skill|activate_skill)$/, 'Skill'],
];
/** The name Claude Code has for the same thing, or the tool's own. */
export const known = (t) => SAME.find(([r]) => r.test(String(t || '').toLowerCase()))?.[1] || t;
/** [kind, words] for one step. */
export function tell(tool, input) {
  const i = input && typeof input === 'object' ? input : {},
    t = known(tool);
  if (t === 'apply_patch' || t === 'patch') return ['edit', 'Editing files'];
  if (t === 'Bash') {
    const p = program(i.command);
    return ['run', p ? `Running ${p}` : 'Running a command'];
  }
  return describe(t, { ...i, file_path: i.file_path || i.filePath || i.absolute_path || i.path });
}
export const QUESTION = 'Has a question for you';
export const asks = (text) => `Needs permission: ${text[0].toLowerCase()}${text.slice(1)}`;
