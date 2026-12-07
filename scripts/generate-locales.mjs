import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(path.join(root, 'localization/routes.json'), 'utf8'));
const languages = Object.keys(manifest.languages);
const dictionaries = Object.fromEntries(await Promise.all(languages.map(async lang => [
  lang,
  JSON.parse(await readFile(path.join(root, `localization/${lang}.json`), 'utf8'))
])));
const groupForPage = {
  home: 'index', quickPrice: 'snelleprijs', quoteCheck: 'offertecheck',
  configurator: 'configurator', privacy: 'legal', cookies: 'legal', terms: 'legal'
};
const sourceRoutes = {
  'index.html': 'home', 'snelleprijs.html': 'quickPrice',
  'offerte-vergelijker.html': 'quoteCheck', 'configurator.html': 'configurator',
  'privacy.html': 'privacy', 'cookies.html': 'cookies', 'algemene-voorwaarden.html': 'terms'
};

const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const decodeHtml = value => value.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, token => {
  const named = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>' };
  if (named[token]) return named[token];
  const hex = token.match(/^&#x([\da-f]+);$/i);
  const dec = token.match(/^&#(\d+);$/);
  return String.fromCodePoint(parseInt(hex?.[1] || dec?.[1] || '0', hex ? 16 : 10));
});

function mapsFor(lang, pageKey) {
  const group = groupForPage[pageKey];
  return dictionaries[lang][group] || {};
}

function rewriteTextNodes(html, textMap) {
  const raw = [];
  html = html.replace(/<(script|style|noscript|title|textarea|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, block => {
    raw.push(block);
    return `\u0000RAW${raw.length - 1}\u0000`;
  });
  html = html.replace(/>([^<>]+)</g, (whole, encoded) => {
    const source = decodeHtml(encoded);
    const key = source.trim();
    const translated = textMap[key];
    if (!translated) return whole;
    const left = source.match(/^\s*/)?.[0] || '';
    const right = source.match(/\s*$/)?.[0] || '';
    const stableKey = Buffer.from(key, 'utf8').toString('base64url');
    return `><!--rs-i18n:${stableKey}-->${left}${escapeHtml(translated)}${right}<`;
  });
  return html.replace(/\u0000RAW(\d+)\u0000/g, (_, index) => raw[Number(index)]);
}

function rewriteAttributes(html, attrMap) {
  return html.replace(/\b(aria-label|alt|placeholder|title)=("([^"]*)"|'([^']*)')/gi, (whole, name, quoted, double, single) => {
    const source = decodeHtml(double ?? single ?? '');
    const translated = attrMap[source];
    if (!translated) return whole;
    const stableKey = Buffer.from(source, 'utf8').toString('base64url');
    return `${name}=${quoted[0]}${escapeHtml(translated)}${quoted[0]} data-rs-source-${name}="${stableKey}"`;
  });
}

const switchNames = { nl: 'Nederlands', fr: 'Français', en: 'English' };
const switchLabels = { nl: 'Taal', fr: 'Langue', en: 'Language' };
const switchStyle = '<style id="rs-language-switch-style">.rs-language-switch{display:inline-flex;align-items:center;gap:3px;margin-inline-start:8px;flex:none}.rs-language-switch a{display:inline-flex;align-items:center;justify-content:center;min-width:40px;min-height:42px;padding:0 7px;border-radius:8px;color:inherit;text-decoration:none;font:700 .82rem/1 system-ui,sans-serif}.rs-language-switch a[aria-current=page]{background:#e7efe9;color:#315f4b}.rs-language-switch a:focus-visible{outline:3px solid #234838;outline-offset:2px}@media(max-width:620px){.rs-language-switch{gap:0;margin-inline-start:4px}.rs-language-switch a{min-width:34px;min-height:40px;padding-inline:4px}}</style>';
function switcherHtml(routesByLang, current) {
  const links = languages.map(code => `<a href="${routesByLang[code]}" hreflang="${manifest.languages[code].hreflang}" lang="${manifest.languages[code].htmlLang}" aria-label="${switchNames[code]}" data-rs-language="${code}"${code === current ? ' aria-current="page"' : ''}>${code.toUpperCase()}</a>`).join('');
  return `<nav class="rs-language-switch" aria-label="${switchLabels[current]}">${links}</nav>`;
}
function insertSwitcher(html, nav) {
  if (/<\/header>/i.test(html)) return html.replace(/<\/header>/i, `${nav}</header>`);
  const page = html.match(/<(\w+)\b[^>]*class="[^"]*\bpage\b[^"]*"[^>]*>/i);
  if (page) return html.replace(page[0], `${page[0]}${nav}`);
  return html.replace(/<body\b[^>]*>/i, match => `${match}${nav}`);
}

