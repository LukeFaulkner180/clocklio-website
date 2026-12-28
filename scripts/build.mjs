import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { prepareSeo } from './seo.mjs';

const suppliedPath = (process.env.SITE_BASE_PATH || '').trim();
if (!/^(?:\/[A-Za-z0-9._-]*)*\/?$/.test(suppliedPath) || suppliedPath.split('/').some(part => part === '.' || part === '..')) throw new Error('SITE_BASE_PATH must be a safe absolute URL path.');
const basePath = suppliedPath.replace(/\/+$/, '');
const siteConfig = JSON.parse(await readFile(new URL('../content/site.json', import.meta.url), 'utf8'));
// The checked-in static pages still contain the former project URL.
const sourceSiteURL = 'https://lukefaulkner180.github.io/clocklio-website/';
const sourceAppURL = 'https://clocklio.pages.dev/';
const suppliedURL = process.env.SITE_URL;
const siteURL = suppliedURL ? new URL(suppliedURL.replace(/\/+$/, '') + '/') : null;
if (siteURL && (!['https:', 'http:'].includes(siteURL.protocol) || siteURL.username || siteURL.password || siteURL.search || siteURL.hash || siteURL.pathname !== basePath + '/')) throw new Error('SITE_URL must match SITE_BASE_PATH and use HTTP or HTTPS.');
const destination = new URL('../dist/', import.meta.url);
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
await cp(new URL('../public/', import.meta.url), destination, { recursive: true });

