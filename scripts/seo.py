#!/usr/bin/env python3
"""Build/check SEO metadata and legacy routing for the RS v7 Pages release.

Usage: python release-tools/seo.py PATH_TO_FINAL_PUBLIC
       python release-tools/seo.py PATH_TO_FINAL_PUBLIC --check
No network or deploy. Do not run against the private preview source.
The NL homepage is canonical at / (the original indexed address).
The release must integrate real forms and accurate terms before this is run.
"""
from __future__ import annotations

import argparse
import html
import json
import re
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

ORIGIN = "https://ramenspecialist.com"
LANGS = {"nl": ("nl-BE", "nl_BE"), "fr": ("fr-BE", "fr_BE"), "en": ("en", "en_BE")}
INDEXABLE = {
    "", "advies", "aluminium", "contact", "deuren", "faq", "garage",
    "hout", "inspiratie", "over-ons", "premies", "prijs", "pvc", "ramen",
    "schuiframen", "schuiframen/aluminium", "schuiframen/pvc", "werkwijze",
}
PRIVATE = {"check", "configurator", "privacy", "cookies", "voorwaarden"}
KNOWN = INDEXABLE | PRIVATE
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
XHTML = "http://www.w3.org/1999/xhtml"
ROBOTS_OFF = "noindex,nofollow,noarchive"
OG_IMAGE = "/brand/open-corners-04-og.jpg"
FAVICON = "/brand/social-avatar.svg"

