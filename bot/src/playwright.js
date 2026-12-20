import fs from 'node:fs';
import path from 'node:path';
import { config, STATE_DIR } from './config.js';
import { childEnv, run, stripAnsi } from './exec.js';
import { formatDuration } from './jobQueue.js';

const MAX_ERROR_CHARS = 3000;

/**
 * Runs Playwright in REPO_PATH and returns a parsed result.
 *
 * - files: repo-relative test paths (already validated by paths.js); empty = whole suite
 * - allBrowsers: false → only config.defaultProject (chromium by default)
 *
 * Uses the JSON reporter (written to bot/state) so results don't depend on console output,
 * turns traces on for failures, and stops the HTML report from opening a browser.
 */
export async function runTests({ files = [], allBrowsers = false, signal, log }) {
  const bin = path.join(config.repoPath, 'node_modules', '.bin', 'playwright');
  if (!fs.existsSync(bin)) {
    return { ok: false, setupError: `Playwright is not installed in ${config.repoPath} (run "npm install" there).` };
  }

  const jsonFile = path.join(STATE_DIR, 'last-run.json');
  fs.rmSync(jsonFile, { force: true });

  const projectArgs = !allBrowsers && config.defaultProject ? [`--project=${config.defaultProject}`] : [];
  const args = ['test', ...files, ...projectArgs, '--reporter=line,json', '--trace=retain-on-failure'];
  const command = `npx playwright ${args.join(' ')}`;

  const res = await run(bin, args, {
    cwd: config.repoPath,
    timeoutMs: config.testTimeoutMs,
    signal,
    log,
    env: childEnv({
      PLAYWRIGHT_JSON_OUTPUT_FILE: jsonFile,
      PLAYWRIGHT_JSON_OUTPUT_NAME: jsonFile,
      PLAYWRIGHT_HTML_OPEN: 'never',
      FORCE_COLOR: '0',
    }),
  });

  const base = { command, exitCode: res.code, cancelled: res.cancelled, timedOut: res.timedOut, durationMs: res.durationMs };
  const outputTail = stripAnsi(`${res.stdout}\n${res.stderr}`).trim().slice(-MAX_ERROR_CHARS);

  if (res.cancelled) return { ...base, ok: false, setupError: 'Cancelled.' };
  if (res.timedOut) return { ...base, ok: false, setupError: `Tests timed out after ${formatDuration(config.testTimeoutMs)} (TEST_TIMEOUT_SECONDS).` };

  let report;
  try {
    report = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  } catch {
    return { ...base, ok: false, setupError: `Playwright produced no report (exit code ${res.code}).\n\n${outputTail}` };
  }

  return { ...base, ...parseReport(report, outputTail) };
}

function parseReport(report, outputTail) {
  // spec.file is relative to the config's rootDir (the testDir); make it repo-relative.
  const rootDir = report.config?.rootDir ?? config.repoPath;
  const repoRelative = (file) => path.relative(config.repoPath, path.resolve(rootDir, file)).split(path.sep).join('/');
  const tests = [];
  const walk = (suite, parents) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const results = t.results ?? [];
        const last = results[results.length - 1] ?? {};
        const errors = (last.errors?.length ? last.errors : last.error ? [last.error] : [])
          .map((e) => stripAnsi(e.message ?? e.value ?? ''))
          .filter(Boolean);
        tests.push({
          title: [...parents, spec.title].filter(Boolean).join(' › '),
          file: repoRelative(spec.file),
          line: spec.line,
          project: t.projectName,
          status: t.status, // expected | unexpected | flaky | skipped
          error: errors.join('\n\n').slice(0, MAX_ERROR_CHARS),
          attachments: results
            .flatMap((r) => r.attachments ?? [])
            .filter((a) => a.path)
            .map((a) => ({ name: a.name, contentType: a.contentType, path: a.path })),
        });
      }
    }
    // The top-level suite is the file; keep describe titles only.
    for (const child of suite.suites ?? []) walk(child, [...parents, child.title]);
  };
  for (const fileSuite of report.suites ?? []) walk(fileSuite, []);

  const stats = report.stats ?? {};
  const summary = {
    passed: stats.expected ?? 0,
    failed: stats.unexpected ?? 0,
    flaky: stats.flaky ?? 0,
    skipped: stats.skipped ?? 0,
    durationMs: Math.round(stats.duration ?? 0),
  };

  const failures = tests.filter((t) => t.status === 'unexpected');
  const globalErrors = (report.errors ?? []).map((e) => stripAnsi(e.message ?? e.value ?? '')).filter(Boolean);
  if (globalErrors.length) {
    // e.g. a syntax error in a test file: no individual test failed, but the run did.
    failures.push({ title: 'Test run error (no tests could run)', file: '', line: 0, project: '', status: 'unexpected', error: globalErrors.join('\n\n').slice(0, MAX_ERROR_CHARS), attachments: [] });
  }

  return { ok: failures.length === 0 && (summary.passed + summary.flaky + summary.skipped) > 0, summary, failures, outputTail };
}

export function formatSummary(summary) {
  const parts = [`✅ ${summary.passed} passed`, `❌ ${summary.failed} failed`];
  if (summary.flaky) parts.push(`⚠️ ${summary.flaky} flaky`);
  parts.push(`⏭ ${summary.skipped} skipped`, `⏱ ${formatDuration(summary.durationMs)}`);
  return parts.join(' · ');
}
