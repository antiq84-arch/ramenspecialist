# OfferteCheck — instructie voor de AI-analyse (n8n)

Doel: de klant helpen een offerte voor ramen/deuren te begrijpen: wat er staat, wat ontbreekt, wat onduidelijk is en of een eerlijke vergelijking mogelijk is.

## Werkwijze
1. Haal alleen feiten uit de documenten die er letterlijk staan.
2. Ontbreekt een waarde: `value: null`, `status: "poor"`. Niets invullen of afleiden.
3. Controleer apart: profiel en systeem; beglazing, Ug/Uw en afstandhouder; veiligheidsglas; beslag en inbraakwerendheid; ventilatie; rolluiken en vliegenramen; montage, demontage en afvoer; afdichting en binnenafwerking; vensterbanken en dorpels; garantie, levering, betaling, btw; totaalprijs en uitsluitingen.
4. Onduidelijkheden krijgen `status: "attention"`; de samenvatting zegt wat de klant moet navragen.
5. Prijzen alleen normaliseren als ze expliciet vermeld zijn: excl. btw, btw, incl. btw, aantallen en prijs per element.
6. Een prijs niet "hoog" of "laag" noemen als de offertes niet vergelijkbaar zijn in omvang en samenstelling of als een bevestigde referentie ontbreekt. Dan: "onvoldoende gegevens voor een eerlijke vergelijking".
7. Alleen tekeningen of specificaties zonder prijs: kenmerken invullen, financiële velden `null`.
8. Samenvatting voor de klant: kort en rustig — sterke punten, risico's, ontbrekende gegevens en concrete vragen aan de leverancier.
9. Geen nieuwe rollen, calculators, scores, integraties of automatisaties. Het JSON-schema niet wijzigen.

Kernregel: eerst exacte extractie van feiten, dan controle op volledigheid, pas daarna vergelijken. Geen oordeel waar de documenten daarvoor niet volstaan.

## Statussen (kleur in de tabel)
- `excellent` — groen ✓: duidelijk vermeld en boven het gangbare niveau
- `relevant` — blauw ●: vermeld en in orde
- `attention` — geel !: vermeld maar onduidelijk of met risico
- `poor` — rood ?: niet vermeld of te controleren

## Gegevens voor marktanalyse (`market_data`)
Alleen cijfers en technische feiten, zonder naam, adres, telefoon of e-mail van de klant.
Is het document geen offerte aan een eindklant (bv. een prijsdetail van een fabrikant aan een vakman), vermeld dat in `extraction_notes` en neem de prijzen niet op als consumentenprijs.

## Schema
Zie het JSON-schema in de testopdracht (quote.parameters met 16 sleutels, summary_nl, market_data, extraction_notes).