# Only improve snippets for pages with missing, very short or stale demo metadata.
# Strings deliberately do not invent brand availability, delivery deadlines or guarantees.
SNIPPETS = {
    "advies": (
        "Beantwoord enkele vragen over uw woning en ontdek welke raamprofielen, beglazing en opties bij uw project passen.",
        "Répondez à quelques questions sur votre habitation pour choisir les profilés, vitrages et options adaptés à votre projet.",
        "Answer a few questions about your home to find window profiles, glazing and options that suit your project.",
    ),
    "werkwijze": (
        "Hoe verloopt uw raamproject? Ontdek de opmeting, de offerte, de bestelling, de plaatsing en de controle van ramen en deuren.",
        "Découvrez les étapes de votre projet de châssis et portes : prise de mesures, devis, commande, pose et contrôle.",
        "See the stages of your window and door project, from measuring and quoting to ordering, fitting and checking.",
    ),
    "faq": (
        "Antwoorden op vragen over de opmeting, plaatsing, dubbel of driedubbel glas, en het vergelijken van offertes voor ramen en deuren.",
        "Réponses aux questions sur les mesures, la pose, le double ou triple vitrage et la comparaison de devis de châssis.",
        "Answers to questions about measuring, fitting, double or triple glazing and comparing quotes for windows and doors.",
    ),
    "contact": (
        "Bespreek uw project voor nieuwe ramen en deuren met RamenSpecialist in Antwerpen en het Waasland. Neem contact op.",
        "Parlez de votre projet de châssis et portes avec RamenSpecialist à Anvers et dans le Pays de Waes. Contactez-nous.",
        "Discuss your window and door project with RamenSpecialist in Antwerp and the Waasland region. Get in touch.",
    ),
    "premies": (
        "Bekijk waar u de Vlaamse voorwaarden voor renovatiepremies kunt controleren en welke documenten u voor uw raamproject bijhoudt.",
        "Découvrez où vérifier les conditions des primes flamandes à la rénovation et quels documents conserver pour votre projet.",
        "Find where to check Flemish renovation grant conditions and which documents to keep for your window project.",
    ),
    "over-ons": (
        "Maak kennis met RamenSpecialist: ramen en deuren, van opmeting tot plaatsing en controle in Antwerpen en het Waasland.",
        "Découvrez RamenSpecialist : des châssis et portes, de la prise de mesures à la pose et au contrôle à Anvers et dans le Pays de Waes.",
        "Meet RamenSpecialist: windows and doors, from measuring to fitting and checking in Antwerp and the Waasland region.",
    ),
    "inspiratie": (
        "Ontdek afwerkingsmogelijkheden voor uw ramen: dagkanten, vensterbanken en vliegenramen. Bekijk de productvoorbeelden.",
        "Découvrez les possibilités de finition des fenêtres : embrasures, tablettes et moustiquaires. Consultez les exemples de produits.",
        "Explore window finishing options, including reveals, sills and insect screens. See product examples.",
    ),
    "prijs": (
        "Kies uw ramen, deuren en opties. Bekijk de richtprijs inclusief plaatsing en btw, zonder vooraf contactgegevens in te vullen.",
        "Choisissez vos fenêtres, portes et options. Consultez un prix indicatif avec pose et TVA, sans fournir vos coordonnées au préalable.",
        "Choose windows, doors and options. View an indicative price including fitting and VAT without entering contact details first.",
    ),
    "check": (
        "Hebt u al offertes voor nieuwe ramen en deuren? Bespreek de technische keuzes, uitvoering en uw wensen voor een voorstel van RamenSpecialist.",
        "Vous avez déjà des devis de châssis et portes ? Discutez des choix techniques, de la pose et de vos souhaits avec RamenSpecialist.",
        "Already have window and door quotes? Discuss technical choices, fitting and your requirements for a RamenSpecialist proposal.",
    ),
    "configurator": (
        "We werken aan een gedetailleerde configurator waarmee u later ramen per ruimte kunt samenstellen. Voorlopig helpen we u verder met raamadvies of een richtprijs.",
        "Nous préparons un configurateur détaillé pour composer vos châssis pièce par pièce. En attendant, utilisez le conseil ou demandez une estimation.",
        "We are developing a detailed planner for configuring windows room by room. In the meantime, get window advice or an indicative price.",
    ),
    "privacy": (
        "Privacy-informatie van RamenSpecialist.",
        "Informations de confidentialité de RamenSpecialist.",
        "RamenSpecialist privacy information.",
    ),
    "cookies": (
        "Informatie over cookies en lokale opslag op de website van RamenSpecialist.",
        "Informations sur les cookies et le stockage local du site RamenSpecialist.",
        "Information about cookies and local storage on the RamenSpecialist website.",
    ),
    "voorwaarden": (
        "Voorwaarden van RamenSpecialist voor ramen en deuren.",
        "Conditions de RamenSpecialist pour les châssis et portes.",
        "RamenSpecialist terms for windows and doors.",
    ),
}
TITLES = {
    "prijs": (
        "Snelle Prijs voor ramen en deuren | RamenSpecialist",
        "Prix indicatif pour vos châssis et portes | RamenSpecialist",
        "Window and door price estimate | RamenSpecialist",
    ),
    "configurator": (
        "Raamconfigurator in ontwikkeling | RamenSpecialist",
        "Configurateur en développement | RamenSpecialist",
        "Window planner in development | RamenSpecialist",
    ),
}
# Include current production URLs and routes from previously developed localization map.
ALIASES = {
    "/snelleprijs": "/nl/prijs/",
    "/snellerprijs": "/nl/prijs/",
    "/offerte-vergelijker": "/nl/check/",
    "/offertecheck": "/nl/check/",
    "/configurator": "/nl/configurator/",
    "/privacy": "/nl/privacy/",
    "/cookies": "/nl/cookies/",
    "/algemene-voorwaarden": "/nl/voorwaarden/",
    "/voorwaarden": "/nl/voorwaarden/",
    "/raamadvies": "/nl/advies/",
    "/garagepoorten": "/nl/garage/",
    "/garagepoort-offerte": "/nl/garage/",
    "/nl/raamadvies": "/nl/advies/",
    "/nl/garagepoorten": "/nl/garage/",
    "/nl/garagepoort-offerte": "/nl/garage/",
    "/nl/snelleprijs": "/nl/prijs/",
    "/nl/snellerprijs": "/nl/prijs/",
    "/nl/offertecheck": "/nl/check/",
    "/nl/offerte-vergelijker": "/nl/check/",
    "/nl/algemene-voorwaarden": "/nl/voorwaarden/",
    "/fr/conseil-fenetres": "/fr/advies/",
    "/fr/portes-de-garage": "/fr/garage/",
    "/fr/devis-porte-de-garage": "/fr/garage/",
    "/fr/prix-rapide": "/fr/prijs/",
    "/fr/verification-devis": "/fr/check/",
    "/fr/configurateur": "/fr/configurator/",
    "/fr/confidentialite": "/fr/privacy/",
    "/fr/conditions-generales": "/fr/voorwaarden/",
    "/en/window-advice": "/en/advies/",
    "/en/garage-doors": "/en/garage/",
    "/en/garage-door-quote": "/en/garage/",
    "/en/quick-price": "/en/prijs/",
    "/en/quote-check": "/en/check/",
    "/en/terms": "/en/voorwaarden/",
}


