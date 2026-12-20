import { startJob } from '../jobQueue.js';
import { runTestsAndReport } from '../testFlow.js';

/** /test → default project; /test all → every browser. */
export function handleTest(ctx, args = '') {
  const arg = args.trim().toLowerCase();
  if (arg && arg !== 'all') return ctx.reply('Usage: /test  or  /test all');
  startJob(ctx, 'test', ({ signal, log }) => runTestsAndReport(ctx, { allBrowsers: arg === 'all', signal, log }));
  return undefined;
}
