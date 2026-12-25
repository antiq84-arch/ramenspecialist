/* Local catalogue filters: no data collection, no forms or network. */
(() => {
  const buttons = [...document.querySelectorAll('[data-door-filter]')];
  const cards = [...document.querySelectorAll('[data-door-style]')];
  if (!buttons.length || !cards.length) return;
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const current = button.dataset.doorFilter;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      for (const card of cards) card.hidden = current !== 'all' && !card.dataset.doorStyle.split(' ').includes(current);
    });
  }
})();
