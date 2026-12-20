import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { serveStatic } from './static-server.mjs';

// These tests run against the real static export, built once with and once without MCP_URL.
const root = fileURLToPath(new URL('..', import.meta.url));
const endpoint = 'https://server.example.org/mcp';
let workspace, server, preview, browser;

async function exportSite(name, url) {
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
  delete env.MCP_URL;
  if (url) env.MCP_URL = url;
  const build = spawnSync(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build'],
    { cwd: root, env, encoding: 'utf8' });
  assert.equal(build.status, 0, build.stdout + build.stderr);
  const target = join(workspace, name);
  await cp(join(root, 'out'), target, { recursive: true });
  return serveStatic(target);
}

before(async () => {
  workspace = await mkdtemp(join(tmpdir(), 'opennames-site-'));
  server = await exportSite('configured', endpoint);
  // Built last so that website/out never keeps the test endpoint.
  preview = await exportSite('preview');
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
});
after(async () => {
  await browser?.close();
  server?.close();
  preview?.close();
  if (workspace) await rm(workspace, { recursive: true, force: true });
});

async function openPage(t, width = 1202, reducedMotion = 'reduce', site = server) {
  const page = await browser.newPage({
    viewport: { width, height: 850 },
    permissions: ['clipboard-read', 'clipboard-write'],
    reducedMotion,
  });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  const response = await page.goto(site.url);
  assert.equal(response.status(), 200, 'Landing page should load');
  await page.evaluate(() => document.fonts.ready);
  return page;
}

test('Without a deployment URL the preview never offers a placeholder to copy', async t => {
  const page = await openPage(t, 390, 'reduce', preview);
  for (const name of ['Setup Prompt', 'MCP URL']) {
    await page.getByRole('tab', { name }).click();
    assert.match(await page.getByTestId('hero').innerText(), /pending/i);
    assert.ok(await page.locator('#connect').getByTestId('copy').isDisabled());
    assert.doesNotMatch(await page.getByRole('tabpanel').innerText(), /https?:/);
  }
  assert.ok(await page.getByTestId('cta').getByTestId('copy').isDisabled());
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
  assert.deepEqual(await page.getByTestId('brand').allTextContents(), ['OpenNames', 'OpenNames', 'OpenNames']);
  assert.equal(await page.locator('header a[href^="https://github.com/"]').getAttribute('href'),
    'https://github.com/AnalShaju/opennames');
  assert.match(prompt, /Streamable HTTP/);
  assert.match(prompt, /no authentication/i);
  assert.match(prompt, /preserve.*existing MCP/i);
  assert.match(prompt, /verify.*domain_lookup.*example\.com/i);
  const header = page.locator('#connect');
  await header.getByTestId('copy').click();
  await header.getByText('Copied', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prompt);
  await header.getByRole('link', { name: 'Setup by app' }).click();
  const docs = page.getByRole('dialog');
  assert.equal(await docs.getByTestId('client-guide').locator('li').count(), 8);
  assert.match(await docs.getByRole('link').getAttribute('href'), /docs\/setup\.mdx$/);
});

test('Switching tabs while a copy is pending never shows a stale confirmation', async t => {
  const page = await openPage(t);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => new Promise(resolve => { window.finishCopy = resolve; });
  });
  await page.locator('#connect').getByTestId('copy').click();
  await page.getByRole('tab', { name: 'MCP URL' }).click();
  await page.evaluate(() => window.finishCopy());
  assert.equal(await page.locator('#connect').getByTestId('copy').innerText(), 'Copy');
  assert.equal(await page.getByRole('tabpanel').locator('code').innerText(), endpoint);
});

