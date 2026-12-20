import { createJobLogger, botLog, redact } from './logger.js';

/** Only one job runs at a time, so two commands never fight over git state or test artifacts. */
let current = null;

export function formatDuration(ms) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

export function currentJob() {
  if (!current) return null;
  return { name: current.name, elapsedMs: Date.now() - current.startedAt };
}

/**
 * Starts `fn` in the background and returns immediately, so the bot keeps reading
 * messages (and /cancel still works) while the job runs.
 *
 * fn receives { signal, log }: stop early when signal.aborted is true.
 * Returns false (and tells the user) if another job is already running.
 */
export function startJob(ctx, name, fn) {
  if (current) {
    const elapsed = formatDuration(Date.now() - current.startedAt);
    ctx.reply(`⏳ Busy: /${current.name} has been running for ${elapsed}.\nWait for it, or /cancel it.`).catch(() => {});
    return false;
  }

  const controller = new AbortController();
  const log = createJobLogger(name);
  current = { name, startedAt: Date.now(), controller };
  log.info(`job ${name} started`);
  botLog('info', `job ${name} started (log: ${log.file})`);

  (async () => {
    try {
      await fn({ signal: controller.signal, log });
    } catch (err) {
      log.error(err);
      botLog('error', `job ${name} crashed: ${err.message}`);
      await ctx.reply(`❌ /${name} failed: ${redact(err.message)}`).catch(() => {});
    } finally {
      log.info(`job ${name} finished`);
      log.close();
      current = null;
    }
  })();

  return true;
}

/** Asks the running job to stop. Returns its name, or null if nothing was running. */
export function cancelJob() {
  if (!current) return null;
  current.controller.abort();
  return current.name;
}
