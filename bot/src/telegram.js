import fs from 'node:fs';
import path from 'node:path';
import { InputFile } from 'grammy';
import { config } from './config.js';
import { redact } from './logger.js';

const MESSAGE_LIMIT = 4000; // Telegram's hard limit is 4096; leave room
const MAX_CHUNKS = 3; // more than this → send as a file instead
const MAX_UPLOAD_BYTES = 49 * 1024 * 1024; // bot API upload limit is 50 MB
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MAX_ARTIFACTS = 10;

/** Splits text into pieces ≤ limit, preferring line breaks. */
export function chunkText(text, limit = MESSAGE_LIMIT) {
  const chunks = [];
  let rest = text;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf('\n', limit);
    if (cut < limit * 0.5) cut = limit;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n/, '');
  }
  if (rest) chunks.push(rest);
  return chunks;
}

/**
 * Sends any amount of text: one message, a few messages, or a .md/.txt file with a
 * short preview when it is too long. Always redacts secrets. Plain text (no Markdown
 * parsing), so test output can never break formatting.
 */
export async function sendLong(ctx, text, { filename = 'output.md', extra } = {}) {
  const clean = redact(text).trim() || '(empty)';

  if (clean.length <= MESSAGE_LIMIT) return ctx.reply(clean, extra);

  const chunks = chunkText(clean);
  if (chunks.length <= MAX_CHUNKS) {
    for (let i = 0; i < chunks.length; i++) {
      await ctx.reply(chunks[i], i === chunks.length - 1 ? extra : undefined);
    }
    return undefined;
  }

  const preview = `${clean.slice(0, 700).trimEnd()}\n…\n\n📎 Full text (${clean.length} chars) attached as ${filename}`;
  await ctx.reply(preview);
  return ctx.replyWithDocument(new InputFile(Buffer.from(clean, 'utf8'), filename), extra);
}

/**
 * Sends failure evidence. artifacts: [{ path, label, contentType }].
 * Only files inside REPO_PATH are sent.
 */
export async function sendArtifacts(ctx, artifacts) {
  const seen = new Set();
  const files = artifacts.filter((a) => {
    if (!a.path || seen.has(a.path)) return false;
    seen.add(a.path);
    const rel = path.relative(config.repoPath, a.path);
    return !rel.startsWith('..') && !path.isAbsolute(rel) && fs.existsSync(a.path);
  });

  let sent = 0;
  const skipped = [];
  for (const a of files) {
    if (sent >= MAX_ARTIFACTS) {
      skipped.push(`${path.basename(a.path)} (limit of ${MAX_ARTIFACTS} files)`);
      continue;
    }
    const size = fs.statSync(a.path).size;
    if (size > MAX_UPLOAD_BYTES) {
      skipped.push(`${path.basename(a.path)} (${Math.round(size / 1024 / 1024)} MB, too large)`);
      continue;
    }
    const caption = redact(a.label).slice(0, 1000);
    try {
      if (/\.(png|jpe?g)$/i.test(a.path) && size <= MAX_PHOTO_BYTES) {
        await ctx.replyWithPhoto(new InputFile(a.path), { caption });
      } else {
        await ctx.replyWithDocument(new InputFile(a.path), { caption });
      }
      sent++;
    } catch (err) {
      skipped.push(`${path.basename(a.path)} (${err.message})`);
    }
  }

  if (skipped.length) await ctx.reply(`⚠️ Not sent:\n${skipped.map((s) => `• ${s}`).join('\n')}`);
  return sent;
}
