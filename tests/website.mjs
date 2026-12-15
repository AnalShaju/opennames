import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const endpoint = 'https://server.example.org/mcp';
let server, preview, browser;
before(async () => {
  const original = process.env.MCP_URL;
  try {
    delete process.env.MCP_URL;
    preview = await createServer({ cacheDir: '../node_modules/.vite-preview-test', root: 'website', server: { host: '127.0.0.1', port: 0 } });
    await preview.listen();
    process.env.MCP_URL = endpoint;
    server = await createServer({ cacheDir: '../node_modules/.vite-site-test', root: 'website', server: { host: '127.0.0.1', port: 0 } });
    await server.listen();
  } finally {
    if (original === undefined) delete process.env.MCP_URL;
    else process.env.MCP_URL = original;
  }
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
});
after(async () => {
  await browser?.close();
  await server?.close();
  await preview?.close();
});

async function openPage(t, width = 1202, reducedMotion = 'reduce', site = server) {
  const page = await browser.newPage({
    viewport: { width, height: 850 },
    permissions: ['clipboard-read', 'clipboard-write'],
    reducedMotion,
  });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  const response = await page.goto(site.resolvedUrls.local[0]);
  assert.equal(response.status(), 200, 'Landing page should load');
  await page.evaluate(() => document.fonts.ready);
  return page;
}

test('Preview labels the example in both places and prevents copying a placeholder', async t => {
  const page = await openPage(t, 390, 'reduce', preview);
  for (const block of ['.hero', '.cta']) {
    assert.match(await page.locator(block).innerText(), /example URL/i);
    assert.ok(await page.locator(block + ' .copy').isDisabled());
  }
  await page.locator('.hero').getByText('Setup guide').click();
  assert.match(await page.getByRole('dialog').innerText(), /not live/i);
});

test('Both buttons copy the configured URL and setup explains the remote connection', async t => {
  const page = await openPage(t);
  assert.equal(await page.getByRole('tab').count(), 0);
  for (const block of ['.hero', '.cta']) {
    assert.equal(await page.locator(block + ' code').innerText(), endpoint);
    await page.locator(block + ' .copy').click();
    await page.locator(block).getByText('Copied', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), endpoint);
  }
  await page.locator('.hero').getByText('Setup guide').click();
  const guide = await page.getByRole('dialog').innerText();
  assert.match(guide, /Streamable HTTP/);
  assert.ok(guide.includes(endpoint));
  assert.doesNotMatch(guide, /not live/i);
});

test('Client list identifies all eight targets without claiming verification', async t => {
  const page = await openPage(t);
  assert.match(await page.locator('.agents p').innerText(), /testing pending/i);
  assert.deepEqual((await page.locator('.agents li').allInnerTexts()).sort(),
    ['ChatGPT', 'Claude', 'Claude Code', 'Codex', 'Cursor', 'Gemini CLI', 'OpenClaw', 'OpenCode']);
  assert.ok(await page.locator('.agents img').evaluateAll(images => images.length === 8 &&
    images.every(image => image.complete && image.naturalWidth > 0)));
});

test('The demo animates on entry, advances to the next example and restarts on return', async t => {
  const page = await openPage(t, 1395, 'no-preference');
  const section = page.getByRole('region', { name: 'Agent session' });
  const pending = section.getByText('checking', { exact: true });
  const enter = () => page.locator('header a[href="#how"]').click();
  await enter();
  await pending.first().waitFor();
  const first = await section.locator('.question').innerText();
  await pending.first().waitFor({ state: 'hidden' });
  await page.waitForFunction(question => document.querySelector('.question').innerText !== question,
    first, { timeout: 6000 });
  await pending.first().waitFor({ state: 'hidden' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await section.waitFor({ state: 'attached' });
  await enter();
  await pending.first().waitFor();
  assert.ok(await section.evaluate(el => el.getAnimations({ subtree: true }).length > 0));
});

test('Pausing holds the answers, and replay runs the selected example on mobile', async t => {
  const page = await openPage(t, 390, 'no-preference');
  const section = page.getByRole('region', { name: 'Agent session' });
  await section.scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Pause demo' }).click();
  const pending = section.getByText('checking', { exact: true });
  assert.equal(await pending.count(), 0);
  await page.getByRole('button', { name: 'Play demo' }).click();
  await pending.first().waitFor();
  await page.getByRole('button', { name: /Research a domain/ }).click();
  await section.getByText('1995-08-14').waitFor();
  await page.getByRole('button', { name: 'Run again' }).click();
  await pending.first().waitFor();
  await section.getByText('2027-08-13').waitFor();
  assert.match(await section.innerText(), /domain_lookup/);
});

test('Example choices change the agent session and replay finishes the selected example', async t => {
  const page = await openPage(t);
  for (const [label, tool] of [
    ['Name a new project', 'name_check'], ['Research a domain', 'domain_lookup'],
    ['Check package names', 'pypi_lookup'],
  ]) {
    await page.getByRole('button', { name: new RegExp(label) }).click();
    await page.getByRole('button', { name: 'Run again' }).click();
    const session = page.getByRole('region', { name: 'Agent session' });
    await session.getByText(new RegExp(tool)).waitFor();
    await session.getByText('checking', { exact: true }).first().waitFor({ state: 'hidden' });
    assert.match(await session.innerText(), /registered|not_found/);
  }
});

test('Navigation, docs and connection links work on narrow screens', async t => {
  const page = await openPage(t, 360);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.locator('header').getByText('Tools', { exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#tools');
  await page.locator('footer').getByText('Docs').click();
  assert.ok(await page.getByRole('dialog').isVisible());
  await page.keyboard.press('Escape');
  await page.locator('footer').getByText('MCP endpoint').click();
  assert.equal(new URL(page.url()).hash, '#connect');
  for (const width of [320, 390, 768, 1024, 1202, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
});
