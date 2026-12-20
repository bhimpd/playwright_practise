import { config } from '../config.js';
import * as git from '../git.js';
import { startJob } from '../jobQueue.js';
import { redact } from '../logger.js';

export function handlePush(ctx) {
  startJob(ctx, 'push', async ({ signal, log }) => {
    const branch = await git.currentBranch({ log });
    if (config.protectedBranches.has(branch)) {
      return ctx.reply(`🚫 Refusing to push: you're on ${branch}. The bot never pushes ${[...config.protectedBranches].join('/')}.`);
    }
    if (!branch.startsWith('bot/')) {
      return ctx.reply(`🚫 Refusing to push: ${branch} is not a bot/* branch.`);
    }

    const dirty = await git.isDirty({ log });
    await ctx.reply(`⬆️ Pushing ${branch} to origin…${dirty ? '\n⚠️ Uncommitted changes will NOT be included.' : ''}`);

    const res = await git.push(branch, { signal, log });
    if (res.cancelled) return ctx.reply('🛑 Push cancelled.');
    const output = redact(`${res.stdout}\n${res.stderr}`).trim();
    if (res.code !== 0) return ctx.reply(`❌ Push failed:\n${output.slice(-1500)}`);

    const prUrl = output.match(/https:\/\/\S+\/pull\/new\/\S+/)?.[0];
    return ctx.reply(`✅ Pushed ${branch}.${prUrl ? `\nOpen a pull request: ${prUrl}` : ''}`);
  });
}
