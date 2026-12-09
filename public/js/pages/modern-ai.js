import { page } from "../registry.js";
import { h, copy } from "../ui.js";
import { evaluate, roleOf, accName, norm, suggest } from "../locator-engine.js";

const pre = (text, id) => h("div", { style: { marginBottom: "14px" } }, h("div", { class: "row", style: { justifyContent: "flex-end", marginBottom: "6px" } }, h("button", { class: "btn sm", type: "button", "data-testid": "copy-" + id, onClick: () => copy(text) }, "Copy")), h("pre", { "data-testid": id, text }));
const stage = (...k) => h("div", { class: "stage" }, ...k);

// =============================================================== 1. self-healing locators
const CSS = "<style>body{font:15px system-ui;margin:12px}.card,.panel{border:1px solid #ccd;border-radius:10px;padding:14px;max-width:340px}.btn,.cta{padding:8px 14px;margin:6px 6px 0 0;border:1px solid #889;border-radius:8px;background:#eef}.btn-primary,.cta{background:#4338ca;color:#fff}input{display:block;width:100%;padding:6px;margin:4px 0 8px}</style>";
const VARIANTS = {
  v1: { label: "v1 Baseline", html: `<div class="card"><h3>Checkout</h3><label for="email-1">Email</label><input id="email-1" type="email"><button id="pay-btn" class="btn btn-primary" data-testid="pay" type="submit">Pay now</button><button class="btn" type="button">Cancel</button></div>` },
  v2: { label: "v2 Ids and classes renamed", html: `<div class="panel"><h3>Checkout</h3><label for="f_8c1a">Email</label><input id="f_8c1a" type="email"><button id="x93kd" class="cta" data-testid="pay" type="submit">Pay now</button><button class="btn" type="button">Cancel</button></div>` },
  v3: { label: "v3 Button text changed", html: `<div class="card"><h3>Checkout</h3><label for="email-1">Email</label><input id="email-1" type="email"><button id="buy-btn" class="btn btn-primary" data-testid="pay" type="submit">Complete purchase</button><button class="btn" type="button">Cancel</button></div>` },
  v4: { label: "v4 Wrapped, test id removed", html: `<div class="card"><h3>Checkout</h3><label for="email-1">Email</label><input id="email-1" type="email"><div class="actions"><div><button id="go-3f" class="btn btn-primary" type="submit">Pay now</button></div><button class="btn" type="button">Cancel</button></div></div>` },
  v5: { label: "v5 Feature removed", html: `<div class="card"><h3>Checkout</h3><label for="email-1">Email</label><input id="email-1" type="email"><button class="btn" type="button">Cancel</button></div>` },
};
const LOCS = [
  ["CSS by id", "#pay-btn"], ["CSS by class", "button.btn-primary"], ["XPath by position", "//div[@class='card']/button[1]"],
  ["By text", "page.getByText('Pay now')"], ["By role and name", "page.getByRole('button', { name: 'Pay now' })"],
  ["By test id", "page.getByTestId('pay')"], ["Role, flexible name", "page.getByRole('button', { name: /pay|purchase/i })"],
];
// What the healer remembers about the original element.
const FP = { tag: "button", role: "button", testid: "pay", id: "pay-btn", classes: ["btn", "btn-primary"], text: "pay now", type: "submit" };
const words = (s) => new Set(norm(s).toLowerCase().split(/\W+/).filter(Boolean));
const scoreEl = (el) => {
  const w = [];
  const add = (name, weight, ok) => w.push({ name, weight, got: ok ? weight : 0 });
  add("tag", 0.1, el.tagName.toLowerCase() === FP.tag);
  add("role", 0.1, roleOf(el) === FP.role);
  add("test id", 0.3, el.getAttribute("data-testid") === FP.testid);
  const a = words(el.textContent), b = words(FP.text); const inter = [...a].filter((x) => b.has(x)).length; const uni = new Set([...a, ...b]).size || 1;
  w.push({ name: "text", weight: 0.25, got: 0.25 * (inter / uni) });
  add("id", 0.1, el.id === FP.id);
  const cl = new Set([...el.classList]); const ci = FP.classes.filter((c) => cl.has(c)).length; const cu = new Set([...cl, ...FP.classes]).size || 1;
  w.push({ name: "classes", weight: 0.1, got: 0.1 * (ci / cu) });
  add("type", 0.05, el.getAttribute("type") === FP.type);
  return { total: w.reduce((s, x) => s + x.got, 0), parts: w };
};

