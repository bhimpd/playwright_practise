import { startJob } from '../jobQueue.js';
import { analyzeFailure, bugActionsKeyboard, createGithubIssue, loadLastFailure, loadLastReport, saveReportFile } from '../bugReport.js';
import { sendLong } from '../telegram.js';
import { config } from '../config.js';
import path from 'node:path';

/** /bug — re-analyse the most recent failure. */
export function handleBug(ctx) {
  const failure = loadLastFailure();
  if (!failure) return ctx.reply('No failure recorded yet. Run /test or /run first.');

  startJob(ctx, 'bug', async ({ signal, log }) => {
    await ctx.reply(`🤖 Re-analysing the last failure (${failure.failures.length} failed, from ${failure.savedAt.slice(0, 16).replace('T', ' ')} UTC)…`);
    const analysis = await analyzeFailure(failure, { signal, log });
    if (signal.aborted) return ctx.reply('🛑 Analysis cancelled.');
    if (!analysis.ok) return ctx.reply(`⚠️ Bug analysis failed: ${analysis.error}`);
    await sendLong(ctx, analysis.report, { filename: 'bug-report.md' });
    return ctx.reply('What do you want to do with this report?', { reply_markup: bugActionsKeyboard() });
  });
  return undefined;
}

/** Inline button: save the last report to bot/reports/. */
export async function handleBugSave(ctx) {
  await ctx.answerCallbackQuery();
  const report = loadLastReport();
  if (!report) return ctx.reply('No report to save. Run /bug first.');
  const file = saveReportFile(report);
  return ctx.reply(`💾 Saved: bot/reports/${path.basename(file)}`);
}

/** Inline button: create a GitHub issue from the last report. */
export async function handleBugIssue(ctx) {
  await ctx.answerCallbackQuery({ text: 'Creating issue…' });
  const report = loadLastReport();
  if (!report) return ctx.reply('No report to file. Run /bug first.');
  const res = await createGithubIssue(report);
  if (!res.ok) return ctx.reply(`❌ Could not create the issue: ${res.error}`);
  return ctx.reply(`🐞 Issue created${config.githubIssueRepo ? ` in ${config.githubIssueRepo}` : ''}: ${res.url}`);
}
