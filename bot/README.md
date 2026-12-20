# Telegram bot for this Playwright repo

Control this repository from your phone: run tests, get bug reports written by Claude Code, and ask Claude to change code on a new branch.

The bot runs on your computer (or a server), talks to Telegram, and only answers **you**.

| Command | What it does |
|---|---|
| `/menu` | Help text and quick buttons |
| `/status` | Current branch, changed files, last commit, running job |
| `/test` | Run the whole suite in Chromium. `/test all` runs every browser |
| `/run <file>` | Run one test file, e.g. `/run tests/login.spec.ts` (also `file:line`; add `all` for every browser) |
| `/change <instruction>` | New `bot/…` branch from `main`, Claude makes the change, the bot commits and runs the tests |
| `/bug` | Re-analyse the last failure, with buttons to save it or open a GitHub issue |
| `/push` | Push the current `bot/…` branch (never `main`/`master`) |
| `/cancel` | Stop the running job |

When tests fail you get: a summary, a bug report from Claude (title, description, steps, test data, expected/actual, severity & priority, root cause), then the screenshots, videos, traces and page snapshots of the failed tests.

---

## Setup

### 1. Requirements

- Node.js 20 or newer (`node -v`)
- This repo's own dependencies installed: in the repo root run `npm install` and `npx playwright install`
- **Claude Code CLI** (the VS Code extension alone is not enough):
  ```
  npm install -g @anthropic-ai/claude-code
  claude            # run once and log in, then exit
  claude --version  # check it works
  ```
- Optional: GitHub CLI for the "Create GitHub issue" button: `brew install gh && gh auth login`

### 2. Create the bot with @BotFather

1. In Telegram, open **@BotFather** and send `/newbot`.
2. Pick a display name, then a username ending in `bot` (e.g. `my_playwright_runner_bot`).
3. BotFather replies with a token like `123456789:AA…`. That's your `TELEGRAM_BOT_TOKEN`. Keep it secret.
4. Optional, but recommended: send `/setjoingroups` → choose your bot → **Disable**, so nobody can add it to groups.

### 3. Find your Telegram user ID

Open **@userinfobot** in Telegram and send any message. It replies with your numeric **Id** (e.g. `123456789`). That's `ALLOWED_USER_ID`.

### 4. Configure

```
cd bot
npm install
cp .env.example .env
```

Edit `bot/.env`:

