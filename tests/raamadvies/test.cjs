// npm ci && npx playwright install chromium --only-shell && npm test
const { chromium } = require("playwright"),
  fs = require("fs"),
  path = require("path"),
  http = require("http"),
  assert = require("assert/strict");
const root = path.resolve(__dirname, "../../prototypes/raamadvies");
const cases = [
  [
    "partial-cheap",
    { budget: ["cheap"] },
    {},
    ["70 en 76 mm", "laag mogelijke aankoopprijs"],
    ["U plant", "rond 82 mm"],
  ],
  [
    "full-renovation",
    { works: ["roof", "walls"] },
    {},
    ["82 mm", "driedubbel glas", "dak- en muurisolatie"],
  ],
  [
    "walls-extra",
    { works: ["walls"], budget: ["extra"] },
    {},
    ["76 en 82 mm", "driedubbel glas", "extra investeren"],
    ["dak- en muurisolatie"],
  ],
  [
    "noise",
    { goals: ["noise"] },
    { noise: "road", noiseRooms: "3 slaapkamers" },
    ["Akoestisch glas alleen", "3 slaapkamers", "niet automatisch stiller"],
  ],
  [
    "heat-screens",
    { goals: ["heat"], shade: ["screens"] },
    { shadeCount: "4", shadeWhere: "woonkamer", sun: "namiddag" },
    ["Screens voor 4 ramen bij woonkamer", "namiddag"],
  ],
  [
    "condensation-unknown",
    { goals: ["condensation"], ventilation: ["unknown"] },
    { condensation: "muur in slaapkamer" },
    ["Voorzie ventilatieroosters", "garanderen niet", "muur in slaapkamer"],
    ["bestaande ventilatie"],
  ],
  [
    "wood",
    { material: ["wood"] },
    {},
    ["houten ramen"],
    ["Start met hout ramen", "Start met PVC"],
  ],
  [
    "steel-security",
    { material: ["steel"], goals: ["security"] },
    {},
    ["stalen ramen", "Inbraakwerend beslag en gelaagd glas", "RC2"],
    ["Start met staal ramen"],
  ],
  ["rental", { purpose: ["rental"] }, {}, ["duurzaam en onderhoudsarm"]],
  [
    "unknown",
    {
      purpose: ["unknown"],
      home: ["unknown"],
      works: ["unknown"],
      insulation: ["unknown"],
      goals: ["unknown"],
      budget: ["unknown"],
      material: ["advice"],
      items: ["unknown"],
      shade: ["advice"],
      ventilation: ["unknown"],
      lowglass: ["unknown"],
      grant: ["explore"],
    },
    { year: "unknown", current: "unknown", region: "unknown" },
    [
      "U koos nog geen budget. We nemen een evenwichtige middenweg als vertrekpunt.",
      "We gaan uit van PVC",
    ],
    ["U zoekt praktisch voordeel"],
  ],
  [
    "insulated-cheap",
    { insulation: ["roof", "walls", "floor"], budget: ["cheap"] },
    {},
    ["70 en 76 mm", "Uw woning is al geïsoleerd"],
    ["U plant", "rond 82 mm"],
  ],
];
const defaults = {
  purpose: ["self"],
  home: ["semi"],
  works: ["windows"],
  insulation: ["floor"],
  goals: ["cold"],
  budget: ["balance"],
  material: ["pvc"],
  items: ["windows"],
  shade: ["none"],
  ventilation: ["open"],
  lowglass: ["no"],
  grant: ["yes"],
};
let server, browser, base;
const results = [];
async function axeCheck(p, label) {
  await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const violations = await p.evaluate(async () =>
    (
      await axe.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
        },
      })
    ).violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  );
  assert.deepEqual(violations, [], label + " axe");
}
async function layout(p, label) {
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    label + " overflow",
  );
}
async function fill(p, fields) {
  for (const [k, v] of Object.entries(fields)) {
    const e = p.locator(`[data-field="${k}"]`);
    if (await e.count()) {
      if ((await e.first().getAttribute("type")) === "radio")
        await p.locator(`[data-field="${k}"][value="${v}"]`).check();
      else if ((await e.first().evaluate((e) => e.tagName)) === "SELECT")
        await e.selectOption(v);
      else await e.fill(v);
    }
  }
}
async function walk(p, data = {}, fields = {}, audit = false) {
  await p.goto(base);
  let count = 0;
  while (await p.locator("#next").count()) {
    assert(++count <= 12);
    const id = (
      await p.locator("[data-answer]").first().getAttribute("name")
    ).slice(7);
    for (const v of data[id] || defaults[id]) {
      const e = p.locator(`[data-answer="${v}"]`);
      await e.focus();
      await e.press("Space");
      assert(
        await e.evaluate((e) => document.activeElement === e),
        id + " focus",
      );
    }
    await fill(p, fields);
    await layout(p, id);
    const pct = await p.getByRole("progressbar").getAttribute("aria-valuenow");
    assert.equal(await p.locator(".step span").last().textContent(), pct + "%");
    assert.equal(
      await p.locator(".progress div").evaluate((e) => e.style.width),
      pct + "%",
    );
    if (audit) await axeCheck(p, id);
    await p.locator("#next").click();
  }
  await p.locator("#result-title").waitFor();
  return p.locator("#quiz").innerText();
}
(async () => {
  server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://localhost"),
      file = path.resolve(
        root,
        "." +
          (u.pathname === "/" ? "/index.html" : decodeURIComponent(u.pathname)),
      );
    if (!file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(file, (err, b) => {
      if (err) {
        res.writeHead(404).end();
        return;
      }
      res.setHeader(
        "Content-Type",
        file.endsWith(".html")
          ? "text/html"
          : file.endsWith(".woff2")
            ? "font/woff2"
            : file.endsWith(".svg")
              ? "image/svg+xml"
              : "text/plain",
      );
      res.end(b);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
  });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
    });
    for (const [name, data, fields, wanted, unwanted = []] of cases) {
      const p = await context.newPage();
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      const text = await walk(p, data, fields, name === "partial-cheap");
      for (const s of wanted) assert(text.includes(s), name + " missing " + s);
      for (const s of unwanted)
        assert(!text.includes(s), name + " unexpected " + s);
      assert.equal(await p.locator(".recommendation dt").count(), 5);
      await layout(p, name);
      await axeCheck(p, name);
      assert.deepEqual(errors, []);
      if (name === "partial-cheap") {
        await p.locator("#plan").click();
        assert(await p.getByRole("dialog").isVisible());
        await axeCheck(p, "dialog");
        await p.locator("#close-contact").click();
        assert.equal(
          await p
            .getByRole("link", { name: "Bereken een richtprijs" })
            .getAttribute("href"),
          "/snelleprijs",
        );
        assert.equal(
          await p
            .getByRole("link", {
              name: "Heeft u al offertes? Laat ze nakijken",
            })
            .getAttribute("href"),
          "/offerte-vergelijker",
        );
        await p.screenshot({
          path: path.join(__dirname, `result-${width}.png`),
          fullPage: true,
        });
      }
      results.push({ name, width, status: "PASS" });
      console.log("PASS", width, name);
      await p.close();
    }
    await context.close();
  }
  const p = await browser.newPage();
  await p.goto(base);
  await p.locator("#next").click();
  assert.equal(
    await p.locator("#error").textContent(),
    "Kies een antwoord om verder te gaan.",
  );
  await p.locator('[data-answer="self"]').focus();
  await p.keyboard.press("Space");
  assert(await p.locator('[data-answer="self"]').isChecked());
  await p.keyboard.press("Tab");
  assert(await p.evaluate(() => document.activeElement.tagName !== "BODY"));
  await p.locator("#next").click();
  await p.locator('[data-answer="apartment"]').check();
  await p.locator('[data-field="floor"]').fill("4");
  await p.locator('[data-field="vme"][value="yes"]').check();
  await p.locator('[data-answer="terrace"]').check();
  assert.equal(await p.locator('[data-field="floor"]').count(), 0);
  assert(
    await p.evaluate(
      () =>
        !("floor" in JSON.parse(sessionStorage.getItem("raamadvies-v2")).f) &&
        !("vme" in JSON.parse(sessionStorage.getItem("raamadvies-v2")).f),
    ),
  );
  await p.locator("#next").click();
  await p.locator('[data-answer="newbuild"]').check();
  await p.locator("#next").click();
  assert.equal(
    await p.locator("[data-answer]").first().getAttribute("name"),
    "answer-goals",
  );
  for (const v of ["cold", "energy", "heat"])
    await p.locator(`[data-answer="${v}"]`).check();
  await p.locator('[data-answer="noise"]').click();
  assert(!(await p.locator('[data-answer="noise"]').isChecked()));
  assert.equal(
    await p.locator("#error").textContent(),
    "Kies maximaal 3 doelen.",
  );
  await p.locator("#next").click();
  await p.locator('[data-answer="fixed"]').check();
  await p.locator('[data-field="budget"]').fill("-50");
  assert.equal(await p.locator('[data-field="budget"]').inputValue(), "0");
  await p.locator('[data-answer="unknown"]').check();
  assert(
    await p.evaluate(
      () =>
        !("budget" in JSON.parse(sessionStorage.getItem("raamadvies-v2")).f),
    ),
  );
  await p.locator("#next").click();
  await p.locator('[data-answer="pvc"]').check();
  await p.locator("#next").click();
  await p.locator('[data-answer="sliding"]').check();
  await p.locator("#next").click();
  await p.locator('[data-answer="none"]').check();
  await p.locator("#next").click();
  assert.equal(
    await p.locator("[data-answer]").first().getAttribute("name"),
    "answer-grant",
  );
  await p.locator('[data-answer="yes"]').check();
  await p.locator("#next").click();
  assert(
    (await p.locator("#quiz").innerText()).includes(
      "gewicht van driedubbel glas",
    ),
  );
  await p.locator("#edit").click();
  await axeCheck(p, "summary");
  await p.locator('[data-edit="budget"]').click();
  await p.locator('[data-answer="extra"]').check();
  await p.locator("#next").click();
  assert(await p.locator("#result-title").isVisible());
  assert(
    (await p.locator(".recommendation").innerText()).includes("76 en 82 mm"),
  );
  assert.equal(await p.locator("#quiz [aria-live]").count(), 0);
  await p.locator("#edit").click();
  await p.locator('[data-edit="works"]').click();
  await p.locator('[data-answer="windows"]').check();
  await p.locator("#next").click();
  assert.equal(
    await p.locator("[data-answer]").first().getAttribute("name"),
    "answer-insulation",
  );
  await p.locator('[data-answer="unknown"]').check();
  await p.locator("#next").click();
  assert.equal(
    await p.locator("[data-answer]").first().getAttribute("name"),
    "answer-ventilation",
  );
  await p.locator('[data-answer="d"]').check();
  await p.locator("#next").click();
  assert(
    (await p.locator("#ventilation-advice").innerText()).includes("niet nodig"),
  );
  await p.close();
  results.push({
    name: "keyboard, focus, max-three, pruning, skip, edit, numbers",
    status: "PASS",
  });
  const extra = await browser.newPage();
  let t = await walk(
    extra,
    {
      purpose: ["holiday"],
      home: ["apartment"],
      ventilation: ["c"],
      items: ["doors"],
    },
    {
      year: "1950-1980",
      region: "brussels",
      current: "recent",
      vme: "no",
      parking: "no",
      access: "stairs",
    },
  );
  for (const s of [
    "De Vlaamse premie geldt niet",
    "Mogelijk geldt 6% btw",
    "Btw-tarief voor vakantieverhuur",
    "Toestemming VME",
    "Parkeren en toegang",
    "systeem C",
    "Voorzie ventilatieroosters",
    "eerst nakijken of vervangen nodig is",
  ])
    assert(t.includes(s), s);
  await extra.close();
  const sale = await browser.newPage();
  assert((await walk(sale, { purpose: ["sale"] })).includes("EPC-attest"));
  await sale.close();
  results.push({
    name: "regional grant, VAT, VME, access, current glazing, sale EPC, C/D",
    status: "PASS",
  });
  fs.writeFileSync(
    path.join(__dirname, "results.json"),
    JSON.stringify({ browser: "Chromium", checks: results }, null, 2) + "\n",
  );
  console.log("All checks passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
    if (server) server.close();
  });