class Tags(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.tags: list[tuple[str, dict]] = []
    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)


def parse(text: str) -> Tags:
    p = Tags()
    p.feed(text)
    return p


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def path_for(lang: str, page: str) -> str:
    if lang == "nl" and not page:
        return "/"
    return f"/{lang}/" + (f"{page}/" if page else "")


def file_for(public: Path, path: str) -> Path:
    return public / path.lstrip("/") / "index.html"


def siblings(page: str) -> dict[str, str]:
    return {locale[0]: ORIGIN + path_for(lang, page) for lang, locale in LANGS.items()} | {
        "x-default": ORIGIN + path_for("nl", page)
    }


def managed_file(file: Path, block_name: str, body: str) -> None:
    begin = f"# BEGIN RS V7 {block_name}"
    end = f"# END RS V7 {block_name}"
    prev = file.read_text(encoding="utf-8") if file.exists() else ""
    prev = re.sub(re.escape(begin) + r".*?" + re.escape(end) + r"\n?", "", prev, flags=re.S).strip()
    file.write_text((prev + "\n\n" if prev else "") + begin + "\n" + body.strip() + "\n" + end + "\n", encoding="utf-8")


def routes() -> dict[str, str]:
    ret = {"/nl": "/", "/nl/": "/", "/nl/index.html": "/", "/index.html": "/"}
    for src, dst in ALIASES.items():
        ret.update({src: dst, src + "/": dst, src + ".html": dst, src + "/index.html": dst})
    # Explicit normalization of known canonical pages avoids chains or soft-404 fallback.
    for lang in LANGS:
        for page in KNOWN:
            dst = path_for(lang, page)
            if dst == "/":
                continue
            ret[dst.rstrip("/")] = dst
            ret[dst + "index.html"] = dst
    return ret


# The head-only expression understands quoted angle brackets and does not touch inline
# page scripts or CSP. Existing favicon links and security tags are kept.
HEAD_TAG = re.compile(r'<(?:meta|link)\b(?:[^"\'<>]|"[^"]*"|\'[^\']*\')*>', re.I)
TITLE = re.compile(r"<title\b[^>]*>.*?</title>", re.I | re.S)
HEAD_END = re.compile(r"</head\s*>", re.I)