| Key | Value |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Token from BotFather |
| `ALLOWED_USER_ID` | Your numeric ID |
| `REPO_PATH` | `..` (this repo) or an absolute path |
| `DEFAULT_BRANCH` | `main` |
| `CLAUDE_TIMEOUT_SECONDS` | Max time for one Claude run (default 900) |
| `TEST_TIMEOUT_SECONDS` | Max time for one test run (default 900) |
| `CLAUDE_BIN` | Optional: full path to `claude` if it's not on PATH (find it with `which claude`) |
| `DEFAULT_PROJECT` | Optional: Playwright project for `/test` and `/run` (default `chromium`; empty = all) |
| `GITHUB_ISSUE_REPO` | Optional: `owner/repo` for issues (default: this repo's origin) |

`bot/.env` is ignored by git. Never commit it.

### 5. Run it

```
cd bot
npm start
```

You should get "🤖 Bot is online." in Telegram. Send `/menu`.

If it warns that Claude Code isn't found, fix `CLAUDE_BIN` and restart. Tests still work without it, but bug reports and `/change` don't.

---

## Keep it running in the background

Pick one. All of them run `npm start` inside `bot/`.

### tmux (simplest)

```
brew install tmux          # macOS
tmux new -s bot
cd /path/to/repo/bot && npm start
# detach: Ctrl+B then D      reattach: tmux attach -t bot
```

### pm2 (restarts on crash, survives reboots)

```
npm install -g pm2
cd /path/to/repo/bot
pm2 start src/index.js --name playwright-bot
pm2 save
pm2 startup                # prints a command to run once, so it starts on boot
pm2 logs playwright-bot    # view output
```

### launchd (macOS built-in)

Create `~/Library/LaunchAgents/com.playwright.bot.plist`. Replace the paths; use `which node` for the node path:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.playwright.bot</string>
  <key>ProgramArguments</key>
  <array>
    <string>/Users/you/.nvm/versions/node/v22.12.0/bin/node</string>
    <string>src/index.js</string>
  </array>
  <key>WorkingDirectory</key><string>/path/to/repo/bot</string>
  <key>EnvironmentVariables</key>
  <dict>
    <!-- launchd has a minimal PATH: include where node, git, gh and claude live -->
    <key>PATH</key><string>/Users/you/.nvm/versions/node/v22.12.0/bin:/Users/you/.local/bin:/opt/homebrew/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>/path/to/repo/bot/logs/launchd.out.log</string>
  <key>StandardErrorPath</key><string>/path/to/repo/bot/logs/launchd.err.log</string>
</dict>
</plist>
```

```
mkdir -p /path/to/repo/bot/logs
launchctl load ~/Library/LaunchAgents/com.playwright.bot.plist     # start
launchctl unload ~/Library/LaunchAgents/com.playwright.bot.plist   # stop
```

### systemd (Linux server)

`/etc/systemd/system/playwright-bot.service`:

```ini
[Unit]
Description=Playwright Telegram bot
After=network-online.target

[Service]
User=youruser
WorkingDirectory=/path/to/repo/bot
ExecStart=/usr/bin/node src/index.js
Restart=on-failure
Environment=PATH=/usr/local/bin:/usr/bin:/bin:/home/youruser/.local/bin

[Install]
WantedBy=multi-user.target
```

```
sudo systemctl daemon-reload
sudo systemctl enable --now playwright-bot
journalctl -u playwright-bot -f
```

On a headless Linux server, tests must run headless (the default for `/test` and `/run`).

---

## How it stays safe

- **One user only.** Every update from another user ID, or from a group chat, is ignored without a reply and logged in `bot/logs/bot-<date>.log`.
- **No shell.** Every command (git, Playwright, Claude, gh) is started with an argument array, never through a shell, so text from Telegram can't inject commands.
- **One job at a time.** A second command while a job runs gets "Busy". `/cancel` stops the job and everything it started (browsers included).
- **The bot does all git work, not Claude.** Claude Code runs with `--disallowedTools "Bash(git:*)"` and can't run `gh`, `curl` or `rm`, or read/edit `.env`.
  - **Bug reports:** read-only tools only.
  - **`/change`:** may edit files and run `npx playwright test`, nothing else.
- **Git guard** (`src/git.js`) refuses `reset`, `clean`, `stash`, `rebase`, force pushes, `--amend`, force-deleting branches, and any push of `main`/`master`/`DEFAULT_BRANCH` or a non-`bot/*` branch.
- **`/change`:**
  - Refuses to start when the working tree has uncommitted changes.
  - Always works on a new `bot/<slug>-<timestamp>` branch.
  - Never commits `.env` files.
  - Never pushes until you send `/push`.
- **`/run` paths** must be test files inside `REPO_PATH`. `../`, absolute paths outside the repo, symlinks out, `node_modules` and anything starting with `-` are rejected.
- **Secrets are redacted.** The bot token and secret-looking values from the repo's `.env` (`*PASSWORD*`, `*TOKEN*`, `*SECRET*`, `*KEY*`) are replaced with `[REDACTED]` in messages and logs. The token is also removed from the environment of every child process.
- **Logs:** `bot/logs/` has one file per job plus a daily bot log. `bot/logs/`, `bot/reports/` and `bot/state/` are git-ignored.

---

## Customising

- **Prompts** live in `bot/prompts/` and are re-read on every use, so no restart is needed:
  - `bug-report.md`: the bug report format and analysis rules. Placeholders: `{{repo_path}}`, `{{command}}`, `{{summary}}`, `{{failures}}`, `{{test_sources}}`.
  - `change.md`: instructions for `/change`. Placeholders: `{{instruction}}`, `{{branch}}`, `{{repo_path}}`.
- **Claude's tool permissions:** `MODES` in `src/claude.js`.
- **Which files are sent as evidence:** `ARTIFACT_LABELS` in `src/testFlow.js`.

## Troubleshooting

| Problem | Fix |
|---|---|
| No reply at all | Check `ALLOWED_USER_ID`, and look in `bot/logs/bot-*.log` for "Ignored update" |
| "Claude Code CLI not found" | Install it, or set `CLAUDE_BIN` to the output of `which claude` |
| `/change` says the working tree is dirty | Commit or stash your local changes first. `/status` lists them |
| `/change` was cancelled half-way | You're left on the `bot/…` branch with uncommitted edits. Check them on your computer |
| Video arrives as a file | Playwright records `.webm`, which Telegram can't play inline. Download it and it plays in any browser |
| Trace file | Open https://trace.playwright.dev and drop the `trace.zip` in |
