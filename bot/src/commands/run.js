import { startJob } from '../jobQueue.js';
import { resolveTestPath } from '../paths.js';
import { runTestsAndReport } from '../testFlow.js';

/** /run tests/login.spec.ts [all]  — also accepts file:line. */
export function handleRun(ctx, args = '') {
  const parts = args.trim().split(/\s+/).filter(Boolean);
  const allBrowsers = parts.at(-1)?.toLowerCase() === 'all';
  if (allBrowsers) parts.pop();
  if (parts.length !== 1) return ctx.reply('Usage: /run tests/login.spec.ts  (add "all" for every browser)');

  let file;
  try {
    file = resolveTestPath(parts[0]);
  } catch (err) {
    return ctx.reply(`🚫 ${err.message}`);
  }

  startJob(ctx, 'run', ({ signal, log }) => runTestsAndReport(ctx, { files: [file], allBrowsers, signal, log }));
  return undefined;
}
