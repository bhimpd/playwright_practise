import { config } from './config.js';
import { botLog } from './logger.js';

/**
 * grammY middleware: only the configured user, in a private chat, gets through.
 * Everyone else is ignored silently (no reply, so the bot doesn't reveal itself) and logged.
 */
export async function authMiddleware(ctx, next) {
  const userId = ctx.from?.id;
  const chatType = ctx.chat?.type;

  if (userId === config.allowedUserId && (chatType === 'private' || chatType === undefined)) {
    return next();
  }

  const who = `${userId ?? 'unknown'} (@${ctx.from?.username ?? '-'})`;
  const what = ctx.message?.text ?? ctx.callbackQuery?.data ?? Object.keys(ctx.update).filter((k) => k !== 'update_id').join(',');
  botLog('warn', `Ignored update from ${who} in ${chatType ?? 'n/a'} chat: ${String(what).slice(0, 200)}`);
}
