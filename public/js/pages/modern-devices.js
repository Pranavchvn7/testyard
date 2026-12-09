import { page } from "../registry.js";
import { h, copy, api, sleep } from "../ui.js";

const stage = (...k) => h("div", { class: "stage" }, ...k);
const pre = (text, id) => h("div", { style: { marginBottom: "14px" } }, h("div", { class: "row", style: { justifyContent: "flex-end", marginBottom: "6px" } }, h("button", { class: "btn sm", type: "button", "data-testid": "copy-" + id, onClick: () => copy(text) }, "Copy")), h("pre", { "data-testid": id, text }));

// =============================================================== responsive and devices
const DEVICE_CODE = `import { test, expect, devices } from "@playwright/test";

// Whole file as an iPhone: viewport, user agent, touch, device scale factor
test.use({ ...devices["iPhone 13"] });

test("mobile layout", async ({ page }) => {
  await page.goto("/practice/responsive-lab");
  await expect(page.getByTestId("rl-breakpoint")).toHaveText("mobile");
  await expect(page.getByTestId("rl-touch")).toHaveText("yes");
});

test("custom viewport, locale, timezone, colour scheme", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1024, height: 768 },
    locale: "de-DE", timezoneId: "Europe/Berlin",
    colorScheme: "dark", reducedMotion: "reduce",
    geolocation: { latitude: 52.52, longitude: 13.405 }, permissions: ["geolocation"],
  });
  const page = await context.newPage();
  await page.goto("/practice/responsive-lab");
  await expect(page.getByTestId("rl-scheme")).toHaveText("dark");
  await expect(page.getByTestId("rl-timezone")).toHaveText("Europe/Berlin");
  await page.getByTestId("rl-geo-btn").click();
  await expect(page.getByTestId("rl-geo")).toContainText("52.52");
});

// Change things mid-test
await page.setViewportSize({ width: 390, height: 844 });
await page.emulateMedia({ colorScheme: "light" });`;

const PREVIEW = `<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{font:14px system-ui;margin:0;background:#f5f7fb;color:#0f172a}header{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#4338ca;color:#fff}nav a{color:#fff;margin-left:12px}.menu{display:none;background:none;border:1px solid #fff;color:#fff;border-radius:6px;padding:4px 8px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:14px}.c{background:#fff;border:1px solid #dbe2ee;border-radius:8px;padding:14px;text-align:center}@media(max-width:900px){.grid{grid-template-columns:repeat(2,1fr)}}@media(max-width:560px){nav{display:none}.menu{display:block}.grid{grid-template-columns:1fr}}</style><header><b>Shop</b><nav><a href="#">New</a><a href="#">Sale</a><a href="#">Cart</a></nav><button class="menu" aria-label="Menu">Menu</button></header><div class="grid"><div class="c">Item 1</div><div class="c">Item 2</div><div class="c">Item 3</div><div class="c">Item 4</div></div>`;

