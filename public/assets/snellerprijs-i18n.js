(() => {
  // Source of truth: localization/{nl,fr,en}.json (group "snelleprijs").
  // scripts/generate-locales.mjs writes assets/i18n/snelleprijs-dyn.js (window.RS_SP_DYN),
  // so dynamic strings are correct on first render, before locale-runtime.js has loaded.
  const activeLanguage = () => document.documentElement.lang.startsWith('fr') ? 'fr' : document.documentElement.lang.startsWith('en') ? 'en' : 'nl';
  const local = (source, lang = activeLanguage()) => window.RS_SP_DYN?.[lang]?.[source] ?? window.RS_SP_DYN?.nl?.[source];
  const lookup = source => {
    const value = window.rsTranslate?.(source);
    return value && value !== source ? value : local(source);
  };
  window.rsT = (key, fallback = '') => lookup(`@dyn.${key}`) || fallback || key;
  window.rsProductName = id => lookup(`@product.${id}`) || id;
  window.rsText = source => lookup(source) || source;
  window.rsLanguage = activeLanguage;
})();
