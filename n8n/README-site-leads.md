# Nieuwe bronnen in lead-handler

Raamadvies, de garagepoort-vragenlijst en OfferteCheck sturen naar dezelfde `RS_LEAD_ENDPOINT` (`/webhook/lead-handler`) als Snelle Prijs.

| Bron (`source`) | Schema | Pagina |
|---|---|---|
| `raamadvies-v1` | `raamadvies-1.0` | /nl/raamadvies/ — formulier in het resultaat |
| `garagepoort-v1` | `garage-1.0` | /nl/garagepoort-offerte/ |
| `OfferteCheck` | `offertecheck-1.0` | /nl/offertecheck/ — "Vraag voorstel aan" |

## Inbouwen in n8n

1. Na de Webhook in lead-handler: **IF** `{{$json.body.source}}` is `raamadvies-v1`, `garagepoort-v1` of `OfferteCheck`.
2. Waar → Code node met `site-leads-to-monday.js`. Onwaar → bestaande Snelle Prijs-normalizer.
3. Beide takken lopen verder door dezelfde Lead lock → zoeken op Session ID → update/create.
4. In het Monday-veld **Source** de labels `Raamadvies`, `Garagepoort` en `OfferteCheck` toevoegen (of create_labels_if_missing gebruiken).
5. Eerst testen met de test-webhook-URL; pas daarna `leadEndpoint` in `public/assets/runtime-config.js` van de productieversie invullen.

Geen prijzen of marges in deze payloads. De browser stuurt alleen keuzes en contactgegevens.