def add_meta(doc: str, lang: str, page: str) -> str:
    head_match = HEAD_END.search(doc)
    if not head_match:
        raise ValueError(f"{lang}/{page}: no closing head")
    head, tail = doc[:head_match.start()], doc[head_match.start():]
    taglist = parse(head).tags
    idx = list(LANGS).index(lang)
    title_el = TITLE.search(head)
    if not title_el:
        raise ValueError(f"{lang}/{page}: missing title")
    old_title = html.unescape(re.sub(r"</?title\b[^>]*>", "", title_el.group(0), flags=re.I)).strip()
    title = TITLES.get(page, (old_title,) * 3)[idx]
    old_desc = next((str(attrs.get("content") or "") for tag, attrs in taglist if tag == "meta" and attrs.get("name", "").lower() == "description"), "")
    description = SNIPPETS.get(page, (old_desc,) * 3)[idx]
    if not title or not description:
        raise ValueError(f"{lang}/{page}: missing title or description (not inventing a description)")
    can = ORIGIN + path_for(lang, page)
    locale, og_locale = LANGS[lang]

    def clean(m: re.Match) -> str:
        tag, attrs = parse(m.group(0)).tags[0]
        if tag == "link":
            rel = (attrs.get("rel") or "").lower().split()
            if "canonical" in rel or ("alternate" in rel and "hreflang" in attrs):
                return ""
        if tag == "meta":
            key = (attrs.get("name") or attrs.get("property") or "").lower()
            if key in {"description", "robots", "googlebot", "bingbot"} or key.startswith(("og:", "twitter:")):
                return ""
        return m.group(0)

    head = HEAD_TAG.sub(clean, head)
    head = TITLE.sub(lambda _: f"<title>{esc(title)}</title>", head, count=1)
    # Existing app routes can be changed to another locale client-side; initial HTML still
    # carries the correct locale for direct visits and indexing.
    head = re.sub(r'(<html\b[^>]*\blang\s*=\s*)(?:"[^"]*"|\'[^\']*\')', lambda m: m.group(1) + '"' + locale + '"', head, count=1, flags=re.I)
    additions = [f'<meta name="description" content="{esc(description)}">']
    # Preserve private/noindex status; hreflang for noindex pages is deliberately omitted.
    if page not in INDEXABLE:
        additions.append(f'<meta name="robots" content="{ROBOTS_OFF}">')
    additions.append(f'<link rel="canonical" href="{esc(can)}">')
    if page in INDEXABLE:
        additions += [f'<link rel="alternate" hreflang="{tag}" href="{esc(url)}">' for tag, url in siblings(page).items()]
    if not any(t == "link" and "icon" in (a.get("rel") or "").split() for t,a in taglist):
        additions.append(f'<link rel="icon" href="{FAVICON}" type="image/svg+xml">')
    og = {
        "og:type": "website", "og:site_name": "RamenSpecialist",
        "og:url": can, "og:title": title, "og:description": description,
        "og:locale": og_locale, "og:image": ORIGIN + OG_IMAGE,
        "og:image:width": "1200", "og:image:height": "630",
        "og:image:alt": "RamenSpecialist — MEER LICHT. BETER WONEN.",
    }
    additions += [f'<meta property="{k}" content="{esc(v)}">' for k, v in og.items()]
    if page in INDEXABLE:
        additions += [f'<meta property="og:locale:alternate" content="{v[1]}">' for k, v in LANGS.items() if k != lang]
    twitter = {"twitter:card": "summary_large_image", "twitter:title": title,
               "twitter:description": description, "twitter:image": ORIGIN + OG_IMAGE}
    additions += [f'<meta name="{k}" content="{esc(v)}">' for k, v in twitter.items()]
    if not page:
        # Keep contact facts limited to what was supplied and appears in current approved header/footer.
        head = re.sub(r'<script\b[^>]*\bid="rs-organization"[^>]*>.*?</script>', "", head, flags=re.I | re.S)
        structured = {
            "@context": "https://schema.org", "@type": "Organization", "name": "RamenSpecialist",
            "url": ORIGIN + "/", "logo": ORIGIN + "/brand/logo-full-color.png",
            "telephone": "+32483699777", "email": "info@ramenspecialist.com", "vatID": "BE0803940651",
        }
        additions += ['<script id="rs-organization" type="application/ld+json">' + json.dumps(structured, ensure_ascii=False) + "</script>"]
    # Preserve .rsnav locale switching on self-contained tools; other static links can
    # directly use root rather than the /nl/ alias.
    if page not in {"prijs", "configurator"}:
        tail = re.sub(r'\bhref=(["\'])/nl/\1', lambda m: f'href={m.group(1)}/{m.group(1)}', tail)
    return head.rstrip() + "\n" + "\n".join(additions) + "\n" + tail


def sitemap(public: Path) -> None:
    ET.register_namespace("", NS)
    ET.register_namespace("xhtml", XHTML)
    urlset = ET.Element(f"{{{NS}}}urlset")
    for page in sorted(INDEXABLE):
        for lang in LANGS:
            url = ET.SubElement(urlset, f"{{{NS}}}url")
            ET.SubElement(url, f"{{{NS}}}loc").text = ORIGIN + path_for(lang, page)
            for tag, target in siblings(page).items():
                ET.SubElement(url, f"{{{XHTML}}}link", {"rel": "alternate", "hreflang": tag, "href": target})
    tree = ET.ElementTree(urlset)
    ET.indent(tree, space="  ")
    tree.write(public / "sitemap.xml", encoding="utf-8", xml_declaration=True)


def custom_404(public: Path) -> None:
    # A top-level 404 prevents Pages's default SPA fallback from generating false 200s.
    (public / "404.html").write_text("""<!doctype html>
<html lang="nl-BE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pagina niet gevonden · RamenSpecialist</title><meta name="robots" content="noindex,follow">
<link rel="icon" href="/brand/social-avatar.svg"><link rel="stylesheet" href="/ui.css"></head>
<body><main style="max-width:680px;margin:12vh auto 0;padding:24px">
<a href="/"><img src="/brand/logo-full-color.svg" alt="RamenSpecialist" style="width:240px;max-width:100%"></a>
<h1>Pagina niet gevonden</h1><p>Deze pagina bestaat niet of is verplaatst.</p>
<p lang="fr">Cette page n'existe pas ou a été déplacée.</p><p lang="en">This page does not exist or has moved.</p>
<div class="actions"><a class="btn primary" href="/">Nederlands</a><a class="btn outline" href="/fr/" lang="fr">Français</a><a class="btn outline" href="/en/" lang="en">English</a></div>
</main></body></html>
""", encoding="utf-8")


