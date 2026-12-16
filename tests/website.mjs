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

test('Without a deployment URL the preview never offers a placeholder to copy', async t => {
  const page = await openPage(t, 390, 'reduce', preview);
  for (const name of ['Setup Prompt', 'MCP URL']) {
    await page.getByRole('tab', { name }).click();
    assert.match(await page.locator('.hero').innerText(), /pending/i);
    assert.ok(await page.locator('#connect .copy').isDisabled());
    assert.doesNotMatch(await page.getByRole('tabpanel').innerText(), /https?:/);
  }
  assert.ok(await page.locator('.cta .copy').isDisabled());
  await page.locator('footer').getByText('Setup guide').click();
  assert.match(await page.getByRole('dialog').innerText(), /not live/i);
});

test('Setup Prompt is the default and copies safe connection and verification instructions', async t => {
  const page = await openPage(t);
  assert.deepEqual(await page.getByRole('tab').allInnerTexts(), ['Setup Prompt', 'MCP URL']);
  assert.equal(await page.getByRole('tab', { selected: true }).innerText(), 'Setup Prompt');
  const prompt = await page.getByRole('tabpanel').locator('code').innerText();
  assert.deepEqual(prompt.match(/https?:\/\/[^\s)]+/g), [endpoint]);
  assert.match(prompt, /OpenNames.*opennames/);
  assert.match(await page.title(), /^OpenNames /);
  assert.deepEqual(await page.locator('.brand, .wordmark').allTextContents(), ['OpenNames', 'OpenNames', 'OpenNames']);
  assert.equal(await page.locator('header a[href^="https://github.com/"]').getAttribute('href'),
    'https://github.com/AnalShaju/opennames');
  assert.match(prompt, /Streamable HTTP/);
  assert.match(prompt, /no authentication/i);
  assert.match(prompt, /preserve.*existing MCP/i);
  assert.match(prompt, /verify.*domain_lookup.*example\.com/i);
  const header = page.locator('#connect');
  await header.locator('.copy').click();
  await header.getByText('Copied', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prompt);
  await header.getByRole('link', { name: 'Setup by app' }).click();
  const docs = page.getByRole('dialog');
  assert.equal(await docs.locator('.client-guide li').count(), 8);
  assert.match(await docs.getByRole('link').getAttribute('href'), /docs\/setup\.mdx$/);
});

test('Switching tabs while a copy is pending never shows a stale confirmation', async t => {
  const page = await openPage(t);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => new Promise(resolve => { window.finishCopy = resolve; });
  });
  await page.locator('#connect .copy').click();
  await page.getByRole('tab', { name: 'MCP URL' }).click();
  await page.evaluate(() => window.finishCopy());
  assert.equal(await page.locator('#connect .copy').innerText(), 'Copy');
  assert.equal(await page.getByRole('tabpanel').locator('code').innerText(), endpoint);
});

test('Manual configuration, the closing button and the guide share the deployment URL', async t => {
  const page = await openPage(t, 360);
  const tab = page.getByRole('tab', { name: 'Setup Prompt' });
  await tab.press('ArrowRight');
  assert.equal(await page.getByRole('tab', { selected: true }).innerText(), 'MCP URL');
  for (const block of ['#connect', '.cta']) {
    assert.equal(await page.locator(block + ' code').innerText(), endpoint);
    await page.locator(block + ' .copy').click();
    await page.locator(block).getByText('Copied', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), endpoint);
  }
  await tab.click();
  assert.equal(await page.locator('#connect .copy').innerText(), 'Copy');
  assert.match(await page.getByRole('tabpanel').innerText(), /domain_lookup/);
  await page.locator('footer').getByText('Setup guide').click();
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
    assert.ok(await page.locator('.wordmark').evaluate(el => el.scrollWidth <= el.clientWidth),
      `The OpenNames wordmark should fit at ${width}px`);
  }
});
