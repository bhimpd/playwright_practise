import { InlineKeyboard } from 'grammy';

export const HELP_TEXT = [
  '🤖 Playwright bot',
  '',
  '/status — branch, changes, last commit, running job',
  '/test — run all tests (chromium); /test all — every browser',
  '/run <file> — run one test file, e.g. /run tests/login.spec.ts',
  '/change <instruction> — Claude edits code on a new bot/* branch',
  '/bug — re-analyse the last failure',
  '/push — push the current bot/* branch',
  '/cancel — stop the running job',
  '/menu — quick buttons',
].join('\n');

export function menuKeyboard() {
  return new InlineKeyboard()
    .text('📊 Status', 'menu:status')
    .text('🧪 Test', 'menu:test')
    .row()
    .text('🌐 Test all browsers', 'menu:testall')
    .text('🐞 Bug report', 'menu:bug')
    .row()
    .text('⬆️ Push branch', 'menu:push')
    .text('🛑 Cancel job', 'menu:cancel')
    .row()
    .text('▶️ Run a file…', 'menu:run')
    .text('✏️ Request change…', 'menu:change');
}

export async function handleMenu(ctx) {
  await ctx.reply(HELP_TEXT, { reply_markup: menuKeyboard() });
}
