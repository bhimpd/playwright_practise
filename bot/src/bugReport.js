import fs from 'node:fs';
import path from 'node:path';
import { InlineKeyboard } from 'grammy';
import { config, REPORTS_DIR, STATE_DIR } from './config.js';
import { runClaude } from './claude.js';
import { run } from './exec.js';
import { redact, stamp } from './logger.js';
import { renderPrompt } from './prompts.js';
import { formatSummary } from './playwright.js';

const LAST_FAILURE = path.join(STATE_DIR, 'last-failure.json');
const LAST_REPORT = path.join(STATE_DIR, 'last-report.md');

const MAX_FAILURES_IN_PROMPT = 5;
const MAX_SOURCE_CHARS = 12_000;

// ---------- state ----------

export function saveLastFailure(result) {
  const data = {
    savedAt: new Date().toISOString(),
    command: result.command,
    summary: result.summary ?? null,
    setupError: result.setupError ?? null,
    failures: result.failures ?? [],
  };
  fs.writeFileSync(LAST_FAILURE, JSON.stringify(data, null, 2));
}

export function loadLastFailure() {
  try {
    return JSON.parse(fs.readFileSync(LAST_FAILURE, 'utf8'));
  } catch {
    return null;
  }
}

export function loadLastReport() {
  try {
    return fs.readFileSync(LAST_REPORT, 'utf8');
  } catch {
    return null;
  }
}

// ---------- prompt building ----------

function formatFailures(failures) {
  return failures
    .slice(0, MAX_FAILURES_IN_PROMPT)
    .map((f, i) => {
      const where = f.file ? `${f.file}:${f.line}` : 'n/a';
      const artifacts = f.attachments
        .map((a) => `  - ${a.name} (${a.contentType}): ${a.path}`)
        .join('\n');
      return [
        `### ${i + 1}. ${f.title}`,
        `- File: ${where}`,
        `- Browser project: ${f.project || 'n/a'}`,
        '- Error:',
        '```',
        f.error || '(no error message)',
        '```',
        artifacts ? `- Artifacts (you may Read the error-context .md for the page snapshot):\n${artifacts}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n')
    .concat(failures.length > MAX_FAILURES_IN_PROMPT ? `\n\n(+${failures.length - MAX_FAILURES_IN_PROMPT} more failures not shown)` : '');
}

function testSources(failures) {
  const files = [...new Set(failures.map((f) => f.file).filter(Boolean))];
  let budget = MAX_SOURCE_CHARS;
  const parts = [];
  for (const rel of files) {
    const abs = path.join(config.repoPath, rel);
    if (!fs.existsSync(abs) || budget <= 0) continue;
    let src = fs.readFileSync(abs, 'utf8');
    if (src.length > budget) src = `${src.slice(0, budget)}\n// … truncated, Read the file for the rest`;
    budget -= src.length;
    parts.push(`### ${rel}\n\`\`\`ts\n${src}\n\`\`\``);
  }
  return parts.join('\n\n') || '(not available — use Read on the files listed above)';
}

// ---------- analysis ----------

/** Asks Claude (read-only) for a structured bug report. Returns { ok, report, error }. */
export async function analyzeFailure(failure, { signal, log }) {
  const prompt = renderPrompt('bug-report.md', {
    repo_path: config.repoPath,
    command: failure.command,
    summary: failure.summary ? formatSummary(failure.summary) : failure.setupError ?? 'n/a',
    failures: failure.failures.length ? formatFailures(failure.failures) : `Run error:\n\`\`\`\n${failure.setupError}\n\`\`\``,
    test_sources: testSources(failure.failures),
  });

  const res = await runClaude(prompt, { mode: 'analyze', signal, log });
  if (!res.ok) return { ok: false, error: res.error };

  const report = redact(res.text);
  fs.writeFileSync(LAST_REPORT, report);
  return { ok: true, report };
}

export function bugActionsKeyboard() {
  return new InlineKeyboard().text('💾 Save as Markdown', 'bug:save').text('🐞 Create GitHub issue', 'bug:issue');
}

/** Pulls the "## Title" line out of a report. */
export function reportTitle(report) {
  const m = report.match(/^#{1,3}\s*Title\s*\n+\s*(.+)$/im) ?? report.match(/\*\*Title:?\*\*:?\s*(.+)/i);
  return (m?.[1] ?? 'Playwright test failure').replace(/^[#*\s]+|[*\s]+$/g, '').slice(0, 120);
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'report';

export function saveReportFile(report) {
  const file = path.join(REPORTS_DIR, `${stamp()}-${slug(reportTitle(report))}.md`);
  fs.writeFileSync(file, report);
  return file;
}

/** Creates a GitHub issue with gh. Returns { ok, url, error }. */
export async function createGithubIssue(report) {
  const check = await run('gh', ['--version'], { cwd: config.repoPath, timeoutMs: 15_000 });
  if (check.code !== 0) return { ok: false, error: 'GitHub CLI (gh) is not installed on the bot machine.' };

  const bodyFile = saveReportFile(report);
  const args = ['issue', 'create', '--title', reportTitle(report), '--body-file', bodyFile];
  if (config.githubIssueRepo) args.push('--repo', config.githubIssueRepo);

  const res = await run('gh', args, { cwd: config.repoPath, timeoutMs: 60_000 });
  if (res.code !== 0) return { ok: false, error: (res.stderr || res.stdout).trim().slice(0, 500) };
  return { ok: true, url: res.stdout.trim().split('\n').pop() };
}