def build(public: Path) -> None:
    for lang in LANGS:
        for page in KNOWN:
            # Dutch homepage source is /nl/, not stale preview root.
            src = public / lang / page / "index.html"
            if not src.is_file():
                raise FileNotFoundError(src)
            doc = src.read_text(encoding="utf-8")
            src.write_text(add_meta(doc, lang, page), encoding="utf-8")
    (public / "index.html").write_bytes((public / "nl/index.html").read_bytes())

    # Unknown extra language pages are never promoted to indexable pages automatically.
    for lang in LANGS:
        for src in (public / lang).rglob("index.html"):
            page = src.parent.relative_to(public / lang).as_posix()
            page = "" if page == "." else page
            if page in KNOWN:
                continue
            doc = src.read_text(encoding="utf-8")
            if not HEAD_END.search(doc):
                raise ValueError(f"Unknown noncanonical page lacks head: {src}")
            doc = HEAD_TAG.sub(lambda m: "" if parse(m.group(0)).tags[0][0] == "meta" and (parse(m.group(0)).tags[0][1].get("name") or "").lower() == "robots" else m.group(0), doc)
            doc = HEAD_END.sub(f'<meta name="robots" content="{ROBOTS_OFF}"></head>', doc, count=1)
            src.write_text(doc, encoding="utf-8")

    generated = routes()
    # Existing non-managed redirects remain, unless they would conflict with an authoritative
    # migration. Fail loudly instead of silently overriding an unrelated redirect rule.
    prev_file = public / "_redirects"
    prev = prev_file.read_text(encoding="utf-8") if prev_file.exists() else ""
    prev = re.sub(r"# BEGIN RS V7 ROUTES.*?# END RS V7 ROUTES\n?", "", prev, flags=re.S)
    filtered = []
    for line in prev.splitlines():
        bits = line.split()
        if bits and not line.lstrip().startswith("#") and bits[0] in generated:
            if len(bits) > 1 and bits[1] != generated[bits[0]]:
                raise ValueError("Existing conflicting redirect: " + line)
            continue
        filtered.append(line)
    # Generated exact redirects go first (important when old code has a catchall).
    prev_file.write_text("", encoding="utf-8")
    managed_file(prev_file, "ROUTES", "\n".join(f"{src} {dest} 301" for src, dest in sorted(generated.items())))
    if (remainder := "\n".join(filtered).strip()):
        with prev_file.open("a", encoding="utf-8") as f:
            f.write("\n" + remainder + "\n")

    # Preserve host-level noindex and old private paths from production, and extend
    # noindex to all language variants and preview hosts. Do not weaken existing CSP.
    rules = [
        "https://ramenspecialist.pages.dev/*\n  X-Robots-Tag: noindex, nofollow",
        "https://:version.ramenspecialist.pages.dev/*\n  X-Robots-Tag: noindex, nofollow",
    ]
    for lang in LANGS:
        for page in sorted(PRIVATE):
            bare = f"/{lang}/{page}"
            for pattern in [bare, bare + "/*"]:
                rules.append(f"{pattern}\n  X-Robots-Tag: noindex, nofollow, noarchive")
    rules += [f"{pattern}\n  X-Robots-Tag: noindex, nofollow, noarchive" for pattern in (
        "/offerte-vergelijker", "/offerte-vergelijker.html",
        "/fr/verification-devis/*", "/en/quote-check/*",
        "/api/*", "/404.html",
    )]
    managed_file(public / "_headers", "HEADERS", "\n".join(rules))
    # No disallow on public OfferteCheck: Google must be able to read noindex. Private API
    # routes must return authentication/no-store/noindex separately from their Functions.
    (public / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {ORIGIN}/sitemap.xml\n", encoding="utf-8")
    sitemap(public)
    custom_404(public)


def check(public: Path) -> None:
    expected = {ORIGIN + path_for(lang, page) for page in INDEXABLE for lang in LANGS}
    sitemap_root = ET.parse(public / "sitemap.xml").getroot()
    sitemap_urls = set()
    for url in sitemap_root.findall(f"{{{NS}}}url"):
        loc = url.findtext(f"{{{NS}}}loc")
        assert loc and loc not in sitemap_urls, loc
        sitemap_urls.add(loc)
        alts = {x.attrib["hreflang"]: x.attrib["href"] for x in url.findall(f"{{{XHTML}}}link")}
        lang = next((l for l in LANGS if loc.startswith(ORIGIN + "/" + l + "/")), "nl")
        slug = loc.removeprefix(ORIGIN).strip("/")
        page = "" if not slug else slug.removeprefix(lang + "/")
        if slug == lang: page = ""
        assert alts == siblings(page), (loc, alts)
    assert sitemap_urls == expected
    assert (public / "index.html").read_bytes() == (public / "nl/index.html").read_bytes(), "stale or duplicate NL root"

    mapping = routes()
    written = {}
    for line in (public / "_redirects").read_text(encoding="utf-8").splitlines():
        bits = line.split()
        if not bits or line.lstrip().startswith("#"):
            continue
        if bits[0] in mapping:
            assert len(bits) == 3 and bits[1] == mapping[bits[0]] and bits[2] == "301", line
            assert bits[0] not in written, line
            written[bits[0]] = bits[1]
    assert written == mapping, "legacy redirects missing"
    for src, dest in mapping.items():
        assert src != dest and dest not in mapping, (src, dest, "redirect chain/loop")
        assert file_for(public, dest).is_file(), (src, dest, "missing target")
    robots = (public / "robots.txt").read_text(encoding="utf-8")
    assert "Disallow: /" not in robots and f"Sitemap: {ORIGIN}/sitemap.xml" in robots
    headers = (public / "_headers").read_text(encoding="utf-8")
    for host in ("https://ramenspecialist.pages.dev/*", "https://:version.ramenspecialist.pages.dev/*"):
        assert f"{host}\n  X-Robots-Tag: noindex" in headers
    assert (public / "404.html").is_file()
    assert (public / OG_IMAGE.lstrip("/")).is_file()
    assert (public / FAVICON.lstrip("/")).is_file()
    errors = []
    for lang in LANGS:
        for page in KNOWN:
            path = path_for(lang, page)
            current = file_for(public, path)
            doc = current.read_text(encoding="utf-8")
            taglist = parse(doc).tags
            links = [a for t,a in taglist if t == "link"]
            can = [x.get("href") for x in links if "canonical" in (x.get("rel") or "").split()]
            alt = {x.get("hreflang"): x.get("href") for x in links if "alternate" in (x.get("rel") or "").split() and "hreflang" in x}
            meta = defaultdict(list)
            for t, a in taglist:
                if t == "meta":
                    meta[(a.get("name") or a.get("property") or "").lower()].append(a.get("content"))
            assert can == [ORIGIN + path], (path, can)
            assert alt == (siblings(page) if page in INDEXABLE else {}), (path, alt)
            if page in INDEXABLE:
                assert not any("noindex" in (s or "").lower() for s in meta["robots"]), path
            else:
                assert len(meta["robots"]) == 1 and "noindex" in meta["robots"][0], path
                assert f"/{lang}/{page}/*\n  X-Robots-Tag: noindex" in headers, path
            assert len(meta["description"]) == 1 and meta["description"][0], path
            assert len(meta["og:image"]) == 1 and meta["og:image"][0] == ORIGIN + OG_IMAGE, path
            assert meta["og:locale"] == [LANGS[lang][1]], path
            html_lang = [a.get("lang") for t,a in taglist if t == "html"]
            assert html_lang == [LANGS[lang][0]], (path, html_lang)
            assert len(TITLE.findall(doc[:HEAD_END.search(doc).start()])) == 1, path

            for tag, attrs in taglist:
                for key in ("href", "src"):
                    value = attrs.get(key) or ""
                    if not value.startswith("/") or value.startswith("//"):
                        continue
                    target = urlsplit(value).path
                    if target in mapping:
                        assert file_for(public, mapping[target]).is_file(), (path, target)
                        continue
                    local = public / target.lstrip("/")
                    if not local.is_file() and not (local / "index.html").is_file():
                        errors.append((path, value))
    assert not errors, "broken internal links or assets: " + repr(errors[:30])
    print(f"PASS: {len(expected)} indexable URLs ({len(INDEXABLE)} pages × 3), {len(PRIVATE) * 3} noindex pages, "
          f"{len(mapping)} direct permanent redirects; canonical/hreflang, titles/descriptions, OG, language codes, "
          "assets/internal links, root freshness, robots, sitemap, noindex headers and custom 404.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("public", type=Path)
    cli.add_argument("--check", action="store_true", help="Verify without modifying files")
    args = cli.parse_args()
    if not args.public.is_dir():
        cli.error("public path is not a directory")
    if not args.check:
        build(args.public)
    check(args.public)
