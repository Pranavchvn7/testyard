// End-to-end smoke tests (Playwright library + node:test). Skipped automatically if Playwright is not installed.
// Run: npm i -D playwright && npx playwright install chromium && npm run test:e2e
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { /* not installed */ }
const skip = !chromium && "playwright not installed";

const PORT = 3200 + Math.floor(Math.random() * 500);
const URL = `http://localhost:${PORT}`;
let server, browser, page;

before(async () => {
  if (skip) return;
  server = spawn(process.execPath, ["server.js"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(URL + "/api/health")).ok) break; } catch { /* retry */ } await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.kill(); });

const open = async (hash) => {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  // Content-Security-Policy violations arrive as console errors; the only expected noise is the intentionally broken images.
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) p.errors.push(m.text()); });
  await p.goto(`${URL}/${hash ? "practice/" + hash : ""}`);
  return p;
};
const tid = (p, id) => p.getByTestId(id);

test("every page renders without JavaScript errors", { skip }, async () => {
  const p = await open("");
  const ids = await p.$$eval("#nav a", (as) => as.map((a) => a.getAttribute("href").replace("/practice/", "")));
  assert.ok(ids.length >= 40, "expected 40+ pages, got " + ids.length);
  for (const id of ids) {
    await p.goto(`${URL}/practice/${id}`);
    await p.waitForSelector(`[data-testid="page-${id}"]`);
    await p.waitForTimeout(150);
  }
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test("form validation and success", { skip }, async () => {
  const p = await open("inputs");
  await tid(p, "submit").click();
  assert.match(await p.locator("#err-email").textContent(), /valid email/);
  await p.fill("#firstName", "Asha"); await p.fill("#email", "a@b.co"); await p.fill("#phone", "1234567890");
  await p.fill("#password", "Password1"); await p.fill("#age", "30");
  await tid(p, "gender-female").check(); await tid(p, "country").selectOption("Canada");
  await tid(p, "submit").click();
  await tid(p, "form-success").waitFor();
  assert.match(await tid(p, "result").textContent(), /"firstName": "Asha"/);
  await p.context().close();
});

test("drag and drop, sortable list", { skip }, async () => {
  const p = await open("dragdrop");
  await tid(p, "drag-me").dragTo(tid(p, "drop-zone"));
  assert.match(await tid(p, "drop-zone").getAttribute("class"), /filled/);
  await tid(p, "sort-gamma").dragTo(tid(p, "sort-alpha"));
  assert.match(await tid(p, "sort-order").textContent(), /^Order: Gamma/);
  await p.context().close();
});

test("dynamic loading waits for the element", { skip }, async () => {
  const p = await open("dynamic-loading");
  await tid(p, "start-rendered").click();
  await tid(p, "finish-rendered").waitFor({ timeout: 6000 });
  assert.equal(await tid(p, "finish-rendered").textContent(), "Hello World!");
  await p.context().close();
});

test("data grid sorts, filters and paginates", { skip }, async () => {
  const p = await open("table-grid");
  assert.equal(await tid(p, "grid-row").count(), 10);
  await tid(p, "sort-score").click(); await tid(p, "sort-score").click();
  const scores = await p.$$eval("[data-testid=grid-row] td:nth-child(6)", (t) => t.map((x) => +x.textContent));
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  await tid(p, "grid-dept").selectOption("QA");
  const depts = await p.$$eval("[data-testid=grid-row] td:nth-child(4)", (t) => [...new Set(t.map((x) => x.textContent))]);
  assert.deepEqual(depts, ["QA"]);
  await p.context().close();
});

test("login, notes CRUD through the real API", { skip }, async () => {
  const p = await open("auth");
  await tid(p, "login-email").fill("practice@testyard.dev");
  await tid(p, "login-password").fill("SecretPass1!");
  await tid(p, "login-submit").click();
  assert.equal(await tid(p, "profile-name").textContent(), "Practice User");
  await p.goto(`${URL}/practice/notes`);
  await tid(p, "note-add").click();
  await tid(p, "msg-error").waitFor();
  assert.match(await tid(p, "note-msg").textContent(), /Validation failed/);
  await tid(p, "note-title").fill("Write more tests"); await tid(p, "note-desc").fill("cover shop");
  await tid(p, "note-add").click();
  await tid(p, "note-card").waitFor();
  await tid(p, "note-done").check();
  await p.waitForFunction(() => document.querySelector("[data-testid=note-title-text]")?.style.textDecoration.includes("line-through"));
  await tid(p, "note-delete").click();
  await tid(p, "note-empty").waitFor();
  await p.context().close();
});

test("shop: free shipping over $75 and order creation", { skip }, async () => {
  const p = await open("shop");
  await tid(p, "product-card").first().waitFor();
  await tid(p, "shop-category").selectOption("Electronics");
  await p.waitForFunction(() => document.querySelectorAll("[data-testid=product-card]").length > 0);
  await tid(p, "add-to-cart").first().click();     // Mechanical Keyboard 89.99
  assert.equal(await tid(p, "shipping").textContent(), "FREE");
  await tid(p, "checkout").click();
  await tid(p, "co-name").fill("Jane Tester"); await tid(p, "co-email").fill("jane@example.test"); await tid(p, "co-address").fill("1 Test Street");
  await tid(p, "place-order").click();
  const id = await tid(p, "order-id").textContent();
  assert.match(id, /^\d{4}$/);
  await p.context().close();
});

test("flight wizard validates and completes", { skip }, async () => {
  const p = await open("flights");
  await tid(p, "from").selectOption("Delhi (DEL)"); await tid(p, "to").selectOption("Delhi (DEL)");
  await tid(p, "depart").fill("2030-01-15");
  await tid(p, "search").click();
  assert.match(await tid(p, "search-error").textContent(), /must differ/);
  await tid(p, "to").selectOption("London (LHR)"); await tid(p, "search").click();
  await tid(p, "select-flight").first().click();
  await tid(p, "pax-name-1").fill("Asha Verma"); await tid(p, "pax-email-1").fill("asha@example.test");
  await tid(p, "to-payment").click();
  await tid(p, "card").fill("4242 4242 4242 4242"); await tid(p, "exp").fill("12/30"); await tid(p, "cvc").fill("123");
  await tid(p, "pay").click();
  assert.match(await tid(p, "booking-ref").textContent(), /^TY-[A-Z0-9]{6}$/);
  await p.context().close();
});

test("shadow DOM, iframe and dialogs", { skip }, async () => {
  let p = await open("shadow");
  await p.locator("ty-card[data-testid=shadow-host] input").fill("hello");
  await p.locator("ty-card[data-testid=shadow-host] button").click();
  assert.equal(await p.locator("ty-card[data-testid=shadow-host] #shadow-out").textContent(), "Result: hello");
  p = await open("frames");
  const deep = p.frameLocator("iframe[name=outer-frame]").frameLocator("iframe[name=inner-frame]");
  await deep.locator("#deep-btn").click();
  assert.equal(await deep.locator("#deep-btn").textContent(), "Deep click ✔");
  p = await open("dialogs");
  p.once("dialog", (d) => d.accept("Sam"));
  await tid(p, "js-prompt").click();
  assert.match(await tid(p, "dialog-out").textContent(), /Hello, Sam/);
  await p.context().close();
});

test("browser state: reload preserves practice values but a fresh context does not", { skip }, async () => {
  const original = await open("browser-state");
  let fresh;
  try {
    const key = "practice-marker", value = "fictional-test-value";
    await tid(original, "kv-key").fill(key);
    await tid(original, "kv-value").fill(value);
    await tid(original, "set-cookie").click();
    await tid(original, "set-ls").click();
    assert.match(await tid(original, "cookie-out").textContent(), /practice-marker=fictional-test-value/);
    assert.match(await tid(original, "ls-out").textContent(), /fictional-test-value/);
    await original.reload();
    assert.match(await tid(original, "cookie-out").textContent(), /practice-marker=fictional-test-value/);
    assert.match(await tid(original, "ls-out").textContent(), /fictional-test-value/);
    fresh = await open("browser-state");
    assert.doesNotMatch(await tid(fresh, "cookie-out").textContent(), /practice-marker/);
    assert.doesNotMatch(await tid(fresh, "ls-out").textContent(), /practice-marker/);
    const link = tid(fresh, "fresh-browser-example");
    assert.equal(await link.getAttribute("href"), "https://cloudbrowser.tv/browser-sandbox");
    assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
    assert.equal(await link.isVisible(), true);
  } finally {
    await fresh?.context().close();
    await original.context().close();
  }
});

test("old selector tester URL redirects to the Locator Lab sandbox", { skip }, async () => {
  const res = await fetch(URL + "/practice/selector-tester", { redirect: "manual" });
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("location"), "/practice/locators?tab=sandbox");
});

test("Locator Lab detects locator kinds and verifies a solution", { skip }, async () => {
  const p = await open("locators");
  assert.ok((await p.locator("[data-testid^=lab-scenario-]").count()) >= 80, "expected 80+ scenarios");
  const kindOf = async (loc, re) => { await tid(p, "lab-locator").fill(loc); await p.waitForFunction(([r]) => new RegExp(r, "i").test(document.querySelector("[data-testid=lab-kind-label]").textContent), [re.source], { timeout: 3000 }); };
  await kindOf("page.getByRole('button', { name: 'Sign in' })", /Playwright/);
  await kindOf("//button", /xpath/);
  await kindOf("//td/following-sibling::td", /axes/);
  await kindOf("button.btn", /css/);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test("Locator Lab sandbox evaluates CSS, XPath and Playwright locators on pasted HTML", { skip }, async () => {
  const p = await open("locators?tab=sandbox");
  await tid(p, "lab-html").fill('<ul><li class="item">Apple</li><li class="item sale">Banana</li><li class="item">Cherry</li></ul>');
  const expectCount = async (loc, n) => {
    await tid(p, "lab-locator").fill(loc);
    await p.waitForFunction(([want]) => new RegExp("^\\s*" + want + "\\b").test(document.querySelector("[data-testid=lab-result]").textContent), [n], { timeout: 4000 });
  };
  await expectCount("li.item", "3");
  await expectCount("//li[contains(@class,'sale')]", "1");
  await expectCount("page.getByRole('listitem').filter({ hasText: 'an' })", "1");
  await expectCount("page.getByText('a', { exact: true })", "0");
  await p.context().close();
});

test("cheat sheet filters entries and the pipeline builder generates YAML", { skip }, async () => {
  let p = await open("locator-cheatsheet");
  await tid(p, "cs-tab-xpath").click();
  await tid(p, "cs-filter").fill("following-sibling");
  assert.match(await tid(p, "cs-count").textContent(), /^[1-9]/);
  await p.context().close();
  p = await open("cicd-builder");
  await tid(p, "pb-shard").check();
  const out = await tid(p, "pb-output").textContent();
  assert.match(out, /matrix:/); assert.match(out, /--shard=\$\{\{ matrix\.shard \}\}\/3/);
  await tid(p, "pb-provider").selectOption("GitLab CI");
  assert.match(await tid(p, "pb-output").textContent(), /parallel: 3/);
  await p.context().close();
});

test("dynamic and flaky labs: lazy list, polling job and type-ahead", { skip }, async () => {
  let p = await open("dynamic-lazy");
  await tid(p, "load-more").click();
  await p.waitForFunction(() => document.querySelector("[data-testid=more-count]").textContent === "Loaded 6 items");
  await p.context().close();
  p = await open("dynamic-progress");
  await tid(p, "job-duration").selectOption("2000");
  await tid(p, "job-start").click();
  await p.waitForFunction(() => document.querySelector("[data-testid=job-bar]").getAttribute("aria-valuenow") === "100", null, { timeout: 8000 });
  assert.match(await tid(p, "job-status").textContent(), /finished/);
  await p.context().close();
  p = await open("dynamic-autocomplete");
  await tid(p, "ac-input").pressSequentially("play", { delay: 50 });
  await p.getByRole("option", { name: "playwright" }).waitFor();
  await p.context().close();
});

test("home page guides users: finder, learning paths and quick start", { skip }, async () => {
  const p = await open("");
  await tid(p, "home-search").fill("iframe");
  await tid(p, "home-hit").first().waitFor();
  assert.ok((await tid(p, "home-hit").count()) > 0);
  await tid(p, "chip-flaky").click();
  assert.equal(await tid(p, "home-search").inputValue(), "flaky");
  await tid(p, "path-tab-playwright").click();
  assert.equal(await tid(p, "path-step-playwright-assertions").count(), 1);
  await tid(p, "qs-tab-selenium").click();
  assert.match(await tid(p, "qs-code").textContent(), /selenium/);
  await tid(p, "path-next").click();
  await p.waitForURL(/\/practice\/locators/);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test("both colour themes keep text readable", { skip }, async () => {
  for (const scheme of ["light", "dark"]) {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const p = await ctx.newPage();
    await p.goto(URL + "/practice/inputs");
    const ratio = await p.evaluate(() => {
      const lum = (c) => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const text = lum(getComputedStyle(document.querySelector("main p")).color), bg = lum(getComputedStyle(document.body).backgroundColor);
      const [a, b] = text > bg ? [text, bg] : [bg, text];
      return (a + 0.05) / (b + 0.05);
    });
    assert.ok(ratio >= 4.5, `${scheme} theme paragraph contrast ${ratio.toFixed(2)}`);
    await ctx.close();
  }
});

test("file upload shows a confirmation after the upload is clicked", { skip }, async () => {
  const p = await open("files");
  await p.getByTestId("upload-send").click();
  assert.equal(await p.getByTestId("upload-confirmation").getByTestId("upload-success").count(), 0);
  await p.getByTestId("file-input").setInputFiles([{ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }, { name: "data.csv", mimeType: "text/csv", buffer: Buffer.from("a,b") }]);
  await p.getByTestId("upload-send").click();
  await p.getByTestId("upload-success").waitFor();
  assert.match(await p.getByTestId("upload-success-title").textContent(), /Upload successful: 2 files uploaded/);
  assert.deepEqual(await p.getByTestId("uploaded-item").allTextContents(), ["notes.txt (5 bytes)", "data.csv (3 bytes)"]);
  assert.equal(await p.getByTestId("file-item").count(), 0);
  await p.context().close();
});

test("fixtures page: scope simulator and todo app", { skip }, async () => {
  const p = await open("playwright-fixtures");
  await p.getByTestId("fx-tab-scopes").click();
  const run = async () => { await p.getByTestId("sim-run").click(); await p.waitForFunction(() => /^Done:/.test(document.querySelector('[data-testid="sim-status"]').textContent), null, { timeout: 15000 }); };
  await p.getByTestId("sim-workers").selectOption("2");
  await run();
  assert.equal(await p.getByTestId("count-db-setups").textContent(), "2");
  assert.equal(await p.getByTestId("count-db-teardowns").textContent(), "2");
  assert.equal(await p.getByTestId("count-test-setups").textContent(), "6");
  await p.getByTestId("sim-scope").selectOption("test");
  await run();
  assert.equal(await p.getByTestId("count-db-setups").textContent(), "6");
  await p.getByTestId("sim-scope").selectOption("worker");
  await p.getByTestId("sim-parallel").uncheck();
  await run();
  assert.equal(await p.getByTestId("count-db-setups").textContent(), "1");
  assert.equal(await p.getByTestId("sim-log-w2").count(), 0);
  await p.getByTestId("sim-parallel").check();
  await p.getByTestId("sim-fail3").check();
  await run();
  assert.equal(await p.getByTestId("count-workers-started").textContent(), "3");
  await p.getByTestId("fx-tab-pom-fixtures").click();
  await p.getByTestId("todo-input").fill("Write fixtures");
  await p.getByTestId("todo-add").click();
  await p.getByTestId("todo-input").fill("Review PR");
  await p.getByTestId("todo-input").press("Enter");
  assert.equal(await p.getByTestId("todo-item").count(), 2);
  await p.getByTestId("todo-item").filter({ hasText: "Write fixtures" }).getByTestId("todo-check").check();
  assert.equal(await p.getByTestId("todo-count").textContent(), "1 item left");
  await p.getByTestId("todo-input").fill("review pr");
  await p.getByTestId("todo-add").click();
  assert.equal(await p.getByTestId("todo-error").textContent(), "That todo already exists");
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test("command palette opens with Ctrl+K and navigates", { skip }, async () => {
  const p = await open("");
  await p.keyboard.press("Control+k");
  await p.getByTestId("palette").waitFor();
  await p.getByTestId("palette-input").fill("fixtures");
  assert.match(await p.getByTestId("palette-item").first().textContent(), /Fixtures/);
  await p.keyboard.press("Enter");
  await p.waitForURL("**/practice/playwright-fixtures");
  assert.equal(await p.getByTestId("palette").count(), 0);
  await p.keyboard.press("Control+k"); await p.getByTestId("palette").waitFor(); await p.keyboard.press("Escape");
  assert.equal(await p.getByTestId("palette").count(), 0);
  await p.context().close();
});

test("bookmarks, notes, practice marks and progress page", { skip }, async () => {
  const p = await open("inputs");
  await p.getByTestId("bookmark-btn").click();
  assert.equal(await p.getByTestId("bookmark-btn").getAttribute("aria-pressed"), "true");
  await p.getByTestId("notes-panel").locator("summary").click();
  await p.getByTestId("page-notes").fill("use getByLabel here");
  await p.getByTestId("notes-status").getByText("Saved").waitFor();
  await p.getByTestId("mark-done").click();
  assert.ok(await p.getByTestId("page-next").count() === 1);
  await p.goto(URL + "/practice/progress");
  assert.equal(await p.getByTestId("pg-bookmark").count(), 1);
  assert.match(await p.getByTestId("pg-note").locator("xpath=following-sibling::p").textContent(), /getByLabel/);
  assert.equal(await p.getByTestId("badge-first-step").getAttribute("data-earned"), "true");
  assert.equal(await p.getByTestId("badge-note-taker").getAttribute("data-earned"), "true");
  assert.match(await p.getByTestId("pg-practiced").textContent(), /^1 \//);
  assert.equal(await p.getByTestId("pg-streak").textContent(), "1");
  assert.ok(JSON.parse(await p.evaluate(() => localStorage.getItem("ty.done"))).includes("inputs"));
  await p.context().close();
});

test("challenge mode: solve, score, hints and keyboard-only", { skip }, async () => {
  const p = await open("challenges");
  assert.equal(await p.getByTestId("challenge-result").getAttribute("data-state"), "pending");
  const want = (await p.getByTestId("chal-prompt").textContent()).replace("Select: ", "");
  await p.getByTestId("chal-country").selectOption({ label: "Sweden" });
  await p.getByTestId("chal-confirm").click();
  if (want !== "Sweden") assert.equal(await p.getByTestId("challenge-result").getAttribute("data-state"), "pending");
  await p.getByTestId("chal-country").selectOption({ label: want });
  await p.getByTestId("chal-confirm").click();
  assert.match(await p.getByTestId("challenge-result").textContent(), /PASS: 10 points/);
  // second challenge, one hint costs 20%
  await p.getByTestId("chal-nav-primes").click();
  await p.getByTestId("chal-hint-btn").click();
  assert.equal(await p.getByTestId("chal-hint").count(), 1);
  for (const n of [2, 3, 5, 7]) await p.getByLabel(`Number ${n}`).check();
  await p.getByTestId("chal-check").click();
  assert.match(await p.getByTestId("challenge-result").textContent(), /PASS: 8 points/);
  assert.equal(await p.getByTestId("chal-score").textContent(), "18");
  // toast race solved by script
  await p.getByTestId("chal-nav-toast-race").click();
  await p.getByTestId("chal-start").click();
  const code = (await p.getByTestId("chal-toast").textContent()).replace("Code: ", "");
  await p.getByTestId("chal-code-input").fill(code); await p.getByTestId("chal-code-submit").click();
  assert.match(await p.getByTestId("challenge-result").textContent(), /PASS: 30 points/);
  // keyboard only: a mouse click must not count, Tab + Enter must
  await p.getByTestId("chal-nav-keyboard-only").click();
  await p.getByTestId("chal-activate").click();
  assert.equal(await p.getByTestId("challenge-result").getAttribute("data-state"), "pending");
  await p.getByTestId("chal-reset").click();
  await p.getByTestId("chal-before").focus();
  for (let i = 0; i < 3; i++) await p.keyboard.press("Tab");
  await p.keyboard.press("Enter");
  assert.match(await p.getByTestId("challenge-result").textContent(), /PASS/);
  // scores persist and show on the progress page
  await p.goto(URL + "/practice/progress");
  assert.match(await p.getByTestId("pg-solved").textContent(), /^4 \/ 12/);
  assert.equal(await p.getByTestId("badge-challenger").getAttribute("data-earned"), "true");
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test("modern labs: self-healing, aria snapshot and test review", { skip }, async () => {
  const p = await open("ai-self-healing");
  await p.waitForFunction(() => document.querySelectorAll("[data-testid^=cell-]").length >= 35, null, { timeout: 15000 });
  const cell = (i, v) => p.getByTestId(`cell-${i}-${v}`).getAttribute("data-result");
  assert.deepEqual([await cell(0, "v1"), await cell(0, "v2")], ["ok", "bad"]);      // css id
  assert.deepEqual([await cell(4, "v2"), await cell(4, "v3"), await cell(4, "v4")], ["ok", "bad", "ok"]); // role + name
  assert.deepEqual([await cell(5, "v3"), await cell(5, "v4")], ["ok", "bad"]);      // test id
  assert.deepEqual([await cell(6, "v3"), await cell(6, "v5")], ["ok", "bad"]);      // flexible role
  await p.getByTestId("heal-custom-input").fill("page.getByRole('button', { name: /pay|purchase/i })");
  await p.getByTestId("heal-add").click();
  assert.equal(await p.getByTestId("cell-7-v4").getAttribute("data-result"), "ok");
  await p.getByTestId("heal-variant").selectOption("v2"); await p.getByTestId("heal-run").click();
  assert.equal(await p.getByTestId("heal-result").getAttribute("data-healed"), "true");
  await p.getByTestId("heal-variant").selectOption("v5"); await p.getByTestId("heal-run").click();
  assert.equal(await p.getByTestId("heal-result").getAttribute("data-healed"), "false");

  await p.goto(URL + "/practice/ai-agent-snapshot");
  assert.match(await p.getByTestId("agent-snapshot").textContent(), /- button "Sign in"/);
  assert.equal(await p.getByTestId("ag-pass").count(), 1);
  await p.getByTestId("ag-break").check();
  assert.doesNotMatch(await p.getByTestId("agent-snapshot").textContent(), /textbox "Email"/);
  assert.equal(await p.getByTestId("ag-fail").count(), 1);
  await p.getByTestId("ag-break").uncheck();
  assert.equal(await p.getByTestId("ag-pass").count(), 1);

  await p.goto(URL + "/practice/ai-test-review");
  for (const n of [5, 6, 8, 9]) await p.getByTestId("line-" + n).click();
  await p.getByTestId("line-1").click();
  await p.getByTestId("rv-check").click();
  assert.match(await p.getByTestId("rv-score").textContent(), /Found 4 of 10 issues · 1 false alarm/);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test("modern labs: accessibility, visual, responsive, trace and components", { skip }, async () => {
  const p = await open("a11y-lab");
  await p.getByTestId("a11y-inspect").click();
  const bad = await p.getByTestId("a11y-name").allTextContents();
  assert.ok(bad.filter((t) => t === "(no accessible name)").length >= 2, "broken form should expose unnamed controls");
  await p.getByTestId("a11y-fixed").check(); await p.getByTestId("a11y-inspect").click();
  assert.equal((await p.getByTestId("a11y-name").allTextContents()).filter((t) => t === "(no accessible name)").length, 0);
  assert.equal(await p.getByRole("button", { name: "Search" }).count(), 1);
  await p.getByTestId("a11y-tab-keyboard-and-focus").click();
  await p.getByTestId("kb-open").focus(); await p.keyboard.press("Enter");
  await p.getByRole("dialog").waitFor(); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
  assert.equal(await p.evaluate(() => document.activeElement.dataset.testid), "kb-close");
  await p.keyboard.press("Escape");
  assert.equal(await p.getByRole("dialog").count(), 0);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.testid), "kb-open");
  await p.getByTestId("a11y-tab-contrast-and-content").click();
  await p.getByTestId("cc-fg").fill("#ffffff"); await p.getByTestId("cc-bg").fill("#ffffff");
  assert.match(await p.getByTestId("cc-result").textContent(), /Ratio 1\.00:1 · normal text fails/);

  await p.goto(URL + "/practice/visual-lab");
  const style0 = await p.getByTestId("vr-card").getAttribute("style");
  await p.getByTestId("vr-variant").selectOption("B");
  assert.notEqual(await p.getByTestId("vr-card").getAttribute("style"), style0);
  await p.getByTestId("vr-opt-clock").check(); await p.getByTestId("vr-opt-freeze").check();
  assert.equal(await p.getByTestId("vr-clock").textContent(), "12:00:00 PM");

  await p.goto(URL + "/practice/responsive-lab");
  assert.equal(await p.getByTestId("rl-breakpoint").textContent(), "desktop");
  await p.setViewportSize({ width: 500, height: 800 });
  await p.waitForFunction(() => document.querySelector("[data-testid=rl-breakpoint]").textContent === "mobile");
  assert.equal(await p.getByTestId("rl-width").textContent(), "500");
  await p.getByTestId("rl-device").selectOption("phone");
  assert.equal(await p.getByTestId("rl-preview").getAttribute("srcdoc") !== null, true);
  assert.equal(await p.frameLocator("[data-testid=rl-preview]").getByRole("button", { name: "Menu" }).isVisible(), true);

  await p.goto(URL + "/practice/trace-lab");
  await p.getByTestId("tr-mode").selectOption("api500");
  await p.getByTestId("tr-load").click(); await p.getByTestId("tr-status").getByText("Catalogue loaded").waitFor();
  await p.getByTestId("tr-coupon").click();
  await p.getByTestId("tr-status").getByText("Coupon service error").waitFor();
  await p.getByTestId("tr-mode").selectOption("none"); await p.getByTestId("tr-coupon").click();
  await p.getByTestId("tr-order").click();
  assert.equal(await p.getByTestId("tr-status").textContent(), "Order placed");

  await p.goto(URL + "/practice/component-lab");
  await p.getByTestId("cp-star-1").focus(); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");
  assert.equal(await p.getByTestId("cp-star-3").getAttribute("aria-checked"), "true");
  await p.getByTestId("cp-tag-max").fill("2");
  for (const t of ["a", "b", "c"]) { await p.getByTestId("cp-tag-input").fill(t); await p.getByTestId("cp-tag-input").press("Enter"); }
  assert.equal(await p.getByTestId("cp-tag").count(), 2);
  assert.match(await p.getByTestId("cp-tag-msg").textContent(), /Limit reached: 2/);
  await p.getByTestId("cp-tag-input").fill(""); await p.getByTestId("cp-tag-input").press("Backspace");
  assert.equal(await p.getByTestId("cp-tag").count(), 1);
  await p.getByTestId("cp-step-max").fill("2"); await p.getByTestId("cp-inc").click();
  assert.equal(await p.getByTestId("cp-qty").inputValue(), "2");
  assert.equal(await p.getByTestId("cp-inc").isDisabled(), true);
  await p.getByTestId("cp-acc-btn-1").click();
  assert.equal(await p.getByTestId("cp-acc-btn-1").getAttribute("aria-expanded"), "true");
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test("API console sends a request", { skip }, async () => {
  const p = await open("api-console");
  await tid(p, "c-url").fill("/api/status/418");
  await tid(p, "c-send").click();
  await p.waitForFunction(() => document.querySelector("[data-testid=c-status]")?.textContent.startsWith("418"));
  await p.context().close();
});
