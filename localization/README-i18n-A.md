# Блок A — локалізація NL/FR/EN (джерело: staging 28e0cde, лише читання)

## Файли
- `nl.json`, `fr.json`, `en.json`: однакова структура `{сторінка: {ключ: текст}}`. Сторінки: `index`, `snelleprijs`, `offertecheck`, `configurator`, `legal` (privacy, cookies, algemene-voorwaarden).
- Ключ — точний NL-рядок зі staging. Виняток — динамічні рядки Snelle Prijs: їхні ключі `dyn.<код>` і `product.<код>` відповідають об'єктам `dynamic{}` і `products{}` у `snellerprijs-i18n.js`.
- Плейсхолдери `{name}`, `{n}`, `{postcode}`, `{type}`, `{drive}`, `{v}` однакові в усіх мовах.
- `review.json` — 53 позначки, що в NL треба підтвердити (гарантії, ПДВ, 24 год, кількість оферт, внутрішні тексти, граматика NL), плюс нотатки по сторінках.
- Редакційні рішення: «Snelle Prijs» і «OfferteCheck» — назви продуктів; FR — «châssis», «devis», «mesurage», «prix indicatif», «PEB»; EN — «windows», «quote», «measurement», «indicative price» (британський правопис).
- Ціни, формули, суми й технічні значення не змінювались. Числа в демо-даних форматувати за локаллю: FR «0,6», EN «0.6».

## Перевірка
1. Автоматичне покриття: кожен рядок, витягнутий з HTML/JS staging, має переклад. Не перекладено лише технічні токени: CSS-селектори, `Escape`, `AbortError`.
2. Лінт: однакові плейсхолдери; однакові стрілки й кінцева пунктуація; FR — пробіл перед `? : ;`, без «fenêtre» (крім «porte-fenêtre»), без «estimation» і «offre»; EN — без «estimate» і американського правопису.
3. Узгодженість: однаковий NL-рядок має однаковий переклад на всіх сторінках. Виняток: «Aantal» → «Nombre» (Snelle Prijs) і «Quantité» (configurator), бо контекст різний.

