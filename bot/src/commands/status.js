import { config } from '../config.js';
import * as git from '../git.js';
import { currentJob, formatDuration } from '../jobQueue.js';

export async function handleStatus(ctx) {
  const [branch, files, last] = await Promise.all([git.currentBranch(), git.changedFiles(), git.lastCommit()]);
  const job = currentJob();

  const lines = [
    '📊 Status',
    `Repo: ${config.repoPath}`,
    `Branch: ${branch}${config.protectedBranches.has(branch) ? ' (protected)' : ''}`,
    `Working tree: ${files.length ? `⚠️ dirty (${files.length} changed)` : '✅ clean'}`,
    ...files.slice(0, 10).map((f) => `  • ${f}`),
    ...(files.length > 10 ? [`  …and ${files.length - 10} more`] : []),
    `Last commit: ${last}`,
    `Job: ${job ? `⏳ /${job.name} running for ${formatDuration(job.elapsedMs)}` : 'idle'}`,
  ];
  await ctx.reply(lines.join('\n'));
}
