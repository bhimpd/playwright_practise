import { config } from './config.js';
import { runTests, formatSummary } from './playwright.js';
import { analyzeFailure, bugActionsKeyboard, saveLastFailure } from './bugReport.js';
import { sendArtifacts, sendLong } from './telegram.js';

const ARTIFACT_LABELS = {
  screenshot: '📸 Screenshot',
  video: '🎥 Video',
  trace: '🧭 Trace (open at trace.playwright.dev)',
  'error-context': '📄 Page snapshot at failure',
};

/** Evidence for failed tests: screenshots, videos, traces, error context. */
export function failureArtifacts(failures) {
  return failures.flatMap((f) =>
    f.attachments
      .filter((a) => a.name in ARTIFACT_LABELS || /^image\/|^video\//.test(a.contentType))
      .map((a) => ({
        path: a.path,
        label: `${ARTIFACT_LABELS[a.name] ?? a.name} — ${f.title}${f.project ? ` [${f.project}]` : ''}`,
      })),
  );
}

export function failureList(failures, max = 10) {
  const lines = failures.slice(0, max).map((f) => `• ${f.title}${f.project ? ` [${f.project}]` : ''}${f.file ? `\n  ${f.file}:${f.line}` : ''}`);
  if (failures.length > max) lines.push(`…and ${failures.length - max} more`);
  return lines.join('\n');
}

/**
 * Shared by /test and /run: run tests → on pass send a summary; on failure send the
 * summary, a Claude bug report, the evidence files, and save/issue buttons.
 */
export async function runTestsAndReport(ctx, { files = [], allBrowsers = false, signal, log }) {
  const scope = files.length ? files.join(', ') : 'full suite';
  const browsers = allBrowsers || !config.defaultProject ? 'all browsers' : config.defaultProject;
  await ctx.reply(`🧪 Running ${scope} (${browsers})…`);

  const result = await runTests({ files, allBrowsers, signal, log });

  if (result.cancelled) return ctx.reply('🛑 Test run cancelled.');
  if (result.setupError && !result.summary) {
    saveLastFailure(result);
    return sendLong(ctx, `❌ Tests could not run:\n\n${result.setupError}\n\nUse /bug for an analysis.`, { filename: 'test-error.txt' });
  }

  const header = `${result.ok ? '✅ PASSED' : '❌ FAILED'} — ${scope}\n${formatSummary(result.summary)}`;

  if (result.ok) return ctx.reply(header);

  saveLastFailure(result);
  await sendLong(ctx, `${header}\n\nFailed tests:\n${failureList(result.failures)}`, { filename: 'failures.txt' });

  await ctx.reply('🤖 Asking Claude Code for a bug report…');
  const analysis = await analyzeFailure(
    { command: result.command, summary: result.summary, failures: result.failures },
    { signal, log },
  );

  if (signal.aborted) return ctx.reply('🛑 Analysis cancelled. Run /bug later to try again.');

  if (analysis.ok) {
    await sendLong(ctx, analysis.report, { filename: 'bug-report.md' });
  } else {
    await ctx.reply(`⚠️ Bug analysis failed: ${analysis.error}\nRun /bug to retry.`);
  }

  const artifacts = failureArtifacts(result.failures);
  if (artifacts.length) {
    await ctx.reply(`📎 Evidence (${artifacts.length} file${artifacts.length === 1 ? '' : 's'}):`);
    await sendArtifacts(ctx, artifacts);
  } else {
    await ctx.reply('📎 No screenshots/videos/traces were found for the failures.');
  }

  if (analysis.ok) await ctx.reply('What do you want to do with this report?', { reply_markup: bugActionsKeyboard() });
  return undefined;
}
