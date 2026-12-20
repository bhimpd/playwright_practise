import fs from 'node:fs';
import path from 'node:path';
import { PROMPTS_DIR } from './config.js';

/**
 * Loads bot/prompts/<name> and fills {{placeholders}}. The file is read on every call,
 * so you can edit prompt templates without restarting the bot.
 */
export function renderPrompt(name, vars = {}) {
  const file = path.join(PROMPTS_DIR, name);
  const template = fs.readFileSync(file, 'utf8');
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => (key in vars ? String(vars[key]) : ''));
}
