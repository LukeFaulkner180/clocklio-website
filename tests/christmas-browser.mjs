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
        await page.getByRole('dialog', { name: /10% off Clockx/ }).waitFor({ state: 'visible' });
        assert.equal(await page.locator('[data-header] .dr-santa-hat').count(), 1);
        assert.doesNotMatch(await page.locator('[data-header] .brand > img').first().getAttribute('src'), /remembrance/);
        for (const price of ['£134.99', '£197.99', '£332.99']) assert.ok((await page.locator('.dr-christmas-dialog').textContent()).includes(price));
        const dimensions = await page.locator('.dr-christmas-dialog').evaluate(element => ({ width: element.clientWidth, content: element.scrollWidth }));
        assert.ok(dimensions.content <= dimensions.width + 1, 'Offer must not overflow at ' + width + 'px');
        await page.screenshot({ path: path.join(artifacts, 'christmas-offer-' + engineName + '-' + width + '.png') });
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.dr-christmas-dialog').isVisible(), false);
        assert.equal(await page.evaluate(() => sessionStorage.getItem('dayridge_christmas_offer_2026_dismissed')), '1');
        await page.reload();
        await page.waitForTimeout(3700);
        assert.equal(await page.locator('.dr-christmas-dialog').isVisible(), false, 'Dismissal must survive a reload in the same session');
        await page.getByRole('button', { name: 'View Christmas offer' }).click();
        await page.getByRole('link', { name: 'Get the Christmas offer' }).click();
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
  console.log('Christmas offer passed Chromium and WebKit checks: mobile/desktop, prices, dismissal, enquiry handoff and expiry.');
} finally { server.close(); }
