import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { config, LOGS_DIR } from './config.js';

// ---------- secret redaction ----------

const SECRET_KEY_PATTERN = /TOKEN|PASS|SECRET|KEY|CREDENTIAL/i;

function loadSecrets() {
  const secrets = new Set([config.telegramToken]);
  // Also hide secret-looking values from the repository's own .env (e.g. SAUCE_PASSWORD).
  const repoEnv = path.join(config.repoPath, '.env');
  if (fs.existsSync(repoEnv)) {
    const parsed = dotenv.parse(fs.readFileSync(repoEnv));
    for (const [key, value] of Object.entries(parsed)) {
      if (SECRET_KEY_PATTERN.test(key) && value) secrets.add(value);
    }
  }
  // Longest first so overlapping values are fully replaced.
  return [...secrets].filter((s) => s.length >= 6).sort((a, b) => b.length - a.length);
}

const secrets = loadSecrets();

export function redact(text) {
  let out = String(text ?? '');
  for (const s of secrets) out = out.split(s).join('[REDACTED]');
  return out;
}

// ---------- timestamps ----------

const pad = (n) => String(n).padStart(2, '0');

/** 20261220-103455 — safe for file and branch names. */
export function stamp(date = new Date()) {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

const iso = () => new Date().toISOString();

// ---------- bot log (one file per day) ----------

export function botLog(level, message) {
  const line = `${iso()} [${level.toUpperCase()}] ${redact(message)}\n`;
  const file = path.join(LOGS_DIR, `bot-${new Date().toISOString().slice(0, 10)}.log`);
  fs.appendFileSync(file, line);
  (level === 'error' || level === 'warn' ? console.error : console.log)(line.trimEnd());
}

// ---------- job log (one file per job) ----------

export function createJobLogger(jobName) {
  const file = path.join(LOGS_DIR, `${stamp()}-${jobName}.log`);
  const stream = fs.createWriteStream(file, { flags: 'a' });
  const write = (level, message) => stream.write(`${iso()} [${level}] ${redact(message)}\n`);
  return {
    file,
    info: (m) => write('INFO', m),
    warn: (m) => write('WARN', m),
    error: (m) => write('ERROR', m instanceof Error ? m.stack ?? m.message : m),
    /** Raw process output, written as-is (redacted). */
    output: (chunk) => stream.write(redact(chunk)),
    close: () => stream.end(),
  };
}
