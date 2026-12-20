import { config } from './config.js';
import { run } from './exec.js';

/**
 * Every git command the bot runs goes through here. Anything not on the allowlist,
 * or anything destructive, is refused before git is even started.
 */
const ALLOWED_SUBCOMMANDS = new Set(['rev-parse', 'status', 'log', 'diff', 'switch', 'add', 'commit', 'push', 'branch', 'fetch']);

export class GitGuardError extends Error {}

export function assertSafeGitArgs(args) {
  const [sub, ...rest] = args;
  if (!ALLOWED_SUBCOMMANDS.has(sub)) throw new GitGuardError(`git ${sub} is not allowed.`);

  const has = (...flags) => rest.some((a) => flags.includes(a) || flags.some((f) => f.endsWith('=') && a.startsWith(f)));

  switch (sub) {
    case 'push': {
      if (has('-f', '--force', '--force-with-lease=', '--force-with-lease', '--force-if-includes', '--mirror', '--delete', '-d', '--all', '--tags', '--prune')) {
        throw new GitGuardError('Force/delete/mirror pushes are not allowed.');
      }
      const refs = rest.filter((a) => !a.startsWith('-'));
      // refs[0] is the remote, the rest are refspecs.
      for (const ref of refs.slice(1)) {
        if (ref.startsWith('+') || ref.includes(':')) throw new GitGuardError('Refspecs with "+" or ":" are not allowed.');
        if (config.protectedBranches.has(ref)) throw new GitGuardError(`Pushing ${ref} is not allowed.`);
        if (!ref.startsWith('bot/')) throw new GitGuardError('Only bot/* branches can be pushed.');
      }
      if (refs.length < 2) throw new GitGuardError('Push must name the branch explicitly.');
      break;
    }
    case 'switch':
      if (has('-f', '--force', '--discard-changes', '-C', '--force-create', '--orphan')) {
        throw new GitGuardError('Forced or destructive switch is not allowed.');
      }
      break;
    case 'branch':
      if (has('-D', '--force', '-f', '-M', '-C')) throw new GitGuardError('Forced branch operations are not allowed.');
      break;
    case 'commit':
      if (has('--amend')) throw new GitGuardError('Amending commits is not allowed.');
      break;
    case 'add':
      if (has('-f', '--force')) throw new GitGuardError('Force-adding ignored files is not allowed.');
      break;
    default:
      break;
  }
}

async function git(args, { signal, log, allowFail = false } = {}) {
  assertSafeGitArgs(args);
  const res = await run('git', args, { cwd: config.repoPath, signal, log, timeoutMs: 120_000 });
  if (res.code !== 0 && !allowFail) {
    throw new Error(`git ${args[0]} failed: ${(res.stderr || res.stdout).trim().slice(0, 500)}`);
  }
  return res;
}

const out = (res) => res.stdout.trim();

export async function currentBranch(opts) {
  return out(await git(['rev-parse', '--abbrev-ref', 'HEAD'], opts));
}

/** Changed paths in the working tree, including untracked files. */
export async function changedFiles(opts) {
  const res = await git(['status', '--porcelain', '--untracked-files=all'], opts);
  return res.stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const p = line.slice(3);
      return p.includes(' -> ') ? p.split(' -> ')[1] : p;
    })
    .map((p) => p.replace(/^"|"$/g, ''));
}

export async function isDirty(opts) {
  return (await changedFiles(opts)).length > 0;
}

export async function lastCommit(opts) {
  return out(await git(['log', '-1', '--pretty=format:%h %s (%cr, %an)'], opts));
}

export async function switchCreate(branch, fromRef, opts) {
  if (!/^bot\/[a-z0-9][a-z0-9._/-]*$/.test(branch)) throw new GitGuardError(`Invalid bot branch name: ${branch}`);
  await git(['switch', '-c', branch, fromRef], opts);
}

export async function switchTo(branch, opts) {
  await git(['switch', branch], opts);
}

/** Safe delete: git refuses if the branch has unmerged commits. */
export async function deleteBranch(branch, opts) {
  if (!branch.startsWith('bot/')) throw new GitGuardError('Only bot/* branches can be deleted.');
  return git(['branch', '-d', branch], { ...opts, allowFail: true });
}

export async function commitAll(message, opts) {
  const branch = await currentBranch(opts);
  if (config.protectedBranches.has(branch)) throw new GitGuardError(`Refusing to commit on ${branch}.`);
  await git(['add', '-A'], opts);
  await git(['commit', '-m', message], opts);
  return out(await git(['rev-parse', '--short', 'HEAD'], opts));
}

export async function diffStat(range, opts) {
  return out(await git(['diff', '--stat', range], opts));
}

export async function push(branch, opts) {
  if (config.protectedBranches.has(branch)) throw new GitGuardError(`Refusing to push ${branch}.`);
  return git(['push', '-u', 'origin', branch], { ...opts, allowFail: true });
}
