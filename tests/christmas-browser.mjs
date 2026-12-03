import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, webkit } from 'playwright';

const root = path.resolve(process.env.QA_SITE_DIRECTORY || 'public');
const basePath = (process.env.QA_BASE_PATH || '').replace(/\/+$/, '');
const media = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (basePath && !pathname.startsWith(basePath + '/')) throw Error('Outside site');
    let file = path.resolve(root, '.' + (pathname.slice(basePath.length) || '/'));
    if (file !== root && !file.startsWith(root + path.sep)) throw Error('Outside site');
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    response.writeHead(200, { 'Content-Type': media[path.extname(file)] || 'application/octet-stream' });
    response.end(await readFile(file));
  } catch { response.writeHead(404); response.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port + basePath;
const artifacts = process.env.QA_ARTIFACT_DIRECTORY || 'artifacts';
await mkdir(artifacts, { recursive: true });

async function freezeDate(context, timestamp) {
  await context.addInitScript(now => {
    const NativeDate = Date;
    window.Date = class extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [now])); }
      static now() { return now; }
    };
  }, timestamp);
}

try {
  for (const [engineName, engine] of Object.entries({ chromium, webkit })) {
    const browser = await engine.launch();
    try {
      for (const width of [320, 390, 1440]) {
        const context = await browser.newContext({ viewport: { width, height: width === 1440 ? 1000 : 844 }, reducedMotion: 'reduce' });
        await freezeDate(context, Date.parse('2026-12-03T12:00:00Z'));
        await context.addInitScript(() => localStorage.setItem('dayridge_privacy_notice_v1', '1'));
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin + '/');
        await page.waitForTimeout(3700);
        assert.equal(await page.locator('.dr-santa-hat, .dr-christmas-banner, .dr-christmas-dialog, .dr-christmas-decor, .dr-christmas-chip').count(), 0, 'Homepage must keep its standard design');
        assert.equal(await page.locator('body.christmas-season').count(), 0);
        assert.doesNotMatch(await page.locator('[data-header] .brand > img').first().getAttribute('src'), /remembrance/);
        assert.doesNotMatch(await page.locator('.hero-copy').textContent(), /Christmas|CHRISTMAS10/);
        const dimensions = await page.evaluate(() => ({ width: innerWidth, content: document.documentElement.scrollWidth }));
        assert.ok(dimensions.content <= dimensions.width + 1, 'Homepage must not overflow at ' + width + 'px');
        await page.screenshot({ path: path.join(artifacts, 'standard-home-' + engineName + '-' + width + '.png') });
        await page.goto(origin + '/contact/?topic=plan&package=clocking&offer=CHRISTMAS10');
        await page.locator('.dr-christmas-enquiry').waitFor();
        assert.equal(await page.locator('#contact-form [name="package"]').inputValue(), 'clocking');
        assert.match(await page.locator('#contact-form [name="message"]').inputValue(), /CHRISTMAS10/);
        assert.equal(errors.length, 0, errors.join('\n'));
        await context.close();
      }

      for (const date of ['2026-11-30T12:00:00Z', '2027-01-01T00:00:00Z']) {
        const context = await browser.newContext();
        await freezeDate(context, Date.parse(date));
        const page = await context.newPage();
        await page.goto(origin + '/');
        assert.equal(await page.locator('.dr-santa-hat, .dr-christmas-banner, .dr-christmas-dialog').count(), 0);
        assert.doesNotMatch(await page.locator('[data-header] .brand > img').first().getAttribute('src'), /remembrance/);
        if (date.startsWith('2027')) {
          await page.goto(origin + '/contact/?topic=plan&package=clocking&offer=CHRISTMAS10');
          await page.locator('.dr-christmas-enquiry').waitFor();
          assert.match(await page.locator('.dr-christmas-enquiry').textContent(), /offer ended/);
          assert.equal(await page.locator('#contact-form [name="message"]').inputValue(), '');
        }
        await context.close();
      }
    } finally { await browser.close(); }
  }
  console.log('Standard homepage and existing offer enquiries passed Chromium and WebKit checks: mobile/desktop, no festive popup or decorations, and offer expiry.');
} finally { server.close(); }
