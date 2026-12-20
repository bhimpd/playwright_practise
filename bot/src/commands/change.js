import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { runClaude } from '../claude.js';
import * as git from '../git.js';
import { startJob } from '../jobQueue.js';
import { stamp } from '../logger.js';
import { isTestFile } from '../paths.js';
import { formatSummary, runTests } from '../playwright.js';
import { renderPrompt } from '../prompts.js';
import { saveLastFailure } from '../bugReport.js';
import { sendLong } from '../telegram.js';
import { failureList } from '../testFlow.js';

const MAX_INSTRUCTION = 2000;

const slugify = (text) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '') || 'change';

// Never commit environment files, even if Claude created one.
const isEnvFile = (f) => /(^|\/)\.env($|\.)/.test(f) && !/\.env[._]example$/.test(f);

export function handleChange(ctx, args = '') {
  const instruction = args.trim();
  if (!instruction) return ctx.reply('Usage: /change <what to change>\nExample: /change add a test that checks the cart badge goes back to empty after removing the item');
  if (instruction.length > MAX_INSTRUCTION) return ctx.reply(`Instruction too long (max ${MAX_INSTRUCTION} characters).`);

  startJob(ctx, 'change', async ({ signal, log }) => {
    if (await git.isDirty({ log })) {
      const files = await git.changedFiles({ log });
      return ctx.reply(`🚫 The working tree has uncommitted changes, so I won't start a change:\n${files.slice(0, 10).map((f) => `• ${f}`).join('\n')}\n\nCommit or stash them on your computer first.`);
    }

    const startBranch = await git.currentBranch({ log });
    const branch = `bot/${slugify(instruction)}-${stamp()}`;
    await git.switchCreate(branch, config.defaultBranch, { log });
    await ctx.reply(`🌿 Created ${branch} from ${config.defaultBranch}.\n🤖 Claude Code is working on it…`);

    const claude = await runClaude(renderPrompt('change.md', { instruction, branch, repo_path: config.repoPath }), { mode: 'change', signal, log });

    const files = await git.changedFiles({ log });

    if (signal.aborted) {
      return ctx.reply(`🛑 Cancelled. You're on ${branch}${files.length ? ` with ${files.length} uncommitted file(s) Claude may have half-edited. Check them on your computer.` : '.'}`);
    }
    if (!claude.ok) {
      return ctx.reply(`❌ Claude Code failed: ${claude.error}\nYou're on ${branch}${files.length ? ` with ${files.length} uncommitted file(s).` : '.'}`);
    }

    if (!files.length) {
      await git.switchTo(startBranch, { log });
      await git.deleteBranch(branch, { log });
      return sendLong(ctx, `ℹ️ Claude made no changes, so I removed ${branch} and switched back to ${startBranch}.\n\nClaude said:\n${claude.text}`, { filename: 'claude.md' });
    }

    const envFiles = files.filter(isEnvFile);
    if (envFiles.length) {
      return ctx.reply(`🚫 Not committing: Claude changed environment files (${envFiles.join(', ')}). Review ${branch} on your computer.`);
    }

    const sha = await git.commitAll(`bot: ${instruction.replace(/\s+/g, ' ').slice(0, 72)}`, { log });
    const stat = await git.diffStat(`${config.defaultBranch}...HEAD`, { log });

    // Run the changed spec files; if only page objects/data/config changed, run the whole suite.
    const specs = files.filter((f) => isTestFile(f) && fs.existsSync(path.join(config.repoPath, f)));
    await ctx.reply(`✅ Committed ${sha}. 🧪 Running ${specs.length ? specs.join(', ') : 'the full suite'}…`);
    const tests = await runTests({ files: specs, signal, log });

    let testText;
    if (tests.cancelled) testText = '🛑 Tests cancelled.';
    else if (tests.setupError && !tests.summary) {
      saveLastFailure(tests);
      testText = `❌ Tests could not run: ${tests.setupError.slice(0, 1000)}\nUse /bug for an analysis.`;
    } else if (tests.ok) testText = `✅ Tests passed\n${formatSummary(tests.summary)}`;
    else {
      saveLastFailure(tests);
      testText = `❌ Tests failed\n${formatSummary(tests.summary)}\n${failureList(tests.failures, 5)}\nUse /bug for a full bug report.`;
    }

    const message = [
      `🌿 Branch: ${branch}`,
      '',
      `📝 Changed files (${files.length}):`,
      ...files.map((f) => `• ${f}`),
      '',
      '📊 Diff:',
      stat,
      '',
      '🤖 Claude summary:',
      claude.text.slice(0, 1500),
      '',
      '🧪 Tests:',
      testText,
      '',
      'Not pushed. Send /push to push this branch.',
    ].join('\n');
    return sendLong(ctx, message, { filename: 'change-summary.md' });
  });
  return undefined;
}
