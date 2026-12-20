import { config } from './config.js';
import { run, stripAnsi } from './exec.js';

/**
 * Tool permissions for Claude Code in headless mode. In `claude -p`, any tool that is
 * not allowed is simply denied (there is nobody to approve it).
 *
 * Claude never runs git or gh: the bot does all git work itself through git.js.
 */
const ALWAYS_DENY = [
  'Bash(git:*)',
  'Bash(gh:*)',
  'Bash(curl:*)',
  'Bash(wget:*)',
  'Bash(rm:*)',
  'WebFetch',
  'WebSearch',
  'Read(./.env)',
  'Read(**/.env)',
  'Edit(./.env)',
  'Edit(**/.env)',
  'Write(**/.env)',
  'Edit(./.git/**)',
  'Write(./.git/**)',
];

const MODES = {
  // Bug analysis: read-only.
  analyze: {
    permissionMode: 'default',
    allow: ['Read', 'Glob', 'Grep'],
    deny: [...ALWAYS_DENY, 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Bash'],
  },
  // /change: may edit files and run Playwright tests, nothing else.
  change: {
    permissionMode: 'acceptEdits',
    allow: ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'MultiEdit', 'Bash(npx playwright test:*)'],
    deny: ALWAYS_DENY,
  },
};

/**
 * Runs `claude -p` inside REPO_PATH. Arguments are an array (no shell); the prompt is
 * sent on stdin so large failure logs don't hit command-line length limits.
 *
 * Returns { ok, text, error, timedOut, cancelled, durationMs }.
 */
export async function runClaude(prompt, { mode, signal, log }) {
  const m = MODES[mode];
  if (!m) throw new Error(`Unknown Claude mode: ${mode}`);

  const args = [
    '-p',
    '--output-format',
    'text',
    '--permission-mode',
    m.permissionMode,
    '--allowedTools',
    ...m.allow,
    '--disallowedTools',
    ...m.deny,
  ];

  log?.info(`Claude (${mode}) prompt:\n${prompt}`);
  const res = await run(config.claudeBin, args, {
    cwd: config.repoPath,
    input: prompt,
    timeoutMs: config.claudeTimeoutMs,
    signal,
    log,
  });

  const text = stripAnsi(res.stdout).trim();
  let error = null;
  if (res.cancelled) error = 'Cancelled.';
  else if (res.timedOut) error = `Claude Code timed out after ${Math.round(config.claudeTimeoutMs / 1000)}s (CLAUDE_TIMEOUT_SECONDS).`;
  else if (res.code !== 0) {
    const detail = stripAnsi(res.stderr || res.stdout).trim().slice(-800);
    error = /ENOENT|not found/i.test(detail) && res.code === -1
      ? `Could not start "${config.claudeBin}". Install Claude Code CLI or set CLAUDE_BIN.`
      : `Claude Code exited with code ${res.code}: ${detail}`;
  } else if (!text) error = 'Claude Code returned no output.';

  return { ok: !error, text, error, timedOut: res.timedOut, cancelled: res.cancelled, durationMs: res.durationMs };
}

/** Quick startup check. */
export async function claudeVersion() {
  const res = await run(config.claudeBin, ['--version'], { cwd: config.repoPath, timeoutMs: 20_000 });
  return res.code === 0 ? res.stdout.trim() : null;
}