function frameFor(html) {
  const f = h("iframe", { title: "variant", style: { position: "fixed", left: "-9999px", top: 0, width: "420px", height: "320px", border: 0 }, srcdoc: `<!doctype html><meta charset=utf-8>${CSS}${html}` });
  return f;
}
const loaded = (f) => new Promise((res) => { f.addEventListener("load", () => res(f.contentDocument), { once: true }); document.body.append(f); });

page({
  id: "ai-self-healing", group: "modern", title: "Self-healing locators",
  blurb: "See which locator styles survive UI changes, then try a toy self-healing engine and decide when healing should be refused.",
  tasks: [
    "Read the survival matrix: which locator styles broke in v2, v3 and v4, and why?",
    "Add your own locator to the matrix and make it survive all of v1 to v4.",
    "Run the healer on v2, v3 and v4 and compare confidence scores.",
    "Run the healer on v5 (the button is gone) and explain why healing must refuse.",
    "Change the minimum confidence slider and find the value where v4 stops healing.",
    "Write a rule for your team: when is automatic healing acceptable and when must a human review?",
  ],
  render(root) {
    const keys = Object.keys(VARIANTS);
    const table = h("table", { "data-testid": "heal-matrix" });
    const docs = {}; const frames = [];
    const extra = [];
    const cellOf = (expr, k) => { const r = evaluate(expr, docs[k]); if (r.error) return ["err", "!", r.error]; const n = r.nodes.length; return n === 1 ? ["ok", "✓", "1 match"] : n === 0 ? ["bad", "✗", "0 matches"] : ["warn", "⚠", n + " matches"]; };
    const drawMatrix = () => {
      const rows = [...LOCS, ...extra];
      table.replaceChildren(h("thead", {}, h("tr", {}, h("th", { text: "Locator" }), keys.map((k) => h("th", { title: VARIANTS[k].label, text: k })))),
        h("tbody", {}, rows.map(([label, expr], i) => h("tr", {}, h("td", {}, h("b", { text: label }), h("br"), h("code", { text: expr })),
          keys.map((k) => { const [cls, mark, tip] = cellOf(expr, k); return h("td", { class: "heal-" + cls, "data-testid": `cell-${i}-${k}`, "data-result": cls, title: tip, text: mark }); })))));
    };
    const custom = h("input", { "data-testid": "heal-custom-input", "aria-label": "Your locator", placeholder: "page.getByRole('button', { name: /pay/i })", style: { flex: 1, minWidth: "260px" } });
    const addMsg = h("span", { class: "muted", role: "status", "data-testid": "heal-add-msg" });
    const add = h("button", { class: "btn primary", type: "button", "data-testid": "heal-add", onClick: () => {
      if (!docs.v1) { addMsg.textContent = "Still loading variants…"; return; }
      if (!custom.value.trim()) { addMsg.textContent = "Type a locator first."; return; }
      extra.push(["Yours", custom.value.trim()]); custom.value = ""; addMsg.textContent = "Added."; drawMatrix();
    } }, "Add to matrix");

    // healer
    const sel = h("select", { "data-testid": "heal-variant", "aria-label": "Variant to heal" }, keys.slice(1).map((k) => h("option", { value: k, text: VARIANTS[k].label })));
    const thr = h("input", { type: "range", min: "30", max: "90", value: "60", "data-testid": "heal-threshold", "aria-label": "Minimum confidence" });
    const thrOut = h("b", { "data-testid": "heal-threshold-value", text: "60%" });
    thr.addEventListener("input", () => { thrOut.textContent = thr.value + "%"; });
    const out = h("div", { "data-testid": "heal-output", role: "status", "aria-live": "polite" });
    const run = h("button", { class: "btn primary", type: "button", "data-testid": "heal-run", onClick: () => {
      const d = docs[sel.value]; if (!d) { out.textContent = "Still loading variants…"; return; }
      const cands = [...d.querySelectorAll("button, a, input, [role=button]")].map((el) => ({ el, ...scoreEl(el) })).sort((a, b) => b.total - a.total);
      const best = cands[0], pct = Math.round(best.total * 100), need = Number(thr.value);
      const ok = pct >= need;
      const sug = ok ? suggest(best.el, d).filter((s) => s.unique)[0] : null;
      out.replaceChildren(
        h("div", { class: "alert " + (ok ? "ok" : "bad"), "data-testid": "heal-result", "data-healed": String(ok) }, ok ? `Healed with ${pct}% confidence (minimum ${need}%).` : `Healing refused: best candidate scored ${pct}%, below the ${need}% minimum. A human should review this change.`),
        h("p", { class: "muted", text: `Original fingerprint: <button> “Pay now”, test id pay, id pay-btn, classes btn btn-primary.` }),
        h("div", { class: "tbl-wrap" }, h("table", { "data-testid": "heal-candidates" }, h("thead", {}, h("tr", {}, ["Candidate", "Confidence", "Why"].map((c) => h("th", { text: c })))),
          h("tbody", {}, cands.slice(0, 4).map((c) => h("tr", { "data-testid": "heal-candidate" }, h("td", {}, h("code", { text: `<${c.el.tagName.toLowerCase()}> ${norm(c.el.textContent) || c.el.getAttribute("type") || ""}` })), h("td", { text: Math.round(c.total * 100) + "%" }), h("td", { text: c.parts.filter((p) => p.got > 0).map((p) => p.name).join(", ") || "nothing matched" })))))),
        sug ? h("p", {}, "A more stable locator for the healed element: ", h("code", { "data-testid": "heal-suggestion", text: sug.expr })) : null,
        ok && sel.value === "v4" ? h("p", { class: "muted", text: "Borderline healing like this one is where silent mistakes happen. Log it and review it." }) : null);
    } }, "Heal this locator");

    root.append(
      stage(h("h2", { text: "Survival matrix" }), h("p", { class: "muted", text: "Each locator is evaluated against five versions of the same checkout card. ✓ one match, ✗ nothing found, ⚠ more than one." }),
        h("div", { class: "tbl-wrap" }, table), h("div", { class: "row", style: { marginTop: "12px" } }, custom, add, addMsg)),
      stage(h("h2", { text: "Toy self-healing engine" }),
        h("p", { class: "muted", text: "The original test used #pay-btn. The healer compares every candidate with the fingerprint it saved, scores it, and either picks the best or refuses." }),
        h("div", { class: "row", style: { marginBottom: "10px" } }, sel, h("label", { for: "heal-threshold" }, "Minimum confidence ", thrOut), thr, run), out),
      stage(h("h2", { text: "What to remember" }), h("ul", { style: { paddingLeft: "20px" } },
        h("li", { text: "Prefer user-facing locators (role, label, test id). They survive most refactors without any healing." }),
        h("li", { text: "Healing hides change. Always log what was healed and review it, or you may pass a test against the wrong element." }),
        h("li", { text: "A green tick does not prove it found the right element: in v5 the position-based XPath quietly matches Cancel." }),
        h("li", { text: "A removed feature must fail the test. A healer that clicks Cancel instead of Pay is worse than a red build." }))));
    let dead = false;
    (async () => {
      for (const k of keys) { const f = frameFor(VARIANTS[k].html); frames.push(f); docs[k] = await loaded(f); if (dead) return; }
      drawMatrix();
    })();
    return () => { dead = true; frames.forEach((f) => f.remove()); };
  },
});

