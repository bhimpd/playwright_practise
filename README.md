# Sauce Demo – Playwright tests

End-to-end tests for [saucedemo.com](https://www.saucedemo.com) written with [Playwright](https://playwright.dev) and TypeScript, using the Page Object pattern.

The repo also contains a **Telegram bot** that runs these tests from your phone and uses Claude Code to write bug reports and make changes. See [bot/README.md](bot/README.md).

## What is tested

| File | Covers |
|---|---|
| `tests/login.spec.ts` | Successful login, side menu, footer, social links, every product on the listing and detail pages, and the full cart → checkout → order complete flow |
| `tests/loginfailure.spec.ts` | Login with a wrong password, and leaving the app for the Sauce Labs "About" page (cross-origin) |
| `tests/productsort.spec.ts` | Sorting products by name (A→Z, Z→A) and price (low→high, high→low) |

Every test runs in Chromium, Firefox and WebKit.

## Project structure

```
pages/          Page objects (LoginPage, HomePage, ProductPage, AddToCartPage)
tests/          Test files
data/           Expected product data (productDetails.json)
utils/env.ts    Reads settings from .env and stops early if one is missing
bot/            Telegram bot (separate package, see bot/README.md)
playwright.config.ts
```

## Setup

Requires Node.js 20 or newer.

```
npm install
npx playwright install
cp .env_example .env
```

Fill in `.env`:

| Key | Purpose |
|---|---|
| `BASE_URL` | Site under test, e.g. `https://www.saucedemo.com` |
| `ABOUT_URL` | Page the "About" menu link should open |
| `SAUCE_USERNAME`, `SAUCE_PASSWORD` | Valid login |
| `SAUCE_INVALID_PASSWORD` | Wrong password for the failed-login test |
| `CHECKOUT_FIRST_NAME`, `CHECKOUT_LAST_NAME`, `CHECKOUT_POSTAL_CODE` | Checkout form data |

`.env` is ignored by git; `.env_example` shows the keys.

## Running tests

| Command | What it does |
|---|---|
| `npm test` | All tests, all browsers, headless |
| `npm run test:headed` | All tests with the browser window visible |
| `npm run test:chromium` | Chromium only (fastest) |
| `npm run test:chromium:headed` | Chromium only, window visible |
| `npm run test:firefox` / `npm run test:webkit` | One browser only |
| `npm run test:ui` | Playwright's interactive UI mode |
| `npm run test:debug` | Step through tests in the Playwright Inspector |
| `npm run codegen` | Record actions in a browser and generate test code |

Extra options go after `--`:

```
npm test -- tests/login.spec.ts        # one file
npm test -- -g "Home page"             # tests whose name matches
```

## Reports and failure evidence

- `npm run report` opens the HTML report of the last run.
- When a test fails, Playwright keeps a **screenshot** and a **video** of it in `test-results/<test-name>/`. Both are also shown in the HTML report.
- Traces are recorded on retry (retries are enabled on CI only).

## Telegram bot

Run tests, get Claude-written bug reports with screenshots and videos, and request code changes on a separate branch, all from Telegram on your phone. Setup and security details: [bot/README.md](bot/README.md).
