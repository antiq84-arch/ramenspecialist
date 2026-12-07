(() => {
  // Single source of truth: localization/{nl,fr,en}.json → generated assets/i18n/snelleprijs.js (window.RS_SP_I18N).
  const data = window.RS_SP_I18N || { nl: { dyn: {}, product: {}, text: {} } };
  const languages = ['nl', 'fr', 'en'];
  const routeLanguage = location.pathname.split('/').filter(Boolean)[0];
  let language = languages.includes(routeLanguage) ? routeLanguage : 'nl';
  const pick = (section, key) => data[language]?.[section]?.[key] ?? data.nl?.[section]?.[key];
  window.rsT = (key, fallback = '') => pick('dyn', key) ?? fallback;
  window.rsProductName = id => pick('product', id) ?? id;
  window.rsText = source => data[language]?.text?.[source] ?? source;
  window.rsLanguage = () => language;
  window.rsSetLanguage = lang => {
    // locale-runtime.js dispatches rs:languagechange right after this call.
    language = languages.includes(lang) ? lang : 'nl';
  };
})();
