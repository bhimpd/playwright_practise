import { cancelJob } from '../jobQueue.js';

export async function handleCancel(ctx) {
  const name = cancelJob();
  await ctx.reply(name ? `🛑 Stopping /${name}…` : 'Nothing is running.');
}
