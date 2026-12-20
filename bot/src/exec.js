import { spawn } from 'node:child_process';
import { SECRET_ENV_KEYS } from './config.js';

const MAX_CAPTURE = 512 * 1024; // keep the last 512 KB of each stream
const KILL_GRACE_MS = 5000;

/** process.env without the bot's secrets, plus any extra variables. */
export function childEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const key of SECRET_ENV_KEYS) delete env[key];
  return env;
}

const keepTail = (text) => (text.length > MAX_CAPTURE ? text.slice(-MAX_CAPTURE) : text);

/**
 * Runs a program WITHOUT a shell: `args` is passed as an array, so nothing in it
 * is ever interpreted by a shell (no injection through quotes, ;, $(), etc.).
 *
 * The child gets its own process group so a timeout or /cancel stops everything it
 * started (e.g. Playwright's browsers), not just the top process.
 *
 * Never throws; always resolves with { code, stdout, stderr, timedOut, cancelled, durationMs }.
 */
export function run(cmd, args, { cwd, timeoutMs, signal, env, input, log } = {}) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let cancelled = false;
    let settled = false;
    let timeoutTimer;
    let killTimer;

    log?.info(`$ ${cmd} ${args.map((a) => (a.length > 200 ? `${a.slice(0, 200)}…` : a)).join(' ')}`);

    let child;
    try {
      child = spawn(cmd, args, {
        cwd,
        env: env ?? childEnv(),
        detached: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ code: -1, stdout: '', stderr: err.message, timedOut, cancelled, durationMs: 0 });
      return;
    }

    const killTree = (sig) => {
      if (!child.pid) return;
      try {
        process.kill(-child.pid, sig); // whole process group
      } catch {
        try {
          child.kill(sig);
        } catch {
          /* already gone */
        }
      }
    };

    const terminate = () => {
      killTree('SIGTERM');
      killTimer = setTimeout(() => killTree('SIGKILL'), KILL_GRACE_MS);
      killTimer.unref();
    };

    const onAbort = () => {
      cancelled = true;
      terminate();
    };

    const finish = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      signal?.removeEventListener('abort', onAbort);
      const durationMs = Date.now() - startedAt;
      log?.info(`exit code ${code}${timedOut ? ' (timed out)' : ''}${cancelled ? ' (cancelled)' : ''} after ${durationMs} ms`);
      resolve({ code, stdout, stderr, timedOut, cancelled, durationMs });
    };

    if (timeoutMs) {
      timeoutTimer = setTimeout(() => {
        timedOut = true;
        terminate();
      }, timeoutMs);
    }

    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }

    child.stdout.on('data', (d) => {
      stdout = keepTail(stdout + d);
      log?.output(d.toString());
    });
    child.stderr.on('data', (d) => {
      stderr = keepTail(stderr + d);
      log?.output(d.toString());
    });
    child.on('error', (err) => {
      stderr += `\n${err.message}`;
      finish(-1);
    });
    child.on('close', (code, sig) => finish(code ?? (sig ? 128 : -1)));

    child.stdin.on('error', () => {}); // ignore EPIPE if the child exits early
    child.stdin.end(input ?? '');
  });
}

const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
export const stripAnsi = (text) => String(text ?? '').replace(ANSI, '');
