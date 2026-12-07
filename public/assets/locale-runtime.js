(() => {
  const languageCodes = ['nl', 'fr', 'en'];
  const textSource = new WeakMap();
  const attributeSources = new WeakMap();
  let routes;
  let dictionaries;
  let currentGroup;

  const languageFromPath = (pathname = location.pathname) => {
    const first = pathname.split('/').filter(Boolean)[0];
    return languageCodes.includes(first) ? first : 'nl';
  };

  const pageForPath = (pathname = location.pathname) => {
    for (const [key, page] of Object.entries(routes.pages)) {
      for (const lang of languageCodes) {
        const route = page.routes[lang];
        if (pathname === route || pathname === `${route}index.html` || pathname === route.slice(0, -1)) return key;
      }
    }
    return 'home';
  };

  const groupForPage = page => ({
    home: 'index', quickPrice: 'snelleprijs', quoteCheck: 'offertecheck',
    configurator: 'configurator', privacy: 'legal', cookies: 'legal', terms: 'legal'
  })[page] || 'index';

  const mapFor = (lang, group = currentGroup) => dictionaries?.[lang]?.[group] || {};
  const reverseMap = lang => Object.fromEntries(Object.entries(mapFor(lang)).map(([source, translated]) => [translated, source]));

  function sourceText(value, lang) {
    return reverseMap(lang)[value] || value;
  }

  function matchTemplate(value, template) {
    const names = [];
    const pattern = template.split(/(\{[a-zA-Z0-9_]+\})/g).map(part => {
      const token = part.match(/^\{([a-zA-Z0-9_]+)\}$/);
      if (token) {
        names.push(token[1]);
        return '(.+?)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    const match = value.match(new RegExp(`^${pattern}$`, 'u'));
    return match ? Object.fromEntries(names.map((name, index) => [name, match[index + 1]])) : null;
  }

  function sourceForValue(value, lang) {
    const sourceMap = mapFor('nl');
    if (Object.prototype.hasOwnProperty.call(sourceMap, value)) return { key: value, params: {} };
    const exact = reverseMap(lang)[value];
    if (exact) return { key: exact, params: {} };
    for (const [source, target] of Object.entries(sourceMap)) {
      const localized = mapFor(lang)[source] || source;
      const params = matchTemplate(value, source) || matchTemplate(value, localized);
      if (params) return { key: source, params };
      if (localized === value) return { key: source, params: {} };
      if (target === value) return { key: source, params: {} };
    }
    return { key: value, params: {} };
  }

  function translateValue(source, params, language) {
    const translated = mapFor(language)[source] || source;
    return translated.replace(/\{([a-zA-Z0-9_]+)\}/g, (token, name) => params[name] ?? token);
  }

  function decodeKey(encoded) {
    const base64 = encoded.replaceAll('-', '+').replaceAll('_', '/');
    const binary = atob(base64 + '='.repeat((4 - base64.length % 4) % 4));
    return new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
  }

  function sourceForNode(node, lang) {
    let marker = node.previousSibling;
    while (marker?.nodeType === Node.TEXT_NODE && !marker.nodeValue.trim()) marker = marker.previousSibling;
    if (marker?.nodeType === Node.COMMENT_NODE && marker.data.startsWith('rs-i18n:')) {
      try { return { key: decodeKey(marker.data.slice(8)), params: {} }; }
      catch { /* Fall back to the locale dictionary for old generated pages. */ }
    }
    return sourceForValue(node.nodeValue.trim(), lang);
  }

  function translateTextNode(node, from, to) {
    if (!node.nodeValue.trim()) return;
    let source = textSource.get(node);
    if (!source || node.nodeValue !== source.rendered) {
      const value = sourceForNode(node, from);
      source = { ...value, rendered: node.nodeValue };
      textSource.set(node, source);
    }
    const left = node.nodeValue.match(/^\s*/)?.[0] || '';
    const right = node.nodeValue.match(/\s*$/)?.[0] || '';
    const translation = translateValue(source.key, source.params, to);
    node.nodeValue = `${left}${translation}${right}`;
    source.rendered = node.nodeValue;
  }

  function translateAttributes(element, from, to) {
    if (element.closest('[data-no-translate]')) return;
    const attrs = ['aria-label', 'alt', 'placeholder', 'title'];
    let sources = attributeSources.get(element);
    if (!sources) {
      sources = {};
      attrs.forEach(name => {
        const value = element.getAttribute(name);
        if (value !== null) {
          const stableKey = element.getAttribute(`data-rs-source-${name}`);
          sources[name] = stableKey ? { key: decodeKey(stableKey), params: {} } : sourceForValue(value, from);
        }
      });
      attributeSources.set(element, sources);
    }
    attrs.forEach(name => {
      if (!(name in sources)) return;
      element.setAttribute(name, translateValue(sources[name].key, sources[name].params, to));
    });
  }

  function updateMetadata(from, to, pageKey) {
    const page = routes.pages[pageKey];
    const oldTitle = document.title;
    const titleSource = sourceText(oldTitle, from);
    document.title = mapFor(to)[titleSource] || titleSource;
    const description = document.querySelector('meta[name="description"]');
    if (description) {
      const source = sourceText(description.content, from);
      description.content = mapFor(to)[source] || source;
    }
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = `${routes.origin}${page.routes[to]}`;
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(link => {
      const alt = languageCodes.find(code => routes.languages[code].hreflang === link.hreflang);
      if (alt) link.href = `${routes.origin}${page.routes[alt]}`;
    });
    const defaultLink = document.querySelector('link[rel="alternate"][hreflang="x-default"]');
    if (defaultLink) defaultLink.href = `${routes.origin}${page.routes.nl}`;
    const locale = document.querySelector('meta[property="og:locale"]');
    if (locale) locale.content = routes.languages[to].ogLocale;
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.content = `${routes.origin}${page.routes[to]}`;
  }

  function addSwitcher() {
    const host = document.querySelector('#nav, header .nav, header .wrap, header .topbar, header .hdr-right, .page') || document.body;
    const existing = document.querySelector('.rs-language-switch');
    if (existing) {
      // Generated statically (works without JS); move it into the preferred header slot if there is one.
      if (host && !host.matches('.page') && host !== document.body && existing.parentElement !== host) host.append(existing);
      updateSwitcher(languageFromPath());
      return;
    }
    if (!host) return;
    const nav = document.createElement('nav');
    nav.className = 'rs-language-switch';
    nav.setAttribute('aria-label', 'Language');
    const accessibleNames = { nl: 'Nederlands', fr: 'Français', en: 'English' };
    nav.innerHTML = languageCodes.map(code => `<a href="${routes.pages[pageForPath()].routes[code]}" hreflang="${routes.languages[code].hreflang}" lang="${routes.languages[code].htmlLang}" aria-label="${accessibleNames[code]}" data-rs-language="${code}">${code.toUpperCase()}</a>`).join('');
    if (host.matches('.page')) host.prepend(nav);
    else host.append(nav);
    if (document.getElementById('rs-language-switch-style')) { updateSwitcher(languageFromPath()); return; }
    const style = document.createElement('style');
    style.id = 'rs-language-switch-style';
    style.textContent = '.rs-language-switch{display:inline-flex;align-items:center;gap:3px;margin-inline-start:8px;flex:none}.rs-language-switch a{display:inline-flex;align-items:center;justify-content:center;min-width:40px;min-height:42px;padding:0 7px;border-radius:8px;color:inherit;text-decoration:none;font:700 .82rem/1 system-ui,sans-serif}.rs-language-switch a[aria-current=page]{background:#e7efe9;color:#315f4b}.rs-language-switch a:focus-visible{outline:3px solid #234838;outline-offset:2px}@media(max-width:620px){.rs-language-switch{gap:0;margin-inline-start:4px}.rs-language-switch a{min-width:34px;min-height:40px;padding-inline:4px}}';
    document.head.append(style);
    updateSwitcher(languageFromPath());
  }

  function updateSwitcher(language) {
    const labels = { nl: 'Taal', fr: 'Langue', en: 'Language' };
    document.querySelector('.rs-language-switch')?.setAttribute('aria-label', labels[language]);
    document.querySelectorAll('a[data-rs-route]').forEach(link => {
      const page = routes.pages[link.dataset.rsRoute];
      if (page) link.href = `${page.routes[language]}${link.dataset.rsSuffix || ''}`;
    });
    document.querySelectorAll('[data-rs-language]').forEach(link => {
      const code = link.dataset.rsLanguage;
      link.href = routes.pages[pageForPath()].routes[code];
      if (code === language) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function switchLanguage(next) {
    if (!languageCodes.includes(next)) return;
    const from = languageFromPath();
    if (next === from) return;
    const pageKey = pageForPath();
    currentGroup = groupForPage(pageKey);
    const liveRegions = [...document.querySelectorAll('[aria-live]')].map(element => ({ element, value: element.getAttribute('aria-live') }));
    liveRegions.forEach(({ element }) => element.setAttribute('aria-live', 'off'));
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement?.closest('script,style,noscript,textarea,code,pre,[data-no-translate],.rs-language-switch')) continue;
      translateTextNode(node, from, next);
    }
    document.querySelectorAll('[aria-label],[alt],[placeholder],[title]').forEach(element => translateAttributes(element, from, next));
    updateMetadata(from, next, pageKey);
    const page = routes.pages[pageKey];
    const nextUrl = new URL(page.routes[next], location.origin);
    nextUrl.search = location.search;
    nextUrl.hash = location.hash;
    history.replaceState({ ...(history.state || {}), rsLanguage: next }, '', nextUrl.href);
    document.documentElement.lang = routes.languages[next].htmlLang;
    updateSwitcher(next);
    if (typeof window.rsSetLanguage === 'function') window.rsSetLanguage(next);
    document.dispatchEvent(new CustomEvent('rs:languagechange', { detail: { language: next } }));
    liveRegions.forEach(({ element, value }) => {
      if (value === null) element.removeAttribute('aria-live');
      else element.setAttribute('aria-live', value);
    });
  }

  async function start() {
    try {
      routes = await fetch('/assets/locale-routes.json').then(response => { if (!response.ok) throw new Error('Route list unavailable'); return response.json(); });
      const pageKey = pageForPath();
      currentGroup = groupForPage(pageKey);
      // One small dictionary per page group instead of every page in every language.
      const groupDictionary = await fetch(`/assets/i18n/${currentGroup}.json`).then(response => { if (!response.ok) throw new Error('Translations unavailable'); return response.json(); });
      dictionaries = Object.fromEntries(languageCodes.map(code => [code, { [currentGroup]: groupDictionary[code] || {} }]));
      addSwitcher();
      const currentLanguage = languageFromPath();
      window.rsTranslate = (source, params = {}) => translateValue(source, params, languageFromPath());
      document.addEventListener('click', event => {
        const link = event.target.closest('[data-rs-language]');
        if (!link) return;
        event.preventDefault();
        switchLanguage(link.dataset.rsLanguage);
      });
      if (typeof window.rsSetLanguage === 'function') window.rsSetLanguage(currentLanguage);
      document.documentElement.lang = routes.languages[currentLanguage].htmlLang;
      const initialWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let initialNode;
      while ((initialNode = initialWalker.nextNode())) {
        if (!initialNode.parentElement?.closest('script,style,noscript,textarea,code,pre,[data-no-translate],.rs-language-switch')) {
          translateTextNode(initialNode, currentLanguage, currentLanguage);
        }
      }
      document.querySelectorAll('[aria-label],[alt],[placeholder],[title]').forEach(element => translateAttributes(element, currentLanguage, currentLanguage));
      const observer = new MutationObserver(records => records.forEach(record => {
        record.addedNodes.forEach(added => {
          const language = languageFromPath();
          if (added.nodeType === Node.TEXT_NODE) {
            if (!added.parentElement?.closest('script,style,noscript,textarea,code,pre,[data-no-translate],.rs-language-switch')) translateTextNode(added, language, language);
          }
          else if (added.nodeType === Node.ELEMENT_NODE) {
            const walker = document.createTreeWalker(added, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
              if (!node.parentElement?.closest('script,style,noscript,textarea,code,pre,[data-no-translate],.rs-language-switch')) translateTextNode(node, language, language);
            }
            if (added.matches?.('[aria-label],[alt],[placeholder],[title]')) translateAttributes(added, language, language);
            added.querySelectorAll?.('[aria-label],[alt],[placeholder],[title]').forEach(element => translateAttributes(element, language, language));
          }
        });
      }));
      observer.observe(document.body, { childList: true, subtree: true });
    } catch (error) {
      console.error('[RamenSpecialist locale]', error);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