// =============================================================== 2. accessibility snapshot (what agents see)
const SKIP = new Set(["generic", "presentation", "none", "group", "paragraph", "form"]);
function snapshot(el, depth = 0, out = []) {
  for (const c of el.children) {
    if (c.hidden || c.getAttribute("aria-hidden") === "true") continue;
    const role = roleOf(c);
    const pad = "  ".repeat(depth);
    if (role && !SKIP.has(role)) {
      const name = accName(c);
      let line = `${pad}- ${role}${name ? ` "${name}"` : ""}`;
      if (role === "heading") line += ` [level=${c.tagName[1] || c.getAttribute("aria-level") || 2}]`;
      if (role === "checkbox" || role === "radio") line += c.checked ? " [checked]" : "";
      if (role === "button" && c.hasAttribute("aria-pressed")) line += ` [pressed=${c.getAttribute("aria-pressed")}]`;
      const kids = [];
      snapshot(c, depth + 1, kids);
      if (role === "link" && c.getAttribute("href")) kids.unshift(`${pad}  - /url: ${c.getAttribute("href")}`);
      out.push(line + (kids.length ? ":" : ""), ...kids);
    } else snapshot(c, depth, out);
  }
  return out;
}
const flatten = (txt) => txt.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("- ") && !l.startsWith("- /")).map((l) => l.replace(/:$/, ""));
function matches(templateLine, snapLine) {
  const parse = (l) => { const m = /^- (\w+)(?: (?:"([^"]*)"|\/(.+)\/))?(.*)$/.exec(l.trim()); return m ? { role: m[1], name: m[2], re: m[3], rest: m[4] } : null; };
  const t = parse(templateLine), s = parse(snapLine); if (!t || !s || t.role !== s.role) return false;
  if (t.name != null && t.name !== s.name) return false;
  if (t.re != null && !new RegExp(t.re).test(s.name || "")) return false;
  return true;
}

page({
  id: "ai-agent-snapshot", group: "modern", title: "Accessibility snapshots for agents",
  blurb: "AI agents and aria snapshots read the page as roles and names, not pixels. Break a label and watch the snapshot change.",
  tasks: [
    "Compare the sign-in card with its snapshot: which element became which role and name?",
    "Tick “Break accessibility” and explain what an agent or getByRole can no longer find.",
    "Write a template for the card in the checker and make it match.",
    "Make the checker fail by changing one name, then fix it with a regular expression.",
    "Reproduce the same snapshot in your own project with locator.ariaSnapshot().",
  ],
  render(root) {
    const card = h("div", { class: "ml-card", "data-testid": "agent-card" },
      h("h2", { style: { marginTop: 0 }, text: "Sign in" }),
      h("div", { class: "field" }, h("label", { for: "ag-email", text: "Email" }), h("input", { id: "ag-email", type: "email", "data-testid": "ag-email" })),
      h("div", { class: "field" }, h("label", { for: "ag-pw", text: "Password" }), h("input", { id: "ag-pw", type: "password", "data-testid": "ag-pw" })),
      h("label", { class: "check", for: "ag-remember" }, h("input", { id: "ag-remember", type: "checkbox", "data-testid": "ag-remember" }), "Remember me"),
      h("div", { class: "row", style: { marginTop: "10px" } }, h("button", { class: "btn primary", type: "button", "data-testid": "ag-submit" }, "Sign in"), h("a", { href: "/practice/auth", "data-testid": "ag-forgot" }, "Forgot password")));
    const snap = h("pre", { class: "ml-snap", "data-testid": "agent-snapshot", "aria-live": "polite" });
    const broken = h("input", { type: "checkbox", id: "ag-break", "data-testid": "ag-break" });
    const tpl = h("textarea", { rows: 6, "data-testid": "ag-template", "aria-label": "Expected aria snapshot", style: { width: "100%", fontFamily: "var(--mono)" } });
    tpl.value = `- heading "Sign in" [level=2]\n- textbox "Email"\n- button "Sign in"`;
    const verdict = h("div", { role: "status", "aria-live": "polite", "data-testid": "ag-verdict" });
    const draw = () => {
      const email = card.querySelector("[data-testid=ag-email]"), icon = card.querySelector("[data-testid=ag-submit]");
      if (broken.checked) { card.querySelector('label[for="ag-email"]').removeAttribute("for"); email.removeAttribute("id"); icon.textContent = "→"; icon.setAttribute("aria-label", ""); }
      else { card.querySelector('label[for="ag-email"], label:not([for])').setAttribute("for", "ag-email"); email.id = "ag-email"; icon.textContent = "Sign in"; icon.removeAttribute("aria-label"); }
      snap.textContent = snapshot(card).join("\n");
    };
    const check = () => {
      const s = flatten(snap.textContent); let at = 0; const miss = [];
      for (const line of flatten(tpl.value)) { const j = s.findIndex((x, i) => i >= at && matches(line, x)); if (j < 0) miss.push(line); else at = j + 1; }
      verdict.replaceChildren(miss.length ? h("div", { class: "alert bad", "data-testid": "ag-fail" }, "No match. Not found in order: ", h("code", { text: miss.join("  |  ") })) : h("div", { class: "alert ok", "data-testid": "ag-pass", text: "Template matches the snapshot." }));
    };
    broken.addEventListener("change", () => { draw(); check(); });
    tpl.addEventListener("input", check);
    root.append(
      h("div", { class: "ml-grid" }, stage(h("h2", { text: "The page" }), card, h("label", { class: "check", for: "ag-break", style: { marginTop: "10px", display: "flex" } }, broken, "Break accessibility (remove the label link and the button text)")),
        stage(h("h2", { text: "What an agent reads" }), snap)),
      stage(h("h2", { text: "Match checker (simplified)" }), h("p", { class: "muted", text: "Type an expected snapshot. This toy checks that each line appears in order. Real toMatchAriaSnapshot also understands nesting, attributes and children modes." }),
        tpl, h("div", { class: "row", style: { margin: "10px 0" } }, h("button", { class: "btn primary", type: "button", "data-testid": "ag-check", onClick: check }, "Check")), verdict),
      stage(h("h2", { text: "In Playwright" }), pre(`// Read the snapshot of a region as YAML
const snapshot = await page.getByTestId("agent-card").ariaSnapshot();

// Assert it (partial match: omit names or attributes you don't care about)
await expect(page.getByTestId("agent-card")).toMatchAriaSnapshot(\`
  - heading "Sign in" [level=2]
  - textbox "Email"
  - textbox "Password"
  - checkbox "Remember me"
  - button "Sign in"
  - link "Forgot password":
    - /url: /practice/auth
\`);

// Regex names are allowed
await expect(page.getByRole("main")).toMatchAriaSnapshot(\`- heading /Sign \\\\w+/\`);

// Create or refresh snapshots
//   npx playwright test --update-snapshots`, "ref-aria"),
        h("p", { class: "muted", text: "Why it matters for AI: tools that let an agent drive a browser, such as Playwright MCP, describe pages with these role-and-name snapshots. If your app has no accessible names, an agent has the same trouble finding things as getByRole does. Syntax details: playwright.dev/docs/aria-snapshots." })));
    draw(); check();
  },
});

// =============================================================== 3. review an AI-generated test
const GENERATED = [
  `import { test, expect } from "@playwright/test";`,
  ``,
  `test("user can buy a product", async ({ page }) => {`,
  `  await page.goto("http://localhost:3000/practice/shop");`,
  `  await page.waitForTimeout(3000);`,
  `  await page.click("xpath=/html/body/div[2]/div/div[3]/button[1]");`,
  `  await page.fill("#email", "admin@company.com");`,
  `  await page.fill("#password", "Pa$$w0rd-prod");`,
  `  await page.locator(".btn-primary").click({ force: true });`,
  `  const price = await page.$(".price");`,
  `  expect(await price.getAttribute("class")).toContain("price-red");`,
  `  try {`,
  `    await page.getByText("Order placed").click();`,
  `  } catch (e) {}`,
  `  await page.getByRole("button", { name: "Pay" }).click();`,
  `});`,
  ``,
  `test("order appears in history", async ({ page }) => {`,
  `  await page.goto("http://localhost:3000/practice/orders");`,
  `  expect(await page.locator("tr").count()).toBeGreaterThan(0);`,
  `});`,
];
const ISSUES = {
  5: ["Fixed sleep", "waitForTimeout slows the suite and still flakes. Wait for a condition: await expect(locator).toBeVisible()."],
  6: ["Brittle absolute XPath", "Any layout change breaks it. Prefer getByRole or getByTestId."],
  8: ["Hard-coded credential", "Real-looking secrets in test code leak. Use env variables or a fixture."],
  9: ["force: true", "Force skips actionability checks and hides real problems like overlays."],
  10: ["Legacy handle API", "page.$ returns an ElementHandle that does not auto-wait. Use locators."],
  11: ["Asserting on a CSS class", "Styling is not behaviour. Assert what the user sees, e.g. toHaveText."],
  12: ["Swallowed failure", "try/catch with an empty catch turns a failure into a pass."],
  13: ["Clicking a message", "Order placed is feedback to assert, not a control to click. Use expect(...).toBeVisible()."],
  19: ["Test depends on earlier test", "Orders only exist if the first test ran. Create the data in this test or a fixture."],
  20: ["Weak assertion", "count() > 0 passes with any row, and it does not auto-retry. Use toHaveCount or assert the order text."],
};
page({
  id: "ai-test-review", group: "modern", title: "Review an AI-generated test",
  blurb: "AI writes tests fast and with confident mistakes. Click the lines that are wrong, then check your review.",
  tasks: [
    "Click every line you think is a problem, then press Check my review.",
    "Find all 10 issues without using the reveal button.",
    "Rewrite the whole test correctly in your editor and run it against /practice/shop.",
    "Write a short checklist for reviewing AI-generated tests in your team.",
    "Explain which problems a linter could catch and which need a human.",
  ],
  render(root) {
    const flagged = new Set(); const result = h("div", { role: "status", "aria-live": "polite", "data-testid": "rv-result" });
    const rows = GENERATED.map((text, i) => {
      const n = i + 1;
      const b = h("button", { type: "button", class: "rv-line", "data-testid": "line-" + n, "aria-pressed": "false", style: { all: "unset", display: "flex", gap: "12px", width: "100%", boxSizing: "border-box", padding: "1px 10px", cursor: "pointer", font: "500 .82rem/1.7 var(--mono)", whiteSpace: "pre" } }, h("span", { style: { opacity: ".5", width: "22px", textAlign: "right" }, text: String(n) }), h("span", { text: text || " " }));
      b.addEventListener("click", () => { flagged.has(n) ? flagged.delete(n) : flagged.add(n); const on = flagged.has(n); b.setAttribute("aria-pressed", String(on)); b.style.background = on ? "rgba(180,35,24,.35)" : ""; });
      return b;
    });
    const check = () => {
      const real = Object.keys(ISSUES).map(Number); const hit = real.filter((n) => flagged.has(n)); const miss = real.filter((n) => !flagged.has(n)); const wrong = [...flagged].filter((n) => !ISSUES[n]);
      result.replaceChildren(
        h("div", { class: "alert " + (hit.length === real.length && !wrong.length ? "ok" : "info"), "data-testid": "rv-score" }, `Found ${hit.length} of ${real.length} issues · ${wrong.length} false alarm${wrong.length === 1 ? "" : "s"}`),
        miss.length ? h("details", { "data-testid": "rv-missed" }, h("summary", { text: `Missed (${miss.length}): show` }), h("ul", {}, miss.map((n) => h("li", {}, h("b", { text: `Line ${n}: ${ISSUES[n][0]}. ` }), ISSUES[n][1])))) : h("p", { text: "You found them all." }),
        hit.length ? h("details", {}, h("summary", { text: `Found (${hit.length}): why they matter` }), h("ul", {}, hit.map((n) => h("li", {}, h("b", { text: `Line ${n}: ${ISSUES[n][0]}. ` }), ISSUES[n][1])))) : null);
    };
    root.append(stage(h("h2", { text: "Generated test" }), h("p", { class: "muted", text: "Click a line to flag it as a problem." }),
      h("div", { class: "ml-snap", "data-testid": "rv-code", style: { padding: "8px 0" } }, rows),
      h("div", { class: "row", style: { margin: "12px 0" } }, h("button", { class: "btn primary", type: "button", "data-testid": "rv-check", onClick: check }, "Check my review"), h("button", { class: "btn", type: "button", "data-testid": "rv-reset", onClick: () => { flagged.clear(); rows.forEach((b) => { b.setAttribute("aria-pressed", "false"); b.style.background = ""; }); result.replaceChildren(); } }, "Clear")), result));
  },
});
