// n8n Code node — normalize Raamadvies, garage-door and OfferteCheck requests for the Monday board.
// Same board, group and column IDs as n8n/snellerprijs-lead-to-monday.js (read from Monday on 2026-11-12).
// Route in lead-handler: IF body.source in ['raamadvies-v1','garagepoort-v1','OfferteCheck'] → this node,
// otherwise → the existing Snelle Prijs normalizer. Then reuse the same lock / search-by-Session-ID / upsert nodes.
const MONDAY = Object.freeze({
  boardId: 5107699907, boardName: 'CRM & Leads - Ramen en Deuren', groupId: 'topics', groupName: 'Leads', managerUserId: 100544762,
  columns: Object.freeze({
    name:'name', language:'dropdown_mm91e9pb', postcode:'text_mm91e2t5', email:'email_mm91apdw', phone:'phone_mm91nszr',
    status:'color_mm917s33', requestId:'text_mm9118s3', sessionId:'text_mm91qrse', source:'dropdown_mm91dqdr',
    createdAt:'date_mm918czt', notes:'long_text_mm91rbsq', leadStage:'color_mm91z86n', partnerSharing:'boolean_mm9183pp',
    marketingConsent:'boolean_mm91vqgm', lastActivity:'date_mm91aefd', products:'long_text_mm91ndr4', selection:'long_text_mm91ep9d',
    extras:'long_text_mm91y123', privacyVersion:'text_mm91wwaj', utmSource:'text_mm91d1s5', utmMedium:'text_mm91pf0c',
    utmCampaign:'text_mm91besr', campaign:'text_mm91513a', manager:'multiple_person_mm91sf3p',
  }),
});
// Source labels must exist in the Source dropdown, or the Monday node must use create_labels_if_missing.
const SOURCE_LABEL = { 'raamadvies-v1': 'Raamadvies', 'garagepoort-v1': 'Garagepoort', OfferteCheck: 'OfferteCheck' };

const input = $input.first().json;
const r = input.request || input.body || input;
const c = MONDAY.columns;
const text = (v) => String(v ?? '').trim();
const dateOnly = (v) => { const d = new Date(v || Date.now()); return (Number.isNaN(d.getTime()) ? new Date() : d).toISOString().slice(0, 10); };
const phoneValue = (v) => { const x = text(v).replace(/[^\d+]/g, ''); return x ? { phone: x, countryShortName: 'BE' } : null; };
const emailValue = (v) => { const x = text(v).toLowerCase(); return x ? { email: x, text: x } : null; };
const longText = (v) => ({ text: text(v) }), status = (v) => ({ label: v }), dropdown = (v) => ({ labels: [v] });
const checkbox = (v) => ({ checked: v ? 'true' : 'false' });

const source = text(r.source);
if (!SOURCE_LABEL[source]) throw new Error(`Unsupported source: ${source}`);
// OfferteCheck sends flat contact fields; the other tools send contact/project objects.
const contact = r.contact || { name: r.first_name, email: r.email, phone: r.phone };
const project = r.project || { postcode: r.postcode };
const consent = r.consent || {};
const sessionId = text(r.session_id);
if (!sessionId) throw new Error('session_id is required');
if (!text(contact.name)) throw new Error('Name is required');
if (!text(contact.email) && !text(contact.phone)) throw new Error('Email or phone is required');

const G = {
  system: { auto: 'Laat ons kiezen', T: 'D-GATE T (trekveren zijkant)', U: 'D-GATE U (torsieveer vooraan)', B: 'D-GATE B (torsieveer achteraan)' },
  ribs: { F: 'zonder ribbels', L: 'lage ribbels', V: 'hoge ribbels' },
  colour: { '9016': 'RAL 9016 wit', '9005': 'RAL 9005 zwart', '7016': 'RAL 7016 antraciet', dm9005: 'RAL 9005 Deep Mat', dm7016: 'RAL 7016 Deep Mat', dm7039: 'RAL 7039 Deep Mat', 'golden-oak': 'Gouden eik', walnut: 'Noten', 'turner-oak': 'Turner Oak', 'anthracite-foil': 'Antraciet folie', 'ulti-matt': 'Antraciet Ulti-Matt', ral: 'RAL naar keuze' },
  drive: { electric: 'Elektrische motor', prepared: 'Voorbereid op motor', manual: 'Manueel' },
  glazing: { none: 'Geen ramen', windows: 'Ramen', advice: 'Advies gevraagd' },
  shape: { square: 'vierkant', rect: 'rechthoekig', round: 'rond' },
};
const WISH = { same_cheaper: 'Zelfde samenstelling, scherper geprijsd', better_insulation: 'Betere isolatie, zelfde budget', quieter: 'Stiller (geluidswerend glas)', safer: 'Meer inbraakveiligheid', budget: 'Binnen budget blijven' };