async function prepare(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { await prepare(file); continue; }
    if (!/\.(?:html|css|xml|txt)$/.test(entry.name)) continue;
    let content = await readFile(file, 'utf8');
    if (siteURL) content = content.replaceAll(sourceSiteURL, siteURL.href);
    content = content.replaceAll(sourceAppURL, siteConfig.appURL);
    // Keep the regular logo as the default. The seasonal module adds December's
    // hat at runtime and removes it automatically when the offer finishes.
    if (entry.name.endsWith('.html')) {
      content = content.replace(/<header\b[^>]*\bdata-header\b[^>]*>[\s\S]*?<\/header>/gi, header =>
        header.replace(/(\bsrc=["'][^"']*\/)dayridge-logo-horizontal-remembrance\.svg(?:\?[^"']*)?(["'])/gi,
          '$1dayridge-logo-horizontal.svg?v=5$2'));
    }
    if (entry.name.endsWith('.html')) {
      // Google Search supports PNG/ICO favicons. Use stable root URLs on
      // every page so crawlers find the same brand icon across the site.
      content = content.replace(/<link\b[^>]*\brel=["'](?:icon|shortcut icon|apple-touch-icon)["'][^>]*>\s*/gi, '');
      content = content.replace('</head>', [
        '<link rel="icon" type="image/x-icon" href="/favicon.ico">',
        '<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">',
        '<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png">',
        '<link rel="icon" type="image/svg+xml" href="/assets/dayridge-favicon.svg">',
        '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
        '</head>',
      ].join('\n'));
    }
    if (basePath && entry.name.endsWith('.html')) content = content.replace(/(\b(?:href|src)=["'])\/(?!\/)/gi, '$1' + basePath + '/');
    if (basePath && entry.name.endsWith('.css')) content = content.replace(/(url\(["']?)\/(?!\/)/gi, '$1' + basePath + '/');
    await writeFile(file, content);
  }
}
await prepare(fileURLToPath(destination));
await prepareSeo(fileURLToPath(destination));

// Give each published stylesheet a content-based URL. Keep the original copy
// available for older cached pages while the current HTML loads fresh styles.
const stylesheetVersions = new Map();
for (const name of ['styles.css', 'experience.css', 'polish.css', 'resources.css', 'launch.css', 'seo-features.css', 'social-profiles.css', 'knowledge-base.css', 'geo-clockin.css', 'roadmap.css']) {
  const content = await readFile(new URL(name, destination));
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 12);
  const versionedName = name.replace('.css', '.' + hash + '.css');
  stylesheetVersions.set(name, versionedName);
  await writeFile(new URL(versionedName, destination), content);
}
// Keep the shared styles in the same cascade order, but deliver one blocking
// stylesheet instead of three separate downloads on all main marketing pages.
const coreCssParts = await Promise.all(['styles.css', 'experience.css', 'polish.css']
  .map(name => readFile(new URL(name, destination), 'utf8')));
const coreCss = coreCssParts.join('\n');
const coreCssHash = createHash('sha256').update(coreCss).digest('hex').slice(0, 12);
const coreCssName = `dayridge-core.${coreCssHash}.css`;
await writeFile(new URL(coreCssName, destination), coreCss);
let coreBundlePages = 0;
// Fingerprint the main navigation script so old browser caches do not keep stale menu links.
const mainScript = await readFile(new URL('main.js', destination));
const mainHash = createHash('sha256').update(mainScript).digest('hex').slice(0, 12);
const mainScriptName = `main.${mainHash}.js`;
await writeFile(new URL(mainScriptName, destination), mainScript);
const socialScript = await readFile(new URL('social-profiles.js', destination));
const socialHash = createHash('sha256').update(socialScript).digest('hex').slice(0, 12);
const socialScriptName = `social-profiles.${socialHash}.js`;
await writeFile(new URL(socialScriptName, destination), socialScript);
const trainingScript = await readFile(new URL('knowledge-base.js', destination));
const trainingHash = createHash('sha256').update(trainingScript).digest('hex').slice(0, 12);
const trainingScriptName = `knowledge-base.${trainingHash}.js`;
await writeFile(new URL(trainingScriptName, destination), trainingScript);
async function versionStyles(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { await versionStyles(file); continue; }
    if (!entry.name.endsWith('.html')) continue;
    const html = await readFile(file, 'utf8');
    const versioned = html.replace(/(href=["'])([^"']*\/)(styles|experience|polish|resources|launch|seo-features|social-profiles|knowledge-base|geo-clockin|roadmap)\.css(?:\?[^"']*)?(["'])/g,
      (_, attribute, prefix, name, quote) => attribute + prefix + stylesheetVersions.get(name + '.css') + quote);
    const withSocialVersion = versioned.replace(/(src=["'])([^"']*\/)social-profiles\.js(?:\?[^"']*)?(["'])/g,
      (_, attribute, prefix, quote) => attribute + prefix + socialScriptName + quote);
    const withTrainingVersion = withSocialVersion.replace(/(src=["'])([^"']*\/)knowledge-base\.js(?:\?[^"']*)?(["'])/g, (_, attribute, prefix, quote) => attribute + prefix + trainingScriptName + quote);
    const withMainVersion = withTrainingVersion.replace(/(src=["'])([^"']*\/)main\.js(?:\?[^"']*)?(["'])/g,
      (_, attribute, prefix, quote) => attribute + prefix + mainScriptName + quote);
    const withSharedCss = withMainVersion.replace(
      /<link rel="stylesheet" href="([^"]*\/)styles\.[a-f0-9]{12}\.css">\s*<link rel="stylesheet" href="[^"]*\/experience\.[a-f0-9]{12}\.css">\s*<link rel="stylesheet" href="[^"]*\/polish\.[a-f0-9]{12}\.css">/g,
      (_, prefix) => {
        coreBundlePages++;
        return `<link rel="stylesheet" href="${prefix}${coreCssName}">`;
      },
    );
    await writeFile(file, withSharedCss);
  }
}
await versionStyles(fileURLToPath(destination));
if (coreBundlePages < 3) throw new Error('Expected core CSS bundle on the main marketing pages.');

// GitHub Pages does not serve Cloudflare-style _headers. Harden each final
// HTML document using a CSP meta element before subresources are discovered.
// Inline scripts (including JSON-LD and countdown) are hashed after all build
// transforms; avoid unsafe-inline for scripts. HTTP-only controls such as
// frame-ancestors and HSTS still need hosting/CDN response headers.
async function hardenHtml(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { await hardenHtml(file); continue; }
    if (!entry.name.endsWith('.html')) continue;
    let html = await readFile(file, 'utf8');
    if (/<meta\b[^>]*http-equiv=["']content-security-policy["']/i.test(html)) throw new Error('Duplicate CSP in ' + file);
    if (!/<head\b[^>]*>/i.test(html)) throw new Error('Missing HTML head in ' + file);
    const hashes = new Set();
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/\bsrc\s*=/i.test(match[1])) continue;
      hashes.add("'sha256-" + createHash('sha256').update(match[2].replace(/\r\n?/g, '\n')).digest('base64') + "'");
    }
    const policy = [
      "default-src 'self'", "base-uri 'self'", "object-src 'none'",
      "script-src 'self'" + (hashes.size ? ' ' + [...hashes].join(' ') : ''),
      "script-src-attr 'none'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com", "img-src 'self' data: blob:",
      "connect-src 'self' https://gfqewchszhnaupukjcyb.supabase.co",
      "frame-src 'none'", "form-action 'self'"
    ].join('; ');
    const tags = '\n<meta http-equiv="Content-Security-Policy" content="' + policy + '">\n<meta name="referrer" content="strict-origin-when-cross-origin">\n';
    // Keep charset first when present, while still placing CSP before resources.
    const charset = /<head\b[^>]*>\s*<meta\b[^>]*charset=["'][^"']+["'][^>]*>/i;
    html = charset.test(html) ? html.replace(charset, match => match + tags) : html.replace(/<head\b[^>]*>/i, match => match + tags);
    await writeFile(file, html);
  }
}
await hardenHtml(fileURLToPath(destination));

await writeFile(new URL('.nojekyll', destination), '');
console.log('Built plain HTML, CSS and JavaScript into dist/ for ' + (siteURL?.href || basePath + '/') + '.');
