import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LOGS_DIR = path.join(BOT_DIR, 'logs');
export const REPORTS_DIR = path.join(BOT_DIR, 'reports');
export const STATE_DIR = path.join(BOT_DIR, 'state');
export const PROMPTS_DIR = path.join(BOT_DIR, 'prompts');

dotenv.config({ path: path.join(BOT_DIR, '.env'), quiet: true });

function fail(message) {
  console.error(`Config error: ${message}\nCopy bot/.env.example to bot/.env and fill it in.`);
  process.exit(1);
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) fail(`${name} is not set.`);
  return value;
}

function positiveInt(name, fallback) {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) fail(`${name} must be a positive whole number (got "${raw}").`);
  return n;
}

const allowedUserId = Number(required('ALLOWED_USER_ID'));
if (!Number.isSafeInteger(allowedUserId) || allowedUserId <= 0) {
  fail('ALLOWED_USER_ID must be your numeric Telegram user ID.');
}

// REPO_PATH may be relative to the bot folder; default is the parent folder (this repository).
const repoInput = process.env.REPO_PATH?.trim() || '..';
const repoResolved = path.resolve(BOT_DIR, repoInput);
if (!fs.existsSync(path.join(repoResolved, '.git'))) {
  fail(`REPO_PATH "${repoResolved}" is not a git repository.`);
}

const defaultBranch = process.env.DEFAULT_BRANCH?.trim() || 'main';

export const config = Object.freeze({
  telegramToken: required('TELEGRAM_BOT_TOKEN'),
  allowedUserId,
  repoPath: fs.realpathSync(repoResolved),
  defaultBranch,
  // Branches the bot will never commit to or push.
  protectedBranches: new Set(['main', 'master', defaultBranch]),
  claudeBin: process.env.CLAUDE_BIN?.trim() || 'claude',
  claudeTimeoutMs: positiveInt('CLAUDE_TIMEOUT_SECONDS', 900) * 1000,
  testTimeoutMs: positiveInt('TEST_TIMEOUT_SECONDS', 900) * 1000,
  // Playwright project used by /test and /run unless "all" is given. Empty = all projects.
  defaultProject: process.env.DEFAULT_PROJECT?.trim() ?? 'chromium',
  githubIssueRepo: process.env.GITHUB_ISSUE_REPO?.trim() || '',
});

// Environment variables that must never reach child processes (tests, Claude, git, gh).
export const SECRET_ENV_KEYS = ['TELEGRAM_BOT_TOKEN'];

for (const dir of [LOGS_DIR, REPORTS_DIR, STATE_DIR]) fs.mkdirSync(dir, { recursive: true });