function localizedRoute(routeKey, lang) {
  return manifest.pages[routeKey].routes[lang];
}

function rewritePageLink(value, lang) {
  if (value === '' || value === '/') return localizedRoute('home', lang);
  const match = value.match(/^([^?#]*)([?#].*)?$/);
  const filename = match?.[1]?.split('/').pop();
  const pageKey = sourceRoutes[filename];
  return pageKey ? `${localizedRoute(pageKey, lang)}${match[2] || ''}` : value;
}

function pageRouteInfo(value) {
  if (value.startsWith('#') || value.startsWith('?')) return null;
  try {
    if (/^https?:/i.test(value)) {
      const url = new URL(value);
      if (url.origin !== manifest.origin) return null;
      value = `${url.pathname}${url.search}${url.hash}`;
    }
  } catch { return null; }
  const match = value.match(/^([^?#]*)([?#].*)?$/);
  const pathname = match?.[1] || '';
  const pageKey = pathname === '' || pathname === '/' ? 'home' : sourceRoutes[pathname.split('/').pop()];
  return pageKey ? { pageKey, suffix: match[2] || '' } : null;
}

function localizeLinks(html, lang) {
  html = html.replace(/\b(href|src|srcset)=((?:"[^"]*")|(?:'[^']*'))/gi, (whole, name, quoted) => {
    const quote = quoted[0], value = quoted.slice(1, -1);
    if (name.toLowerCase() === 'href') {
      const info = pageRouteInfo(value);
      if (info) return `href="${localizedRoute(info.pageKey, lang)}${escapeHtml(info.suffix)}" data-rs-route="${info.pageKey}" data-rs-suffix="${escapeHtml(info.suffix)}"`;
    }
    if (/^https?:/i.test(value) && name.toLowerCase() === 'href') {
      try {
        const url = new URL(value);
        if (url.origin === manifest.origin) {
          const route = rewritePageLink(`${url.pathname}${url.search}${url.hash}`, lang);
          if (route !== `${url.pathname}${url.search}${url.hash}`) return `${name}=${quote}${route}${quote}`;
        }
      } catch {}
      return whole;
    }
    if (/^(?:https?:|mailto:|tel:|data:|#)/i.test(value)) return whole;
    if (value.startsWith('/') && !value.startsWith('//')) {
      const localized = rewritePageLink(value.slice(1), lang);
      if (localized !== value.slice(1)) return `${name}=${quote}${localized}${quote}`;
      return whole;
    }
    if (name.toLowerCase() === 'href') {
      const localized = rewritePageLink(value, lang);
      if (localized !== value) return `${name}=${quote}${localized}${quote}`;
    }
    if (name.toLowerCase() === 'srcset') return `${name}=${quote}${value.replace(/(^|,\s*)assets\//g, '$1/assets/')}${quote}`;
    if (/^assets\//.test(value)) return `${name}=${quote}/${value}${quote}`;
    return whole;
  });
  return html.replace(/url\((['"]?)assets\//g, 'url($1/assets/');
}

function setMeta(html, name, content, attribute = 'name') {
  const escaped = escapeHtml(content);
  const matcher = new RegExp(`<meta\\s+${attribute}="${name}"[^>]*>`, 'i');
  const tag = `<meta ${attribute}="${name}" content="${escaped}">`;
  return matcher.test(html) ? html.replace(matcher, tag) : html.replace(/<head\b[^>]*>/i, match => `${match}\n  ${tag}`);
}

function seoHead(html, pageKey, lang, page, map) {
  const langMeta = manifest.languages[lang];
  const sourceTitle = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.replace(/&(?:amp|quot|apos|lt|gt);/g, token => decodeHtml(token)) || '';
  const sourceDescription = html.match(/<meta\s+name="description"\s+content=(['"])([\s\S]*?)\1/i)?.[2] || '';
  const title = map[sourceTitle] || sourceTitle;
  const description = map[decodeHtml(sourceDescription)] || decodeHtml(sourceDescription);
  html = html.replace(/<html\b[^>]*>/i, `<html lang="${langMeta.htmlLang}">`);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  if (description) html = setMeta(html, 'description', description);
  html = html.replace(/<meta\s+(property|name)="((?:og|twitter):(?:title|description))"\s+content=(['"])([\s\S]*?)\3\s*\/?>/gi, (whole, attr, name, q, content) => {
    const value = decodeHtml(content);
    const localized = map[value] || value;
    return `<meta ${attr}="${name}" content="${escapeHtml(localized)}">`;
  });
  html = html.replace(/<link\s+rel="(?:canonical|alternate)"[^>]*>\s*/gi, '');
  html = html.replace(/<meta\s+property="og:(?:locale|url)"[^>]*>\s*/gi, '');
  const canonical = `${manifest.origin}${page.routes[lang]}`;
  const alternates = Object.entries(page.routes).map(([alternateLang, href]) =>
    `<link rel="alternate" hreflang="${manifest.languages[alternateLang].hreflang}" href="${manifest.origin}${href}">`
  ).join('\n  ');
  const tags = `<link rel="canonical" href="${canonical}">\n  ${alternates}\n  <link rel="alternate" hreflang="x-default" href="${manifest.origin}${page.routes.nl}">\n  <meta property="og:locale" content="${langMeta.ogLocale}">\n  <meta property="og:url" content="${canonical}">`;
  html = html.replace(/<\/head>/i, `  ${tags}\n</head>`);
  if (!page.indexable) html = setMeta(html, 'robots', 'noindex,follow');
  return html;
}

for (const [pageKey, page] of Object.entries(manifest.pages)) {
  const source = await readFile(path.join(root, page.source), 'utf8');
  for (const lang of languages) {
    const map = mapsFor(lang, pageKey);
    let html = rewriteTextNodes(source, map);
    html = rewriteAttributes(html, map);
    html = localizeLinks(html, lang);
    html = seoHead(html, pageKey, lang, page, map);
    html = html.replace(/<select\b[^>]*\bid="language"[^>]*>[\s\S]*?<\/select>/i, '');
    html = html.replace(/<div\b[^>]*class="langs"[^>]*>[\s\S]*?<\/div>/i, '');
    html = html.replace(/<\/head>/i, `${switchStyle}\n</head>`);
    if (!/<link[^>]+rel="icon"/i.test(html)) html = html.replace(/<\/head>/i, '<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">\n</head>');
    html = insertSwitcher(html, switcherHtml(page.routes, lang));
    html = html.replace(/<\/body>/i, '<script src="/assets/locale-runtime.js" defer></script>\n</body>');
    const output = path.join(root, 'public', page.routes[lang].replace(/^\//, ''), 'index.html');
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, html);
  }
}

await mkdir(path.join(root, 'public/assets'), { recursive: true });
await writeFile(path.join(root, 'public/assets/locale-routes.json'), JSON.stringify(manifest));
await rm(path.join(root, 'public/assets/locale-dictionaries.json'), { force: true });
await mkdir(path.join(root, 'public/assets/i18n'), { recursive: true });
const groups = [...new Set(Object.values(groupForPage)), 'common'];
for (const group of groups) {
  const perGroup = Object.fromEntries(languages.map(lang => [lang, dictionaries[lang][group] || {}]));
  await writeFile(path.join(root, `public/assets/i18n/${group}.json`), JSON.stringify(perGroup));
}
// Snelle Prijs runs synchronously before the runtime; give it its own script with the same source of truth.
const sp = Object.fromEntries(languages.map(lang => {
  const g = dictionaries[lang].snelleprijs || {};
  const pickPrefix = prefix => Object.fromEntries(Object.entries(g).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));
  const text = Object.fromEntries(Object.entries(g).filter(([k]) => !/^(dyn|product)\./.test(k)));
  return [lang, { dyn: pickPrefix('dyn.'), product: pickPrefix('product.'), text }];
}));
await writeFile(path.join(root, 'public/assets/i18n/snelleprijs.js'), `window.RS_SP_I18N=${JSON.stringify(sp)};\n`);

// 404 pages (Cloudflare Pages serves the nearest 404.html with status 404).
const notFound = lang => {
  const t = key => dictionaries[lang].common?.[key] || key;
  const home = manifest.pages.home.routes[lang];
  const homes = Object.fromEntries(languages.map(code => [code, manifest.pages.home.routes[code]]));
  return `<!DOCTYPE html>
<html lang="${manifest.languages[lang].htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(t('Pagina niet gevonden'))} — RamenSpecialist.com</title>
<link rel="icon" href="/assets/favicon.svg">
${switchStyle}
<style>body{margin:0;font:17px/1.55 system-ui,sans-serif;color:#1d2b24;background:#f6f4ef}main{max-width:640px;margin:0 auto;padding:48px 20px}h1{font-size:2rem;line-height:1.15;margin:18px 0 10px}ul{padding:0;list-style:none}li{margin:10px 0}main>ul a{display:inline-block;min-height:44px;line-height:44px;color:#234838;font-weight:700}</style>
</head>
<body>
<main>
${switcherHtml(homes, lang).replace('data-rs-language', 'data-rs-static')}
<h1>${escapeHtml(t('Pagina niet gevonden'))}</h1>
<p>${escapeHtml(t('Deze pagina bestaat niet (meer). Kies hieronder waar u verder wilt.'))}</p>
<ul>
<li><a href="${home}">${escapeHtml(t('Naar de startpagina'))}</a></li>
<li><a href="${manifest.pages.quickPrice.routes[lang]}">${escapeHtml(t('Bereken een richtprijs met Snelle Prijs'))}</a></li>
<li><a href="${manifest.pages.quoteCheck.routes[lang]}">${escapeHtml(t('Laat uw offertes nakijken met OfferteCheck'))}</a></li>
</ul>
</main>
</body>
</html>
`;
};
await writeFile(path.join(root, 'public/404.html'), notFound(manifest.defaultLanguage));
for (const lang of languages) await writeFile(path.join(root, `public/${lang}/404.html`), notFound(lang));

// robots.txt + sitemap.xml (only indexable pages, with alternates).
await writeFile(path.join(root, 'public/robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${manifest.origin}/sitemap.xml\n`);
const urls = [];
for (const page of Object.values(manifest.pages)) {
  if (!page.indexable) continue;
  const alternates = languages.map(code => `    <xhtml:link rel="alternate" hreflang="${manifest.languages[code].hreflang}" href="${manifest.origin}${page.routes[code]}"/>`)
    .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${manifest.origin}${page.routes[manifest.defaultLanguage]}"/>`).join('\n');
  for (const lang of languages) urls.push(`  <url>\n    <loc>${manifest.origin}${page.routes[lang]}</loc>\n${alternates}\n  </url>`);
}
await writeFile(path.join(root, 'public/sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);
console.log(`Generated ${Object.keys(manifest.pages).length * languages.length} localized static pages.`);