let stageLabel = text(contact.phone) ? 'Telefoon ontvangen' : 'E-mail ontvangen';
let products = '', selection = [], extras = [];
if (source === 'raamadvies-v1') {
  selection = (r.quiz?.summary_nl || []).map(text);
  products = 'Raamadvies (vragenlijst)';
  if (r.quiz?.homepage_context === 'custom') extras.push('Maatwerk gevraagd vanaf startpagina');
  if (r.advice?.proposal) extras.push(`Advies aan klant (${text(r.language).toUpperCase()}): ${text(r.advice.proposal)}`);
} else if (source === 'garagepoort-v1') {
  const g = r.garage || {};
  products = 'Sectionale garagepoort';
  selection = [
    g.sizes_known && g.width_mm && g.height_mm ? `Opening ${g.width_mm} × ${g.height_mm} mm` : 'Maten nog te meten',
    [g.side_left_mm && `A ${g.side_left_mm}`, g.side_right_mm && `B ${g.side_right_mm}`, g.headroom_mm && `C ${g.headroom_mm}`, g.depth_mm && `D ${g.depth_mm}`].filter(Boolean).join(' · '),
    `Systeem: ${G.system[g.system] || g.system}${g.systems_fitting?.length ? ` (past volgens maten: ${g.systems_fitting.join(', ')})` : ''}`,
    `Paneel ${g.panel_thickness_mm} mm, ${G.ribs[g.ribs] || g.ribs}`,
    `Buiten: ${G.colour[g.colour_outside] || g.colour_outside}${g.colour_outside_ral ? ` ${g.colour_outside_ral}` : ''}`,
    `Binnen: ${g.colour_inside === 'ral' ? `RAL ${text(g.colour_inside_ral)}` : 'RAL 9010 wit'}`,
    g.glazing === 'windows' && g.windows ? `Ramen: ${g.windows.count} × ${G.shape[g.windows.shape] || g.windows.shape}, ${g.windows.glass === 'frosted' ? 'mat' : 'helder'} glas` : G.glazing[g.glazing] || '',
    g.ventilation ? 'Ventilatierooster' : '',
    `Bediening: ${G.drive[g.drive] || g.drive}${g.smartphone ? ' + smartphone' : ''}`,
  ].filter(Boolean);
  if (project.situation === 'replace') extras.push(project.removal ? 'Vervanging, oude poort afvoeren' : 'Vervanging');
  if (project.notes) extras.push(`Opmerking: ${text(project.notes)}`);
} else {
  products = 'OfferteCheck — voorstel gevraagd';
  selection = (r.preferences || []).map((w) => WISH[w] || w);
  if (r.budget_eur) selection.push(`Budget: € ${Number(r.budget_eur).toLocaleString('nl-BE')} incl. btw`);
  if (r.analysis_id) extras.push(`Analyse-ID: ${text(r.analysis_id)}`);
  if (r.requested_configuration) extras.push(`Gevraagde configuratie: ${text(r.requested_configuration)}`);
}
const eventAt = r.submitted_at || new Date().toISOString();
const notes = [`RamenSpecialist.com / ${SOURCE_LABEL[source]}`, `Taal: ${text(r.language || 'nl').toUpperCase()}`, `Postcode: ${text(project.postcode)}`, ...extras].filter(Boolean).join('\n');
const utm = r.utm || {};
const common = {
  [c.language]: dropdown(text(r.language || 'nl').toUpperCase()), [c.postcode]: text(project.postcode),
  ...(emailValue(contact.email) ? { [c.email]: emailValue(contact.email) } : {}), ...(phoneValue(contact.phone) ? { [c.phone]: phoneValue(contact.phone) } : {}),
  [c.requestId]: text(r.request_id), [c.sessionId]: sessionId, [c.source]: dropdown(SOURCE_LABEL[source]), [c.notes]: longText(notes),
  [c.partnerSharing]: checkbox(Boolean(consent.partner_sharing)), [c.marketingConsent]: checkbox(Boolean(consent.marketing_personalisation)),
  [c.lastActivity]: { date: dateOnly(eventAt) }, [c.products]: longText(products), [c.selection]: longText(selection.join('\n')),
  [c.extras]: longText(extras.join('\n')), [c.privacyVersion]: text(consent.privacy_notice_version),
  [c.utmSource]: text(utm.utm_source || utm.source), [c.utmMedium]: text(utm.utm_medium || utm.medium), [c.utmCampaign]: text(utm.utm_campaign || utm.campaign), [c.campaign]: text(utm.utm_campaign || utm.campaign),
};
const createOnly = { [c.createdAt]: { date: dateOnly(eventAt) }, [c.manager]: { personsAndTeams: [{ id: MONDAY.managerUserId, kind: 'person' }] } };
return [{ json: {
  operation: 'upsert_by_session_id', config: MONDAY, item_name: text(contact.name),
  lookup: { column_id: c.sessionId, value: sessionId, request_id: text(r.request_id) || null },
  stage: { label: stageLabel },
  create_columns: { ...common, ...createOnly, [c.status]: status('New'), [c.leadStage]: status(stageLabel) },
  update_columns: common,
  readable_selection: selection,
  metadata: { source, session_id: sessionId, request_id: text(r.request_id), event_at: eventAt },
} }];
