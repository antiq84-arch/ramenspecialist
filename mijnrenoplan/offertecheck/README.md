# OfferteCheck · MijnRenoPlan · local pilot

Derived from codex/offertecheck-v1-test at 332aa7708e63371b63c6b9ec1686d5588398188d and the supplied advice banner. Isolated from the public checklist. No external delivery. Only use synthetic or anonymised files.

Open offerte-vergelijker.html for a self-contained demo. The demo validates selection and presents a fixed example. Run python preview.py to make the dual-width viewer. Run python example.py to regenerate the two test documents and example.json. The HTML contains a snapshot of that example with manually reviewed notes.

For the actual local flow, use Python 3.11+ in this directory, with an isolated environment.

    python -m pip install -r requirements.txt
    python test.py
    python server.py

Use http://127.0.0.1:8765/ and the sample PDFs. In a second terminal with the same environment run

    python server.py queue
    python server.py open CASE_ID
    python server.py approve CASE_ID

Before approve, compare each cell and snippet in the exported JSON against the numbered PDFs or scans. Verify scope, VAT, measurements, exclusions and wishes. Rewrite notes in Dutch based on the documents. No own offer prices. All releases require manual approval, including after the first 20. The local .eml and printed link give access to the result and proposal form on this machine. Never share the token. The queue stores one proposal per comparison, first accepted payload wins. A subsequent review request enables revision. No external mail, Telegram, Monday or partner flow.

Private local storage defaults to ~/.offertecheck-pilot (override OC_DATA). Clear the dedicated test directory manually after testing. Optional Tesseract OCR. Scans require manual verification. Regex extraction does not establish equivalence of scope or quantities. Multipage and ambiguous layouts require review. No production deployment. Before launch arrange secure hosting with isolated parsing, malware checks, request limits, authenticated advisor access, expiring links, retention and deletion, Dutch OCR validation, delivery configuration and end-to-end tests. A static host alone cannot run the Python service.
