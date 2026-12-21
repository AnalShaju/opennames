import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { serveStatic } from './static-server.mjs';

// These tests run against the real static export.
const root = fileURLToPath(new URL('..', import.meta.url));
const endpoint = 'https://mcp.opennames-dev.workers.dev/mcp';
const prompt = 'Set up OpenNames MCP: https://mcp.opennames-dev.workers.dev/mcp';
let server, browser;

before(async () => {
  const build = spawnSync(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build'],
    { cwd: root, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, encoding: 'utf8' });
  assert.equal(build.status, 0, build.stdout + build.stderr);
  server = await serveStatic(join(root, 'out'));
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function openPage(t, width = 1202, reducedMotion = 'reduce') {
  const page = await browser.newPage({
    viewport: { width, height: 850 },
    permissions: ['clipboard-read', 'clipboard-write'],
    reducedMotion,
  });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  // The first load after a build can be slow on a cold browser.
  page.setDefaultNavigationTimeout(20000);
  const response = await page.goto(server.url);
  assert.equal(response.status(), 200, 'Landing page should load');
  await page.evaluate(() => document.fonts.ready);
  return page;
}

test('MCP URL is the default tab and copies the exact endpoint', async t => {
  for (const width of [1202, 501, 375, 320]) {
    const page = await openPage(t, width);
    assert.deepEqual(await page.locator('#connect').getByRole('tab').allInnerTexts(), ['MCP URL', 'Setup Prompt']);
    assert.equal(await page.locator('#connect').getByRole('tab', { selected: true }).innerText(), 'MCP URL');
    const box = page.locator('#connect');
    const code = box.locator('code');
    assert.equal(await code.innerText(), endpoint);
    // The URL is never broken across two lines, here or in the closing section.
    for (const shown of [code, page.getByTestId('cta').locator('code')]) {
      assert.ok(await shown.evaluate(element =>
        element.getBoundingClientRect().height < parseFloat(getComputedStyle(element).fontSize) * 2), `URL wraps at ${width}px`);
    }
    assert.match(await page.getByTestId('hero').innerText(), /Connect your MCP-compatible AI agent using this URL\./);
    await box.getByTestId('copy').click();
    await box.getByText('Copied', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), endpoint);
    await box.getByText('Copy', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
});

test('Both copy buttons are white with dark text and icon, on hover and after copying', async t => {
  for (const width of [1202, 320]) {
    const page = await openPage(t, width);
    const box = page.locator('#connect');
    const button = box.getByTestId('copy');
    const look = () => button.evaluate(element => {
      const icon = element.querySelector('svg');
      return { background: getComputedStyle(element).backgroundColor, text: getComputedStyle(element).color,
        border: getComputedStyle(element).borderColor, height: element.getBoundingClientRect().height,
        icon: getComputedStyle(icon).stroke, iconWidth: icon.getBoundingClientRect().width > 0, width: element.getBoundingClientRect().width };
    });
    for (const [name, value] of [['MCP URL', endpoint], ['Setup Prompt', prompt]]) {
      await page.locator('#connect').getByRole('tab', { name }).click();
      await page.locator('#connect').getByRole('tab', { name, selected: true }).waitFor();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(250);
      const resting = await look();
      assert.equal(resting.background, 'rgb(255, 255, 255)');
      assert.equal(resting.text, 'rgb(10, 10, 10)');
      assert.equal(resting.icon, 'rgb(10, 10, 10)');
      assert.equal(resting.border, 'rgb(228, 228, 223)');
      assert.equal(resting.height, 36);
      assert.ok(resting.iconWidth, `the icon shows at ${width}px`);
      await button.hover();
      await page.waitForTimeout(250);
      assert.equal((await look()).background, 'rgb(247, 247, 245)');
      await button.click();
      await box.getByText('Copied', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), value);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(250);
      // Same colours and width, so nothing jumps while it says Copied.
      assert.deepEqual(await look(), resting);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
});

test('No preview-only messaging is left on the page', async t => {
  const page = await openPage(t);
  assert.doesNotMatch(await page.locator('body').innerText(), /pending · preview|URL pending|not live/i);
});

test('Setup Prompt copies the one-line instruction', async t => {
  const page = await openPage(t);
  await page.locator('#connect').getByRole('tab', { name: 'Setup Prompt' }).click();
  await page.locator('#connect').getByRole('tab', { name: 'Setup Prompt', selected: true }).waitFor();
  assert.equal(await page.locator('#connect').getByRole('tabpanel').locator('code').innerText(), prompt);
  assert.match(await page.title(), /^OpenNames /);
  assert.deepEqual(await page.getByTestId('brand').allTextContents(), ['OpenNames', 'OpenNames', 'OpenNames']);
  assert.equal(await page.locator('header a[href^="https://github.com/"]').getAttribute('href'),
    'https://github.com/AnalShaju/opennames');
  const box = page.locator('#connect');
  await box.getByTestId('copy').click();
  await box.getByText('Copied', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prompt);
});

test('App-specific setup lives in the documentation, not on the homepage', async t => {
  const page = await openPage(t);
  assert.equal(await page.getByRole('link', { name: 'Setup by app' }).count(), 0);
  // The connect box header holds the two tabs and nothing else.
  assert.equal(await page.locator('#connect a').count(), 0);
  // "Docs" and "Setup guide" open the documentation site in a new tab, not a dialog.
  const docsSite = 'https://open-names.mintlify.site';
  for (const [area, name, href] of [['header', 'Docs', docsSite], ['footer', 'Docs', docsSite], ['footer', 'Setup guide', `${docsSite}/install`]]) {
    const link = page.locator(area).getByRole('link', { name, exact: true });
    assert.equal(await link.getAttribute('href'), href, `${area} ${name}`);
    assert.equal(await link.getAttribute('target'), '_blank', `${area} ${name}`);
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer', `${area} ${name}`);
  }
  assert.equal(await page.getByRole('dialog').count(), 0);
  const author = page.locator('footer').getByRole('link', { name: '@analshaju_' });
  assert.equal(await author.getAttribute('href'), 'https://x.com/analshaju_');
  assert.equal(await author.getAttribute('rel'), 'noopener noreferrer');
  const docs = await readFile(join(root, '..', 'docs', 'install.mdx'), 'utf8');
  for (const app of ['Claude', 'Claude Code', 'Cursor', 'Codex', 'ChatGPT']) {
    assert.match(docs, new RegExp(`<Tab title="${app}"[ >]`), `${app} instructions`);
  }
  // Every client example, in the docs and the README, points at the address the site shows.
  const readme = await readFile(join(root, '..', 'README.md'), 'utf8');
  const quickStart = readme.slice(readme.indexOf('## Quick start'), readme.indexOf('## Example'));
  for (const app of ['Claude', 'Claude Code', 'Cursor', 'Codex', 'ChatGPT']) {
    assert.match(quickStart, new RegExp(`^### ${app}\\r?$`, 'm'), `${app} quick start`);
  }
  // Config values, command arguments and addresses on a line of their own.
  const pattern = /(?:"url": "|url = "|--url |--scope user opennames |^[ \t]*(?=https:))(https:[^"\s]+)/gm;
  for (const text of [docs, quickStart]) {
    const addresses = [...text.matchAll(pattern)];
    assert.ok(addresses.length >= 6, 'the examples were found');
    for (const [, address] of addresses) assert.equal(address, endpoint);
  }
});

test('Switching tabs while a copy is pending never shows a stale confirmation', async t => {
  const page = await openPage(t);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => new Promise(resolve => { window.finishCopy = resolve; });
  });
  await page.locator('#connect').getByTestId('copy').click();
  await page.locator('#connect').getByRole('tab', { name: 'Setup Prompt' }).click();
  await page.locator('#connect').getByRole('tab', { name: 'Setup Prompt', selected: true }).waitFor();
  await page.evaluate(() => window.finishCopy());
  assert.equal(await page.locator('#connect').getByTestId('copy').innerText(), 'Copy');
  assert.equal(await page.locator('#connect').getByRole('tabpanel').locator('code').innerText(), prompt);
});

test('The connect box and the closing section share the endpoint', async t => {
  const page = await openPage(t, 360);
  for (const block of ['#connect', '[data-testid=cta]']) {
    assert.equal(await page.locator(block + ' code').innerText(), endpoint);
    await page.locator(block).getByTestId('copy').click();
    await page.locator(block).getByText('Copied', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), endpoint);
  }
  await page.locator('#connect').getByRole('tab', { name: 'MCP URL' }).press('ArrowRight');
  await page.locator('#connect').getByRole('tab', { name: 'Setup Prompt', selected: true }).waitFor();
  assert.equal(await page.locator('#connect').getByTestId('copy').innerText(), 'Copy');
});

test('Client list shows one row on wide screens and two columns on phones', async t => {
  for (const [width, perRow] of [[1202, [5]], [768, [5]], [375, [2, 2, 1]]]) {
    const page = await openPage(t, width);
    const clients = page.getByTestId('clients');
    assert.equal(await clients.getByRole('heading').innerText(), 'Works with');
    assert.deepEqual(await clients.locator('li').allInnerTexts(), ['Claude Code', 'Claude', 'Cursor', 'Codex', 'ChatGPT']);
    assert.equal(await clients.locator('p').innerText(), 'Works with any MCP-compatible agent');
    assert.ok(await clients.locator('img').evaluateAll(images => images.length === 6 &&
      images.every(image => image.complete && image.naturalWidth > 0)));
    // Large enough for the thin lines of the MCP mark to stay sharp, and level with its text.
    const mark = await clients.locator('p').evaluate(line => {
      const logo = line.querySelector('img').getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(line.lastChild);
      const text = range.getBoundingClientRect();
      return { size: [logo.width, logo.height], off: Math.abs(logo.top + logo.height / 2 - text.top - text.height / 2) };
    });
    assert.deepEqual(mark.size, [24, 24], `logo size at ${width}px`);
    assert.ok(mark.off <= 1, `logo alignment at ${width}px`);
    const layout = await clients.locator('ul').evaluate(list => {
      const rows = new Map();
      for (const item of list.children) {
        const box = item.getBoundingClientRect();
        if (box.height > 40 || box.left < 0 || box.right > innerWidth) return null;
        rows.set(box.top, [...(rows.get(box.top) ?? []), box]);
      }
      const last = [...rows.values()].at(-1);
      const around = list.getBoundingClientRect();
      return { perRow: [...rows.values()].map(row => row.length),
        offCentre: last.length === 1 ? Math.abs(last[0].left + last[0].width / 2 - around.left - around.width / 2) : 0 };
    });
    assert.ok(layout, `tiles wrap or overflow at ${width}px`);
    assert.deepEqual(layout.perRow, perRow, `rows at ${width}px`);
    assert.ok(layout.offCentre < 1, `the last tile is centred at ${width}px`);
  }
});

// What the lookups returned on the date in the footnote; see lib/conversations.ts.
const chats = [
  { label: 'Name check', line: 'Check a name on npm and as a domain.',
    question: "I'm building a CLI that cleans up old git branches, called Prunely. Is the name free on npm, and is prunely.dev available?",
    chip: 'Used OpenNames · 2 checks', card: ['npm: prunely', 'No package found', 'prunely.dev', 'Not registered'],
    answer: "npm has no prunely package, and prunely.dev isn't registered.",
    closing: 'Want me to check prunely.com and PyPI as well?' },
  { label: 'Domain info', line: 'See who registered a domain and when it expires.',
    question: 'Who owns vercel.com and when does it expire?',
    chip: 'Used OpenNames · 1 check',
    card: ['Registrar', 'Amazon Registrar, Inc.', 'Created', '4 Oct 1999', 'Expires', '4 Oct 2029', 'Nameservers', 'zeit-world'],
    answer: "vercel.com is registered through Amazon Registrar and expires on 4 Oct 2029, though the record doesn't name an owner.",
    closing: 'Want me to look up any other domains?' },
  { label: 'Bulk check', line: 'Check several names in one request.',
    question: 'Check these names for my startup: prunkit, mossbyte, plovaro, twiglume. Which ones have a free .com?',
    chip: 'Used OpenNames · 4 checks',
    card: ['prunkit.com', 'Not registered', 'mossbyte.com', 'Taken', 'plovaro.com', 'Taken', 'twiglume.com', 'Not registered'],
    answer: "prunkit.com and twiglume.com aren't registered, while mossbyte.com and plovaro.com are taken.",
    closing: 'Want me to check .dev and npm for prunkit and twiglume?' },
];

/** An example types itself out for a few seconds, which can pass the default wait on a slow machine. */
const typing = { timeout: 8000 };

const demo = page => ({
  chat: page.getByRole('region', { name: 'Agent session' }),
  tab: name => page.locator('#how').getByRole('tab', { name }),
  selected: () => page.locator('#how').getByRole('tab', { selected: true }).innerText(),
});

test('Each tab shows its own line, question, check, card and closing line', async t => {
  const page = await openPage(t);
  const { chat, tab, selected } = demo(page);
  assert.equal((await page.locator('#how h2').innerText()).replace(/\s+/g, ' '), 'One question. Every registry checked.');
  assert.deepEqual(await page.locator('#how').getByRole('tab').allInnerTexts(), chats.map(example => example.label));
  assert.match(await page.locator('#how').innerText(), /Real results from the OpenNames MCP · checked 20 Dec 2026\. Registry data may have changed since\./);
  assert.match(await chat.innerText(), /^Claude\s+with OpenNames MCP/);
  for (const example of chats) {
    await tab(example.label).click();
    assert.equal(await selected(), example.label);
    assert.equal(await page.getByTestId('tab-line').innerText(), example.line);
    assert.equal(await chat.getByTestId('question').innerText(), example.question);
    assert.equal((await chat.getByTestId('tool-chip').innerText()).trim(), example.chip);
    assert.equal(await chat.getByTestId('answer').innerText(), example.answer);
    const card = (await chat.getByTestId('result-card').innerText()).split(/\s*\n\s*|\t/).filter(Boolean);
    assert.deepEqual(card, example.card);
    assert.equal(await chat.getByTestId('follow-up').innerText(), example.closing);
  }
});

test('The demo tabs work from the keyboard', async t => {
  const page = await openPage(t);
  const { tab, selected } = demo(page);
  // The tabs move focus a moment after a key press, so wait for it before pressing the next key.
  const focused = label => page.waitForFunction(text => document.activeElement?.textContent === text, label);
  await tab('Name check').focus();
  await page.keyboard.press('ArrowRight');
  await focused('Domain info');
  assert.equal(await selected(), 'Name check', 'arrows only move focus');
  await page.keyboard.press('Enter');
  assert.equal(await selected(), 'Domain info');
  await page.keyboard.press('End');
  await focused('Bulk check');
  await page.keyboard.press('Space');
  assert.equal(await selected(), 'Bulk check');
});

test('The demo plays like a chat, then moves to the next tab after about ten seconds', async t => {
  const page = await openPage(t, 1395, 'no-preference');
  const { chat, tab, selected } = demo(page);
  await page.locator('header a[href="#how"]').click();
  await chat.getByTestId('tool-chip').getByText('Checking registries…').waitFor();
  assert.equal(await chat.getByTestId('answer').count(), 0, 'no answer while checking');
  await chat.getByTestId('answer').waitFor();
  assert.equal(await chat.getByTestId('result-card').count(), 0, 'the card comes after the answer');
  assert.equal(await chat.getByTestId('follow-up').count(), 0, 'the closing line comes last');
  await chat.getByTestId('follow-up').waitFor(typing);
  assert.equal(await selected(), 'Name check');
  // Clicking a tab jumps to it and restarts it, and so does clicking the selected one.
  await tab('Bulk check').click();
  await chat.getByText('Checking registries…').waitFor();
  await chat.getByTestId('follow-up').waitFor(typing);
  const started = Date.now();
  await tab('Bulk check').click();
  await chat.getByText('Checking registries…').waitFor();
  await page.locator('#how').getByRole('tab', { name: 'Name check', selected: true }).waitFor({ timeout: 13_000 });
  const took = Date.now() - started;
  assert.ok(took > 8500 && took < 12_000, `the next example started after ${took}ms`);
});

test('Pause stops the auto-advance, and replay restarts the current example on mobile', async t => {
  const page = await openPage(t, 375, 'no-preference');
  const { chat, tab, selected } = demo(page);
  await chat.scrollIntoViewIfNeeded();
  await chat.getByText('Checking registries…').waitFor();
  await page.getByRole('button', { name: 'Pause demo' }).click();
  // The example in progress finishes, and stays.
  await chat.getByTestId('follow-up').waitFor(typing);
  await page.waitForTimeout(10_500);
  assert.equal(await selected(), 'Name check');
  await page.getByRole('button', { name: 'Run again' }).click();
  await chat.getByText('Checking registries…').waitFor();
  await tab('Domain info').click();
  await chat.getByTestId('result-card').getByText('Nameservers').waitFor(typing);
  await page.getByRole('button', { name: 'Play demo' }).click();
  await page.locator('#how').getByRole('tab', { name: 'Bulk check', selected: true }).waitFor({ timeout: 12_000 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
});

test('With reduced motion the conversation is shown finished and stays put', async t => {
  const page = await openPage(t);
  const { chat, tab, selected } = demo(page);
  await chat.scrollIntoViewIfNeeded();
  await tab('Domain info').click();
  assert.equal(await chat.getByTestId('follow-up').count(), 1, 'finished straight away');
  assert.equal(await page.getByRole('button', { name: 'Pause demo' }).count(), 0);
  await page.waitForTimeout(10_500);
  assert.equal(await selected(), 'Domain info');
});

test('The demo is centred, with tabs on one line and the card inside equal padding', async t => {
  for (const [width, padding] of [[1440, 24], [1024, 24], [375, 16], [320, 16]]) {
    const page = await openPage(t, width);
    const { chat, tab } = demo(page);
    for (const example of chats) {
      await tab(example.label).click();
      const fit = await chat.evaluate(section => {
        const panel = section.getBoundingClientRect();
        const body = section.lastElementChild.getBoundingClientRect();
        const card = section.querySelector('[data-testid=result-card]').getBoundingClientRect();
        const list = document.querySelector('#how [role=tablist]');
        const tabs = [...list.children].map(item => item.getBoundingClientRect());
        const around = list.getBoundingClientRect();
        return {
          outside: [...section.querySelectorAll('*')].filter(part => {
            const box = part.getBoundingClientRect();
            return box.width && (box.left < panel.left || box.right > panel.right);
          }).length,
          width: panel.width, height: panel.height,
          offCentre: Math.abs(panel.left + panel.width / 2 - document.documentElement.clientWidth / 2),
          padding: [Math.round(card.left - body.left), Math.round(body.right - card.right)],
          oneLine: new Set(tabs.map(box => box.top)).size === 1 && tabs.every(box => box.height === 40),
          tabsInside: around.left >= 0 && around.right <= innerWidth && tabs.every(box => box.right <= around.right),
          clipped: [...list.children].some(item => item.scrollWidth > item.clientWidth),
        };
      });
      const at = `${example.label} at ${width}px`;
      assert.equal(fit.outside, 0, at);
      assert.ok(fit.width <= 760 && fit.offCentre < 1, `card width and centring, ${at}`);
      assert.ok(fit.height >= 480, `card height, ${at}`);
      assert.deepEqual(fit.padding, [padding, padding], at);
      assert.ok(fit.oneLine && fit.tabsInside && !fit.clipped, `tabs, ${at}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, at);
    }
  }
});

test('Navigation, docs and connection links work on narrow screens', async t => {
  const page = await openPage(t, 360);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.locator('header').getByText('Tools', { exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#tools');
  await page.locator('footer').getByText('MCP endpoint').click();
  assert.equal(new URL(page.url()).hash, '#connect');
  for (const width of [320, 390, 768, 1024, 1202, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.ok(await page.getByTestId('brand').last().evaluate(el => el.scrollWidth <= el.clientWidth),
      `The OpenNames wordmark should fit at ${width}px`);
  }
});

test('Star on GitHub is the header call to action and opens the repository in a new tab', async t => {
  for (const width of [1202, 375, 320]) {
    const page = await openPage(t, width);
    const header = page.locator('header');
    assert.equal(await header.getByRole('link', { name: 'Connect' }).count(), 0);
    const star = header.getByRole('link', { name: 'Star on GitHub' });
    // Visible without opening the menu, and on one line inside the page.
    const box = await star.boundingBox();
    assert.ok(box.height === 40 && box.x >= 0 && box.x + box.width <= width, `button at ${width}px`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.equal(await star.getAttribute('href'), 'https://github.com/AnalShaju/opennames');
    assert.equal(await star.getAttribute('target'), '_blank');
    assert.equal(await star.getAttribute('rel'), 'noopener noreferrer');
  }
});

test('The mobile menu closes on Escape, returning focus, and on an outside click', async t => {
  const page = await openPage(t, 390);
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  assert.equal(await menu.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  assert.ok(await menu.evaluate(element => element === document.activeElement));
  await menu.click();
  // The open menu covers the top of the page, so click well below it.
  await page.mouse.click(195, 800);
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
});

test('The license dialog shows the repository license and closes', async t => {
  const page = await openPage(t);
  await page.locator('footer').getByText('MIT License').click();
  const dialog = page.getByRole('dialog');
  const license = await readFile(join(root, '..', 'LICENSE'), 'utf8');
  const holder = license.match(/^Copyright.*$/m)[0].trim();
  assert.ok((await dialog.innerText()).includes(holder));
  await dialog.getByRole('button', { name: 'Close' }).click();
  await dialog.waitFor({ state: 'hidden' });
});

test('When the clipboard is unavailable the text is selected for manual copying', async t => {
  const page = await openPage(t);
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); });
  await page.locator('#connect').getByTestId('copy').click();
  await page.locator('#connect').getByText('Copy manually').waitFor();
  const prompt = await page.locator('#connect').getByRole('tabpanel').locator('code').innerText();
  assert.equal(await page.evaluate(() => getSelection().toString()), prompt);
});

test('A dialog ignores backdrop clicks, closes on Escape and returns focus to its trigger', async t => {
  const page = await openPage(t);
  const trigger = page.getByRole('button', { name: 'MIT License' });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await page.mouse.click(8, 8);
  assert.ok(await dialog.isVisible());
  assert.equal(new URL(page.url()).hash, '', 'The trigger should not navigate');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate(element => element === document.activeElement));
});

test('Opening a dialog does not move the page when the browser shows scrollbars', async t => {
  const desktop = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  t.after(() => desktop.close());
  const page = await desktop.newPage({ viewport: { width: 1440, height: 850 }, reducedMotion: 'reduce' });
  await page.goto(server.url);
  const header = page.locator('header');
  await page.locator('footer').scrollIntoViewIfNeeded();
  const before = await header.boundingBox();
  await page.locator('footer').getByText('MIT License').click();
  await page.getByRole('dialog').waitFor();
  assert.deepEqual(await header.boundingBox(), before);
});

test('The page still scrolls behind an open dialog, which is announced as modal', async t => {
  const page = await openPage(t);
  await page.locator('footer').getByText('MIT License').click();
  assert.equal(await page.getByRole('dialog').getAttribute('aria-modal'), 'true');
  const scrolled = await page.evaluate(() => scrollY);
  assert.ok(scrolled > 0, 'the footer is below the first screen');
  await page.mouse.move(40, 400);
  await page.mouse.wheel(0, -300);
  await page.waitForFunction(from => scrollY < from, scrolled);
});

test('The license is in the exported HTML without opening the dialog', async () => {
  const html = await (await fetch(server.url)).text();
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, '');
  assert.match(markup, /Permission is hereby granted/);
});

test('A right or middle click on a tab does not select it', async t => {
  const page = await openPage(t);
  for (const button of ['right', 'middle']) {
    await page.locator('#connect').getByRole('tab', { name: 'Setup Prompt' }).click({ button });
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#connect').getByRole('tab', { selected: true }).innerText(), 'MCP URL', `${button} click`);
  }
});

test('Tabs follow Home and End, and a mouse click draws no keyboard focus ring', async t => {
  const page = await openPage(t);
  const tab = page.locator('#connect').getByRole('tab', { name: 'Setup Prompt' });
  await tab.click();
  assert.equal(await tab.evaluate(element => element.matches(':focus-visible')), false);
  await tab.press('Home');
  await page.locator('#connect').getByRole('tab', { name: 'MCP URL', selected: true }).waitFor();
  await page.locator('#connect').getByRole('tab', { name: 'MCP URL' }).press('End');
  await page.locator('#connect').getByRole('tab', { name: 'Setup Prompt', selected: true }).waitFor();
});