## Архітектура URL (переглянуто)
- Окремі статичні URL для кожної мови лишаються основою SEO: `/nl/…`, `/fr/…`, `/en/…`. Кожна сторінка — повністю відрендерений HTML потрібною мовою: `<html lang>`, title, description, self-canonical, повні взаємні hreflang (`nl-BE`, `fr-BE`, `en`, `x-default` → `/nl/`).
- **Звичайні сторінки** (головна, юридичні): перемикач — це звичайне посилання `<a href>` на сторінку-відповідник.
- **Інструменти** (Snelle Prijs, OfferteCheck, пізніше квіз і конфігуратор): перемикач теж `<a href>` на відповідник, щоб без JS усе працювало. JS перехоплює клік і робить таке:
  1. змінює тексти на місці з уже завантажених словників трьох мов цієї сторінки;
  2. оновлює `<html lang>`, `document.title` і `meta description`;
  3. робить `history.replaceState` на URL відповідника, зберігаючи `?query` і `#hash`. Саме replaceState, а не pushState — щоб «Назад» не перемикав мову.
  Перезавантаження немає, тому стан форми, `state.files` (File-об'єкти OfferteCheck), розрахунок і фокус лишаються. Google бачить статичний HTML кожного URL, тож це не «JS-переклад поверх однієї canonical».
- Дані форми зберігаються як коди (`tilt_turn`, `cheap`), а не як тексти. Після зміни мови все перемальовується з тих самих кодів.

## Аудит рекомендації: ризики
**sessionStorage**
- Діє в межах origin і вкладки. Переживає перехід `/nl/` → `/fr/` у тій самій вкладці, але **не** нову вкладку чи вікно (це аргумент проти відкриття інструментів у новому вікні) і не закриття вкладки.
- `www` і apex — різні origin. Якщо є редірект між ними, стан губиться. Спершу треба зафіксувати один canonical-хост: зараз canonical на `www`, а live відкривається без www.
- Може кинути помилку (Safari private, переповнена квота), тому обгорнути в try/catch. Додати версію схеми й перевіряти збережене при відновленні: якщо правила чи опції змінились, старий стан не застосовувати мовчки.
- Не зберігати там персональні дані довше, ніж потрібно.

**Файли (File) в OfferteCheck**
- File не серіалізується в sessionStorage. Він губиться при будь-якій навігації чи reload — звідси перемикання на місці.
- `input[type=file].files` не можна відновити програмно, хіба що через DataTransfer. Тримати джерело правди в `state.files`, а не в input, і не перерендерювати input при зміні мови.
- Зберігати файли в IndexedDB «про запас» не раджу: це оферти з персональними даними, які лишаться в браузері.
- Якщо користувач усе-таки перезавантажить сторінку, показати чесне повідомлення «Kies uw bestanden opnieuw».

**canonical і hreflang**
- Кожна мова має self-canonical. Ніколи не ставити canonical з FR на NL, інакше FR випаде з індексу.
- hreflang: абсолютні URL, однаковий формат слеша, з посиланням на саму себе; набір має збігатися на всіх трьох сторінках і в sitemap.
- noindex-сторінки (юридичні, поки вони чернетки; конфігуратор «в розробці») не включати в sitemap. Їхні hreflang ні на що не впливають.
- Параметри (`?demo`, resume-токен Snelle Prijs) не входять у canonical. Посилання повернення з email мають вести на мовний URL.

**Старі адреси (legacy redirects)**
- Cloudflare Pages сам перенаправляє `/x.html` → `/x` (308). Без явних правил вийде ланцюжок `/snelleprijs.html` → `/snelleprijs` → `/nl/snelleprijs/`. У `_redirects` прописати обидві форми одним 301-кроком. Старі файли з кореня прибрати, щоб правило спрацьовувало.
- Обрати одну форму зі слешем у кінці (`/nl/snelleprijs/`), бо Pages перенаправляє `…/snelleprijs` → `…/snelleprijs/`.
- Query-рядок при редіректі має зберігатись (resume-токени в уже надісланих листах). Поведінку Pages `_redirects` щодо query **перевірити на staging**. `#hash` браузер переносить сам.
- `/` → `/nl/` (301) без автоматичного вибору мови за браузером. За бажанням — банер «Cette page existe en français».
- Оновити кінцеві URL в оголошеннях і в посиланнях n8n-листів, щоб не ходили через редірект.
- На live є `robots.txt` і `sitemap.xml`, але в репо staging їх немає. Треба з'ясувати, звідки вони беруться (Cloudflare rules чи інший деплой), інакше нова sitemap не потрапить у прод.

## Що в NL треба підтвердити (коротко; повний список — у review.json)
- «10 jaar garantie / 5 jaar op glas…», «Antwoord binnen 24 uur», «binnen 24u contact» (configurator).
- «6% btw bij renovatie» і формулювання умов — тільки нейтрально й «te controleren».
- Головна каже «1–3 offertes», OfferteCheck приймає 5. «Bedrijfsnamen worden niet getoond» не відповідає OfferteCheck: там показується назва файлу.
- OfferteCheck: «automatisch analyseren … per e-mail» суперечить ручній перевірці; клієнтський текст згадує `?demo=1`.
- Snelle Prijs: клієнтські тексти згадують «n8n» і «CRM»; «Meer warmte- en geluidscomfort» при потрійному склі; рекламна згода (за домовленістю її прибираємо).
- Privacy: немає адреси контролера, правової підстави, переліку обробників і передачі за межі ЄС, OfferteCheck/AI, права на скаргу до GBA. Пункт про рекламні аудиторії суперечить рішенню від 07.12. Термін «cookie-instellingen» є, а самих налаштувань на сайті немає.
- Cookies: `rs-language` (localStorage) і sessionStorage уже використовуються — їх треба перелічити.
- Граматика й правопис NL: «Ons optimaal voorstel» → «Ons optimale voorstel»; «Anthraciet» → «Antraciet»; «stulp/stulpen» у конфігураторі → «vleugel(s)».
- Внутрішні тексти, видимі клієнту: «Voor lancering juridisch laten controleren», «Google reviews worden gekoppeld…», «Raam Configurator v2».

## Оновлення (claude/site-i18n-a-fixes)
- Вихідні сторінки перенесено з `public/` у `localization/src/`. У `public/` лишаються лише згенеровані сторінки, тож Cloudflare Pages більше не підставляє стару NL-головну замість відсутніх адрес.
- Генератор (`node scripts/generate-locales.mjs`) тепер створює:
  - `public/404.html` і `public/{nl,fr,en}/404.html`;
  - `public/robots.txt`;
  - `public/sitemap.xml` (лише сторінки, відкриті для індексації, з alternates);
  - словники `public/assets/i18n/<група>.json`;
  - `public/assets/i18n/snelleprijs.js` (тексти Snelle Prijs з тих самих `localization/*.json`).
- Перемикач мов є в статичному HTML (працює без JS). Runtime тільки переносить його в шапку й перехоплює клік.
- `og:title`, `og:description` і `twitter:*` локалізовано. На сторінках без іконки додано `favicon.svg`.
- Snelle Prijs: старі словники прибрано, тексти беруться через `rsT` / `rsText` / `rsProductName`, ціни форматуються через `Intl.NumberFormat` (EUR, за мовою).
- Домен у `routes.json` → `origin` (зараз `https://www.ramenspecialist.com`). Після рішення www/apex — змінити цей один рядок і перегенерувати.

## Інтеграція v4 (claude/site-v4-preview)
- Додано з ZIP `codex-site-quiz-i18n-56ce2e6-fixed-v4`: квіз Raamadvies (`/nl/raamadvies/`, `/fr/conseil-fenetres/`, `/en/window-advice/`) і гаражні ворота (`/nl/garagepoorten/`, `/fr/portes-de-garage/`, `/en/garage-doors/`). Їхні вихідні сторінки лежать у `localization/src/`.
- Взято з v4: генератор (нижній перемикач, WhatsApp, `og:*`, тема `mailto`), runtime, словники, `_redirects`, `functions/_middleware.js`.
- Лишилося з цієї гілки: 404 для кожної мови (група `common`), `_headers` з noindex і fallback для favicon.
- Snelle Prijs тепер бере тексти з `assets/i18n/snelleprijs-dyn.js` (`RS_SP_DYN`). Старий `assets/i18n/snelleprijs.js` ніде не підключався, тому його видалено.
- Квіз: усі динамічні підписи полів, підказки, повідомлення про помилки та aria-мітки (прогрес, підсумок, «Wijzig: …») тепер проходять через `tr()`; бракуючі ключі додано у `raamadvies` для NL/FR/EN.