test('Manual configuration, the closing button and the guide share the deployment URL', async t => {
  const page = await openPage(t, 360);
  const tab = page.getByRole('tab', { name: 'Setup Prompt' });
  await tab.press('ArrowRight');
  await page.getByRole('tab', { name: 'MCP URL', selected: true }).waitFor();
  for (const block of ['#connect', '[data-testid=cta]']) {
    assert.equal(await page.locator(block + ' code').innerText(), endpoint);
    await page.locator(block).getByTestId('copy').click();
    await page.locator(block).getByText('Copied', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), endpoint);
  }
  await tab.click();
  assert.equal(await page.locator('#connect').getByTestId('copy').innerText(), 'Copy');
  assert.match(await page.getByRole('tabpanel').innerText(), /domain_lookup/);
  await page.locator('footer').getByText('Setup guide').click();
  const guide = await page.getByRole('dialog').innerText();
  assert.match(guide, /Streamable HTTP/);
  assert.ok(guide.includes(endpoint));
  assert.doesNotMatch(guide, /not live/i);
});

test('Client list identifies all eight targets without claiming verification', async t => {
  const page = await openPage(t);
  assert.match(await page.getByTestId('clients').locator('p').innerText(), /testing pending/i);
  assert.deepEqual((await page.getByTestId('clients').locator('li').allInnerTexts()).sort(),
    ['ChatGPT', 'Claude', 'Claude Code', 'Codex', 'Cursor', 'Gemini CLI', 'OpenClaw', 'OpenCode']);
  assert.ok(await page.getByTestId('clients').locator('img').evaluateAll(images => images.length === 8 &&
    images.every(image => image.complete && image.naturalWidth > 0)));
});

test('The demo animates on entry, advances to the next example and restarts on return', async t => {
  const page = await openPage(t, 1395, 'no-preference');
  const section = page.getByRole('region', { name: 'Agent session' });
  const pending = section.getByText('checking', { exact: true });
  const enter = () => page.locator('header a[href="#how"]').click();
  await enter();
  await pending.first().waitFor();
  const first = await section.getByTestId('question').innerText();
  await pending.first().waitFor({ state: 'hidden' });
  await page.waitForFunction(question => document.querySelector('[data-testid=question]').innerText !== question,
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
    assert.ok(await page.getByTestId('brand').last().evaluate(el => el.scrollWidth <= el.clientWidth),
      `The OpenNames wordmark should fit at ${width}px`);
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
  const prompt = await page.getByRole('tabpanel').locator('code').innerText();
  assert.equal(await page.evaluate(() => getSelection().toString()), prompt);
});

test('A dialog ignores backdrop clicks, closes on Escape and returns focus to its trigger', async t => {
  const page = await openPage(t);
  const trigger = page.getByRole('link', { name: 'Setup by app' });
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
  const before = await header.boundingBox();
  await header.getByText('Docs', { exact: true }).click();
  await page.getByRole('dialog').waitFor();
  assert.deepEqual(await page.locator('header').boundingBox(), before);
});

test('The page still scrolls behind an open dialog, which is announced as modal', async t => {
  const page = await openPage(t);
  await page.locator('header').getByText('Docs', { exact: true }).click();
  assert.equal(await page.getByRole('dialog').getAttribute('aria-modal'), 'true');
  await page.mouse.move(40, 400);
  await page.mouse.wheel(0, 600);
  await page.waitForFunction(() => scrollY > 0);
});

test('The setup guide and license are in the exported HTML without opening a dialog', async () => {
  const html = await (await fetch(preview.url)).text();
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, '');
  assert.match(markup, /Find your app’s MCP settings/);
  assert.match(markup, /Permission is hereby granted/);
});

test('A right or middle click on a tab does not select it', async t => {
  const page = await openPage(t);
  for (const button of ['right', 'middle']) {
    await page.getByRole('tab', { name: 'MCP URL' }).click({ button });
    await page.waitForTimeout(100);
    assert.equal(await page.getByRole('tab', { selected: true }).innerText(), 'Setup Prompt', `${button} click`);
  }
});

test('Tabs follow Home and End, and a mouse click draws no keyboard focus ring', async t => {
  const page = await openPage(t);
  const url = page.getByRole('tab', { name: 'MCP URL' });
  await url.click();
  assert.equal(await url.evaluate(element => element.matches(':focus-visible')), false);
  await url.press('Home');
  await page.getByRole('tab', { name: 'Setup Prompt', selected: true }).waitFor();
  await page.getByRole('tab', { name: 'Setup Prompt' }).press('End');
  await page.getByRole('tab', { name: 'MCP URL', selected: true }).waitFor();
});
