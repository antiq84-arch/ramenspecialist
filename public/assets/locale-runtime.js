(() => {
  const languageCodes = ['nl', 'fr', 'en'];
  const textSource = new WeakMap();
  const attributeSources = new WeakMap();
  let routes;
  let dictionaries;
  let currentGroup;
  const normalise = value => String(value).replace(/\s+/g, ' ').trim();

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
    home: 'index', quiz: 'raamadvies', garage: 'garagepoorten', garageQuote: 'garagepoorten', quickPrice: 'snelleprijs', quoteCheck: 'offertecheck',
    configurator: 'configurator', privacy: 'legal', cookies: 'legal', terms: 'legal'
  })[page] || 'index';

  const mapFor = (lang, group = currentGroup) => dictionaries?.[lang]?.[group] || {};
  const reverseMap = lang => Object.fromEntries(Object.entries(mapFor(lang)).map(([source, translated]) => [normalise(translated), source]));

  function sourceText(value, lang) {
    return reverseMap(lang)[normalise(value)] || value;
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
    const normalized = normalise(value);
    const sourceKey = Object.keys(sourceMap).find(key => normalise(key) === normalized);
    if (sourceKey) return { key: sourceKey, params: {} };
    const exact = reverseMap(lang)[normalized];
    if (exact) return { key: exact, params: {} };
    for (const [source, target] of Object.entries(sourceMap)) {
      const localized = mapFor(lang)[source] || source;
      const params = matchTemplate(normalized, normalise(source)) || matchTemplate(normalized, normalise(localized));
      if (params) return { key: source, params };
      if (localized === value) return { key: source, params: {} };
      if (target === value) return { key: source, params: {} };
    }
    return { key: value, params: {} };
  }

  function translateValue(source, params, language) {
    const map = mapFor(language);
    const key = map[source] ? source : Object.keys(map).find(item => normalise(item) === normalise(source));
    const translated = map[key] || source;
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

  function translateMailSubjects(to) {
    document.querySelectorAll('a[data-rs-source-subject][href^="mailto:"]').forEach(link => {
      const source = decodeKey(link.getAttribute('data-rs-source-subject'));
      const address = link.getAttribute('href').replace(/^mailto:/i, '').split('?')[0];
      link.setAttribute('href', `mailto:${address}?subject=${encodeURIComponent(translateValue(source, {}, to))}`);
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
    for (const selector of ['meta[property="og:title"]', 'meta[property="og:description"]', 'meta[name="twitter:title"]', 'meta[name="twitter:description"]']) {
      const meta = document.querySelector(selector);
      if (!meta) continue;
      const source = sourceText(meta.content, from);
      meta.content = mapFor(to)[source] || source;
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

  function localizeRouteLinks(root, language) {
    const links = root.matches?.('a[data-rs-route]') ? [root] : [];
    root.querySelectorAll?.('a[data-rs-route]').forEach(link => links.push(link));
    links.forEach(link => {
      const page = routes.pages[link.dataset.rsRoute];
      if (page) link.href = `${page.routes[language]}${link.dataset.rsSuffix || ''}`;
    });
  }

  function updateSwitcher(language) {
    const labels = {
      top: { nl: 'Taalkeuze', fr: 'Choix de la langue', en: 'Choose language' },
      bottom: { nl: 'Taalkeuze onderaan de pagina', fr: 'Choix de la langue en bas de page', en: 'Choose language (bottom of page)' }
    };
    document.querySelectorAll('.rs-language-switch').forEach(nav => nav.setAttribute('aria-label', (labels[nav.dataset.rsPosition] || labels.top)[language]));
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
    translateMailSubjects(next);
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
      dictionaries = await fetch(`/assets/i18n/${currentGroup}.json`).then(response => { if (!response.ok) throw new Error('Translations unavailable'); return response.json(); });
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
            // Links rendered later by a tool (e.g. quiz result CTAs) must point to the current language.
            localizeRouteLinks(added, language);
            added.querySelectorAll?.('[aria-label],[alt],[placeholder],[title]').forEach(element => translateAttributes(element, language, language));
          }
        });
      }));
      observer.observe(document.body, { childList: true, subtree: true });
      document.dispatchEvent(new CustomEvent('rs:languagechange', { detail: { language: currentLanguage } }));
    } catch (error) {
      console.error('[RamenSpecialist locale]', error);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