page({
  id: "responsive-lab", group: "modern", title: "Responsive and device lab",
  blurb: "Live viewport, touch, pointer, colour-scheme, locale and timezone readouts, plus a device preview with real media queries.",
  tasks: [
    "Resize the browser (or setViewportSize) and assert the breakpoint label: mobile, tablet or desktop.",
    "Run your test with devices['iPhone 13'] and assert touch is yes and hover is no.",
    "Emulate dark mode and reduced motion with emulateMedia and assert the readouts.",
    "Change locale and timezoneId on a new context and assert the readouts.",
    "Grant geolocation, click “Get my location” and assert the coordinates.",
    "In the device preview, switch to Phone and assert the menu button replaces the navigation links.",
  ],
  render(root) {
    const rows = {};
    const row = (id, label) => { const v = h("b", { "data-testid": id, text: "…" }); rows[id] = v; return h("div", { class: "ml-card" }, h("small", { class: "muted", text: label }), h("div", {}, v)); };
    const cards = [row("rl-width", "Viewport width"), row("rl-height", "Viewport height"), row("rl-breakpoint", "Breakpoint"), row("rl-dpr", "Device pixel ratio"), row("rl-orientation", "Orientation"), row("rl-touch", "Touch support"), row("rl-hover", "Hover available"), row("rl-pointer", "Primary pointer"), row("rl-scheme", "Colour scheme"), row("rl-motion", "Reduced motion"), row("rl-locale", "Locale"), row("rl-timezone", "Timezone")];
    const mq = (q) => matchMedia(q).matches;
    const update = () => {
      const w = innerWidth;
      const set = (id, v) => { rows[id].textContent = v; };
      set("rl-width", String(w)); set("rl-height", String(innerHeight));
      set("rl-breakpoint", w < 640 ? "mobile" : w < 1024 ? "tablet" : "desktop");
      set("rl-dpr", String(devicePixelRatio)); set("rl-orientation", mq("(orientation: portrait)") ? "portrait" : "landscape");
      set("rl-touch", navigator.maxTouchPoints > 0 ? "yes" : "no"); set("rl-hover", mq("(hover: hover)") ? "yes" : "no");
      set("rl-pointer", mq("(pointer: coarse)") ? "coarse (touch)" : mq("(pointer: fine)") ? "fine (mouse)" : "none");
      set("rl-scheme", mq("(prefers-color-scheme: dark)") ? "dark" : "light"); set("rl-motion", mq("(prefers-reduced-motion: reduce)") ? "reduce" : "no preference");
      set("rl-locale", navigator.language); set("rl-timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    };
    const queries = ["(prefers-color-scheme: dark)", "(prefers-reduced-motion: reduce)", "(orientation: portrait)", "(hover: hover)"].map((q) => matchMedia(q));
    addEventListener("resize", update); queries.forEach((m) => m.addEventListener("change", update)); update();

    const geoOut = h("p", { role: "status", "aria-live": "polite", "data-testid": "rl-geo", text: "Not requested" });
    const geoBtn = h("button", { class: "btn", type: "button", "data-testid": "rl-geo-btn", onClick: () => {
      if (!navigator.geolocation) { geoOut.textContent = "Geolocation is not available"; return; }
      geoOut.textContent = "Requesting…";
      navigator.geolocation.getCurrentPosition((p) => { geoOut.textContent = `Latitude ${p.coords.latitude.toFixed(3)}, longitude ${p.coords.longitude.toFixed(3)}`; }, (e) => { geoOut.textContent = "Denied or unavailable: " + e.message; }, { timeout: 8000 });
    } }, "Get my location");

    const DEV = { phone: ["Phone (390 px)", 390, 360], tablet: ["Tablet (768 px)", 768, 340], wide: ["Wide (1100 px)", 1100, 300] };
    const frameHost = h("div", { "data-testid": "rl-device-host", style: { overflowX: "auto" } });
    const sel = h("select", { "data-testid": "rl-device", "aria-label": "Preview device", onChange: () => draw() }, Object.entries(DEV).map(([k, v]) => h("option", { value: k, text: v[0] })));
    const draw = () => { const [, w, hgt] = DEV[sel.value]; frameHost.replaceChildren(h("div", { class: "ml-device", style: { width: w + 20 + "px" } }, h("iframe", { title: "Device preview", "data-testid": "rl-preview", srcdoc: PREVIEW, style: { height: hgt + "px" } }))); };
    draw();

    root.append(
      stage(h("h2", { text: "What this browser reports" }), h("div", { class: "ml-grid", "data-testid": "rl-readouts" }, cards), h("div", { class: "row", style: { marginTop: "12px" } }, geoBtn, geoOut)),
      stage(h("h2", { text: "Device preview" }), h("div", { class: "row", style: { marginBottom: "10px" } }, h("label", { for: "rl-device" }, "Device"), sel), frameHost,
        h("p", { class: "muted", text: "The frame has its own width, so its CSS media queries react to the size you pick." })),
      stage(h("h2", { text: "Emulate it in Playwright" }), pre(DEVICE_CODE, "ref-devices")));
    return () => { removeEventListener("resize", update); queries.forEach((m) => m.removeEventListener("change", update)); };
  },
});

// =============================================================== trace viewer practice
const TRACE_CODE = `// playwright.config.ts: record a trace only when it helps
export default defineConfig({
  retries: process.env.CI ? 2 : 0,
  use: { trace: "on-first-retry" },   // or "retain-on-failure", "on", "off"
});

// Run once with a trace, whatever the outcome
//   npx playwright test --trace on

// Open a trace file or an HTML report
//   npx playwright show-trace test-results/<test>/trace.zip
//   npx playwright show-report

// Group steps so the trace reads like a story
test("checkout", async ({ page }) => {
  await test.step("Load catalogue", async () => { await page.goto("/practice/trace-lab"); await page.getByTestId("tr-load").click(); });
  await test.step("Apply coupon", async () => { await page.getByTestId("tr-coupon").click(); });
  await test.step("Place order", async () => { await page.getByRole("button", { name: "Place order" }).click(); });
});

// Trace by hand inside a script
await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
// ... actions ...
await context.tracing.stop({ path: "trace.zip" });`;

page({
  id: "trace-lab", group: "modern", title: "Trace viewer practice",
  blurb: "A three-step checkout that fails in a way you choose: a hidden element, a slow response, a 500 error or a script crash. Find the cause in the trace.",
  tasks: [
    "Run the flow with failure mode “none” and record a trace: open it and find each step.",
    "Pick “Button renamed”, let your test time out and use the trace to see the call log and the DOM snapshot.",
    "Pick “API returns 500” and find the failing request in the Network tab.",
    "Pick “Script crash” and find the uncaught error in the Console tab.",
    "Pick “Slow response” and read the duration of the request, then fix the wait.",
    "Wrap the flow in test.step calls and see how the trace groups them.",
  ],
  render(root) {
    const mode = h("select", { "data-testid": "tr-mode", "aria-label": "Failure mode" }, [["none", "None (everything works)"], ["renamed", "Button renamed after 1 s"], ["api500", "API returns 500 on coupon"], ["crash", "Script crash on order"], ["slow", "Slow response (3 s)"]].map(([v, t]) => h("option", { value: v, text: t })));
    const log = h("ol", { "data-testid": "tr-log", "aria-label": "Run log" });
    const status = h("p", { role: "status", "aria-live": "polite", "data-testid": "tr-status", text: "Press Load catalogue to start." });
    const say = (t, kind = "") => log.append(h("li", { class: kind, "data-testid": "tr-entry", text: t }));
    const slot = h("div", { style: { minHeight: "44px" } });
    let loaded = false, coupon = false;
    const timers = [];
    const orderBtn = (label) => h("button", { class: "btn primary", type: "button", "data-testid": "tr-order", onClick: async () => {
      if (!coupon) { status.textContent = "Apply the coupon first."; return; }
      if (mode.value === "crash") { timers.push(setTimeout(() => { throw new Error("Order widget crashed: cannot read 'total' of undefined"); }, 50)); }
      if (mode.value === "slow") { say("Placing order, waiting for server…"); const r = await api("GET", "/api/delay/3000", undefined, { auth: false }); say(`Server answered in ${r.ms} ms`); }
      status.textContent = "Order placed"; status.dataset.state = "ok"; say("Order placed", "ok");
    } }, label);
    const load = h("button", { class: "btn", type: "button", "data-testid": "tr-load", onClick: async () => {
      say("Loading catalogue…"); const r = await api("GET", "/api/delay/400", undefined, { auth: false });
      loaded = true; say(`Catalogue loaded (${r.status}) in ${r.ms} ms`, "ok"); status.textContent = "Catalogue loaded";
    } }, "1. Load catalogue");
    const cp = h("button", { class: "btn", type: "button", "data-testid": "tr-coupon", onClick: async () => {
      if (!loaded) { status.textContent = "Load the catalogue first."; return; }
      const r = await api("GET", "/api/status/" + (mode.value === "api500" ? 500 : 200), undefined, { auth: false });
      if (r.status >= 500) { say(`Coupon request failed with HTTP ${r.status}`, "bad"); status.textContent = "Coupon service error"; return; }
      coupon = true; say("Coupon applied", "ok"); status.textContent = "Coupon applied";
      slot.replaceChildren(orderBtn("Place order"));
      if (mode.value === "renamed") timers.push(setTimeout(() => slot.replaceChildren(orderBtn("Confirm order")), 1000));
    } }, "2. Apply coupon");
    root.append(
      stage(h("h2", { text: "Checkout flow" }), h("div", { class: "row", style: { marginBottom: "10px" } }, h("label", { for: "tr-mode" }, "Failure mode"), mode),
        h("div", { class: "row" }, load, cp, h("span", { class: "muted", text: "3. Place order appears after the coupon" })), slot, status, log),
      stage(h("h2", { text: "Record and read traces" }), pre(TRACE_CODE, "ref-trace"),
        h("p", { class: "muted", text: "In the trace viewer, use the Actions list on the left, the Before and After snapshots, and the Network, Console and Source tabs." })));
    return () => timers.forEach(clearTimeout);
  },
});

// =============================================================== component targets
page({
  id: "component-lab", group: "modern", title: "Component testing targets",
  blurb: "Rating, tag input, stepper and accordion as isolated widgets with a props panel, so you can test components in isolation like a story.",
  tasks: [
    "Rating: set 4 stars with the keyboard (ArrowRight) and assert aria-checked on the 4th radio.",
    "Rating: switch to read-only and assert that clicking does nothing.",
    "Tag input: add three tags with Enter, remove one with Backspace and assert the list.",
    "Tag input: set the maximum to 2 and assert the limit message on the third tag.",
    "Stepper: assert that it stops at the minimum and maximum and that the buttons disable.",
    "Accordion: assert aria-expanded flips and the panel is hidden when collapsed.",
  ],
  render(root) {
    // ---- rating
    const rateMax = h("input", { type: "number", min: "3", max: "10", value: "5", "aria-label": "Rating max", "data-testid": "cp-rating-max" });
    const rateRO = h("input", { type: "checkbox", id: "cp-rating-ro", "data-testid": "cp-rating-ro" });
    let rating = 0; const ratingHost = h("div", { role: "radiogroup", "aria-label": "Rating", class: "ml-rating", "data-testid": "cp-rating" }); const ratingOut = h("p", { role: "status", "data-testid": "cp-rating-out", text: "Rating: none" });
    const drawRating = () => {
      const max = Math.min(10, Math.max(3, Number(rateMax.value) || 5));
      ratingHost.replaceChildren(...Array.from({ length: max }, (_, i) => {
        const v = i + 1; const b = h("button", { type: "button", role: "radio", "aria-checked": String(rating === v), "aria-label": `${v} star${v > 1 ? "s" : ""}`, tabindex: rating === v || (rating === 0 && v === 1) ? "0" : "-1", class: v <= rating ? "on" : "", text: "★", "data-testid": "cp-star-" + v });
        b.addEventListener("click", () => { if (rateRO.checked) return; rating = v; drawRating(); });
        b.addEventListener("keydown", (e) => { if (rateRO.checked) return; const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0; if (!d) return; e.preventDefault(); rating = Math.min(max, Math.max(1, (rating || 0) + d)); drawRating(); ratingHost.querySelector(`[data-testid=cp-star-${rating}]`).focus(); });
        return b;
      }));
      ratingOut.textContent = rating ? `Rating: ${rating} of ${max}` : "Rating: none";
    };
    rateMax.addEventListener("input", () => { rating = 0; drawRating(); }); drawRating();

    // ---- tags
    const tagMax = h("input", { type: "number", min: "1", max: "10", value: "5", "aria-label": "Maximum tags", "data-testid": "cp-tag-max" });
    let tags = []; const tagList = h("div", { "data-testid": "cp-tags", "aria-label": "Tags", role: "list" }); const tagMsg = h("p", { role: "status", "data-testid": "cp-tag-msg", class: "muted" });
    const tagIn = h("input", { "aria-label": "Add a tag", placeholder: "Type and press Enter", "data-testid": "cp-tag-input" });
    const drawTags = () => tagList.replaceChildren(...tags.map((t) => h("span", { class: "ml-tag", role: "listitem", "data-testid": "cp-tag" }, t, h("button", { type: "button", class: "btn sm ghost", "aria-label": "Remove " + t, onClick: () => { tags = tags.filter((x) => x !== t); drawTags(); } }, "×"))));
    tagIn.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); const v = tagIn.value.trim(); if (!v) return; if (tags.includes(v)) { tagMsg.textContent = `"${v}" already added`; return; } if (tags.length >= Number(tagMax.value)) { tagMsg.textContent = `Limit reached: ${tagMax.value} tags`; return; } tags.push(v); tagIn.value = ""; tagMsg.textContent = ""; drawTags(); }
      else if (e.key === "Backspace" && !tagIn.value && tags.length) { tags.pop(); drawTags(); }
    });

    // ---- stepper
    const stMin = h("input", { type: "number", value: "0", "aria-label": "Stepper min", "data-testid": "cp-step-min" }), stMax = h("input", { type: "number", value: "5", "aria-label": "Stepper max", "data-testid": "cp-step-max" });
    const qty = h("input", { type: "number", value: "1", "aria-label": "Quantity", "data-testid": "cp-qty", role: "spinbutton" });
    const dec = h("button", { type: "button", class: "btn", "aria-label": "Decrease", "data-testid": "cp-dec" }, "−"), inc = h("button", { type: "button", class: "btn", "aria-label": "Increase", "data-testid": "cp-inc" }, "+");
    const clamp = () => { const lo = Number(stMin.value), hi = Number(stMax.value); let v = Number(qty.value) || 0; v = Math.min(hi, Math.max(lo, v)); qty.value = String(v); dec.disabled = v <= lo; inc.disabled = v >= hi; };
    dec.addEventListener("click", () => { qty.value = String(Number(qty.value) - 1); clamp(); }); inc.addEventListener("click", () => { qty.value = String(Number(qty.value) + 1); clamp(); });
    [stMin, stMax, qty].forEach((el) => el.addEventListener("input", clamp)); clamp();

    // ---- accordion
    const acc = ["Shipping", "Returns", "Warranty"].map((t, i) => {
      const panel = h("div", { id: "cp-acc-p" + i, role: "region", "aria-labelledby": "cp-acc-b" + i, hidden: i !== 0, "data-testid": "cp-acc-panel-" + i, text: `${t} details for the sample product.` });
      const b = h("button", { id: "cp-acc-b" + i, type: "button", class: "btn", style: { width: "100%", textAlign: "left" }, "aria-expanded": String(i === 0), "aria-controls": "cp-acc-p" + i, "data-testid": "cp-acc-btn-" + i, onClick: () => { const open = b.getAttribute("aria-expanded") === "true"; b.setAttribute("aria-expanded", String(!open)); panel.hidden = open; } }, t);
      return h("div", { style: { marginBottom: "6px" } }, b, panel);
    });

    const card = (title, props, widget, out) => h("div", { class: "stage" }, h("h2", { text: title }), h("div", { class: "row", style: { marginBottom: "10px" } }, props), widget, out || null);
    root.append(h("div", { class: "ml-grid" },
      card("Rating", [h("label", {}, "Max ", rateMax), h("label", { class: "check", for: "cp-rating-ro" }, rateRO, "Read-only")], ratingHost, ratingOut),
      card("Tag input", [h("label", {}, "Max tags ", tagMax)], h("div", {}, tagIn, tagList), tagMsg),
      card("Stepper", [h("label", {}, "Min ", stMin), h("label", {}, "Max ", stMax)], h("div", { class: "row" }, dec, qty, inc)),
      card("Accordion", [], h("div", { "data-testid": "cp-accordion" }, acc))),
      stage(h("h2", { text: "How to test components" }), h("ul", { style: { paddingLeft: "20px" } },
        h("li", { text: "Test a widget through its roles and names (radio, spinbutton, button with aria-expanded), not through its CSS classes." }),
        h("li", { text: "Drive the props panel first, then assert the outcome. Each widget keeps its own state, so tests do not collide." }),
        h("li", { text: "Playwright’s component testing is still shipped as experimental packages (@playwright/experimental-ct-*). Many teams test components against a Storybook or a small harness page like this one." }))));
    void sleep;
  },
});
