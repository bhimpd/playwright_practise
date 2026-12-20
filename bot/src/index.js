import fs from 'node:fs';
import path from 'node:path';
import { Bot, GrammyError, HttpError } from 'grammy';
import { config } from './config.js';
import { authMiddleware } from './auth.js';
import { botLog } from './logger.js';
import { cancelJob } from './jobQueue.js';
import { claudeVersion } from './claude.js';
import { handleStatus } from './commands/status.js';
import { handleTest } from './commands/test.js';
import { handleRun } from './commands/run.js';
import { handleChange } from './commands/change.js';
import { handleBug, handleBugIssue, handleBugSave } from './commands/bug.js';
import { handleCancel } from './commands/cancel.js';
import { handlePush } from './commands/push.js';
import { handleMenu, HELP_TEXT } from './commands/menu.js';

const bot = new Bot(config.telegramToken);

// Must be first: nothing below runs for anyone except ALLOWED_USER_ID.
bot.use(authMiddleware);

bot.command(['start', 'help', 'menu'], handleMenu);
bot.command('status', handleStatus);
bot.command('test', (ctx) => handleTest(ctx, ctx.match));
bot.command('run', (ctx) => handleRun(ctx, ctx.match));
bot.command('change', (ctx) => handleChange(ctx, ctx.match));
bot.command('bug', handleBug);
bot.command('cancel', handleCancel);
bot.command('push', handlePush);

// Inline menu buttons.
const MENU_ACTIONS = {
  status: (ctx) => handleStatus(ctx),
  test: (ctx) => handleTest(ctx, ''),
  testall: (ctx) => handleTest(ctx, 'all'),
  bug: (ctx) => handleBug(ctx),
  push: (ctx) => handlePush(ctx),
  cancel: (ctx) => handleCancel(ctx),
  run: (ctx) => ctx.reply('Send: /run tests/<file>.spec.ts'),
  change: (ctx) => ctx.reply('Send: /change <what you want changed>'),
};
bot.callbackQuery(/^menu:(\w+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const action = MENU_ACTIONS[ctx.match[1]];
  if (action) await action(ctx);
});
bot.callbackQuery('bug:save', handleBugSave);
bot.callbackQuery('bug:issue', handleBugIssue);

bot.on('message', (ctx) => ctx.reply(`Unknown command.\n\n${HELP_TEXT}`));

bot.catch((err) => {
  const e = err.error;
  if (e instanceof GrammyError) botLog('error', `Telegram API error: ${e.description}`);
  else if (e instanceof HttpError) botLog('error', `Could not reach Telegram: ${e.message}`);
  else botLog('error', `Handler error: ${e?.stack ?? e}`);
  err.ctx?.reply(`⚠️ Error: ${e?.message ?? e}`).catch(() => {});
});

// ---------- startup ----------

async function startupChecks() {
  const warnings = [];
  const version = await claudeVersion();
  if (version) botLog('info', `Claude Code: ${version}`);
  else warnings.push(`Claude Code CLI not found ("${config.claudeBin}"). /change and bug reports won't work. Install it or set CLAUDE_BIN.`);

  if (!fs.existsSync(path.join(config.repoPath, 'node_modules', '.bin', 'playwright'))) {
    warnings.push(`Playwright is not installed in ${config.repoPath}. Run "npm install" there.`);
  }
  for (const w of warnings) botLog('warn', w);
  return warnings;
}

async function main() {
  const warnings = await startupChecks();

  await bot.api.setMyCommands([
    { command: 'menu', description: 'Show buttons and help' },
    { command: 'status', description: 'Branch, changes, last commit, running job' },
    { command: 'test', description: 'Run all tests (add "all" for every browser)' },
    { command: 'run', description: 'Run one test file' },
    { command: 'change', description: 'Ask Claude to change code on a new branch' },
    { command: 'bug', description: 'Re-analyse the last failure' },
    { command: 'push', description: 'Push the current bot/* branch' },
    { command: 'cancel', description: 'Stop the running job' },
  ]);

  const stop = (signal) => {
    botLog('info', `${signal} received, shutting down`);
    cancelJob();
    bot.stop();
  };
  process.once('SIGINT', () => stop('SIGINT'));
  process.once('SIGTERM', () => stop('SIGTERM'));

  await bot.start({
    drop_pending_updates: true, // don't replay commands sent while the bot was offline
    onStart: async (me) => {
      botLog('info', `Bot @${me.username} started for user ${config.allowedUserId}, repo ${config.repoPath}`);
      const note = warnings.length ? `\n\n⚠️ ${warnings.join('\n⚠️ ')}` : '';
      await bot.api.sendMessage(config.allowedUserId, `🤖 Bot is online.${note}\n\nSend /menu to start.`).catch(() => {});
    },
  });
}

main().catch((err) => {
  botLog('error', `Fatal: ${err.stack ?? err.message}`);
  process.exit(1);
});
