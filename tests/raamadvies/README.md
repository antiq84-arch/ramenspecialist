# Raamadvies regression checks

Run from this directory:

```sh
npm ci
npx playwright install chromium --only-shell
npm test
```

Requires Node.js 18+ and Chromium system dependencies. Optionally set `CHROMIUM_PATH` to an installed compatible Chromium binary. The suite starts its own loopback-only static server and closes it afterwards. It does not publish, call lead APIs, or submit forms.

11 recommendation scenarios at 390 and 1440 px. Actual controls are clicked/filled; recommendation state is not injected. Checks expected and forbidden copy, stable option focus, progress consistency, no horizontal overflow, axe-core WCAG A/AA (2.0 and 2.1) and best practices, keyboard Tab/Space, branch cleanup, conditional skips, direct answer editing, numeric validation, CTA dialog and routes. Additional regional/VAT/ventilation/use branches are checked.

Outputs (ignored by Git): `results.json`, `result-390.png`, `result-1440.png`. The checked-in report is in `../../docs/raamadvies/AUDIT-FIXES.md`. Automated axe checks do not replace manual screen-reader testing or a professional assessment.
