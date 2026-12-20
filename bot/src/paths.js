import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const TEST_FILE = /\.(spec|test)\.[cm]?[jt]sx?$/;

/**
 * Turns user input like "tests/login.spec.ts" or "tests/login.spec.ts:42" into a safe,
 * repo-relative path for Playwright. Throws a user-friendly Error if it is not allowed.
 *
 * Blocks: paths outside REPO_PATH (../, absolute paths, symlinks pointing out),
 * anything that looks like a CLI flag, non-test files, and files that don't exist.
 */
export function resolveTestPath(input) {
  const raw = String(input ?? '').trim();
  if (!raw) throw new Error('Give a test file, e.g. /run tests/login.spec.ts');
  if (raw.startsWith('-')) throw new Error('Path must not start with "-".');
  if (/[\0\n\r]/.test(raw)) throw new Error('Path contains invalid characters.');

  // Optional ":line" suffix, e.g. tests/login.spec.ts:42
  const match = raw.match(/^(.*?)(?::(\d+))?$/);
  const filePart = match[1];
  const line = match[2];

  const repo = config.repoPath;
  const candidate = path.resolve(repo, filePart);

  let real;
  try {
    real = fs.realpathSync(candidate); // follows symlinks so they can't escape the repo
  } catch {
    throw new Error(`File not found: ${filePart}`);
  }

  const relative = path.relative(repo, real);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Path must be inside the repository.');
  }
  if (relative.split(path.sep).includes('node_modules')) {
    throw new Error('Path must not be inside node_modules.');
  }
  if (!fs.statSync(real).isFile()) throw new Error(`Not a file: ${relative}`);
  if (!TEST_FILE.test(real)) throw new Error('Only test files (*.spec.ts, *.test.ts, …) can be run.');

  const posix = relative.split(path.sep).join('/');
  return line ? `${posix}:${line}` : posix;
}

export const isTestFile = (p) => TEST_FILE.test(p);
