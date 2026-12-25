# RamenSpecialist — OfferteCheck production candidate

This is deliberately an email-first adviser service, not an automated file upload or report generator.
The NL/FR/EN entry point is `/{nl|fr|en}/check/`, retaining `noindex` until the owner explicitly approves indexing.

## Customer route
- Start by emailing actual quotations (PDF/JPG/PNG as manual attachments) to the company's published address.
- The website opens a draft only; it neither uploads, sends nor confirms receipt of attachments.
- The 16 criteria cover quantity/dimensions, profile, glass, fittings, thermal and acoustic performance, safety, ventilation/options, demolition, disposal, installation/sealing, finishing, VAT-inclusive price, exclusions/supplements, payment/delivery, warranty/service.
- A separate optional proposal request posts contact fields plus the request ID to `/api/contact`, without documents. Only a matching successful server acknowledgment displays receipt. The request ID is included in email subjects and may be used by the adviser to match incoming documents with an inquiry.
- The browser stores only an opaque UUID in sessionStorage. No PII or document data is written to client storage or analytics.
- The banner's email fallback explicitly asks for a RamenSpecialist proposal; if no JS works, standard mailto links remain usable.

## Adviser checklist
1. Confirm actual email receipt, attachments accessible and valid. Open PDFs/images via approved malware-aware workflow.
2. Keep the documents private, do not forward them to partners.
3. Identify the 16 points with page/document fragments where reliably available. Use “Niet vermeld” for missing fields, “Te controleren” for ambiguous fields; compare VAT and actual work scope.
4. Prepare a manual draft, verify it against the quotations and customer priorities, then send it to the customer through the normal approved company channel.
5. Produce a company proposal only after the actual scope/pricing is verified.
6. Connect the subject UUID to a proposal inquiry in the lead system where supplied; do not make duplicate CRM requests.
7. Do not promise upload, automatic analysis, automated report or a fixed response time.

## Tests
- `node release/tests/offertecheck.logic.cjs` executes the actual frontend script against mocked transport and minimal DOM. It verifies successful, malformed, mismatched and unavailable responses, same reference through retries/reload, no duplicate clicks, no stored PII and no automatic POST.
- `node release/tests/offertecheck.e2e.cjs` tests three language layouts, form/draft/keyboard/error paths against a local mock server in Chromium when installed. Set CHROMIUM to a verified executable if the default system Chromium is absent.
- Required actual integration E2E before release: use a synthetic inquiry and a single de-identified quote. Confirm real backend receipt, one team inbox/CRM record, same UUID on incoming email and no partner forwarding, and manually verify a report/response. Do not use real customer data in a test. Test on a desktop and narrow mobile; verify email draft/send behavior on an actual device. A draft opening is never receipt.
