import { page } from "../registry.js";
import { h, copy } from "../ui.js";
import { accName, roleOf, norm } from "../locator-engine.js";

const stage = (...k) => h("div", { class: "stage" }, ...k);
const pre = (text, id) => h("div", { style: { marginBottom: "14px" } }, h("div", { class: "row", style: { justifyContent: "flex-end", marginBottom: "6px" } }, h("button", { class: "btn sm", type: "button", "data-testid": "copy-" + id, onClick: () => copy(text) }, "Copy")), h("pre", { "data-testid": id, text }));
const tabsOf = (names, active, onPick, prefix) => h("div", { class: "tabs" }, h("div", { role: "tablist" }, names.map((n) => h("button", { role: "tab", type: "button", "aria-selected": String(n === active), "data-testid": prefix + n.toLowerCase().replace(/\W+/g, "-"), onClick: () => onPick(n) }, n))));

// ---- WCAG contrast
const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// =============================================================== accessibility lab
const AXE = `import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("forms region has no WCAG A/AA violations", async ({ page }) => {
  await page.goto("/practice/a11y-lab");
  await page.getByTestId("a11y-fixed").check();      // the fixed version
  const results = await new AxeBuilder({ page })
    .include('[data-testid="a11y-stage"]')
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

// Automated tools find roughly a third of issues: keep keyboard and screen-reader checks too.
test("keyboard: open and close the dialog", async ({ page }) => {
  await page.goto("/practice/a11y-lab?tab=keyboard");
  await page.getByTestId("a11y-fixed").check();
  await page.getByTestId("kb-open").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByTestId("kb-open")).toBeFocused();
});`;

const TABS = ["Forms and labels", "Keyboard and focus", "Contrast and content"];
const DEFECTS = {
  "Forms and labels": [["Email input has only a placeholder", "Placeholders disappear and are not reliable names. Add a <label>."], ["Icon-only button has no name", "Screen readers say just “button”. Add aria-label or visible text."], ["Image without alt text", "Add alt text, or alt=\"\" if it is decorative."], ["Error is not announced", "Use role=\"alert\" and aria-describedby on the input."], ["Required shown by colour only", "Add text or the required attribute, not just a red border."]],
  "Keyboard and focus": [["A div acts as a button", "It cannot be reached with Tab. Use a real <button>."], ["Focus outline removed", "Keyboard users cannot see where they are. Keep a visible focus style."], ["Dialog does not trap focus", "Tab escapes behind the dialog. Move focus in and loop it."], ["Escape does not close the dialog", "Support Escape and return focus to the opener."]],
  "Contrast and content": [["Grey text on white fails contrast", "Aim for at least 4.5:1 for body text (WCAG AA)."], ["Heading levels skip from h1 to h4", "Do not skip levels: it breaks heading navigation."], ["“Click here” link text", "Link text should make sense out of context."]],
};

page({
  id: "a11y-lab", group: "modern", title: "Accessibility lab",
  blurb: "Pages with real accessibility defects, a fixed twin of each, an accessible-name inspector and a contrast calculator.",
  tasks: [
    "Run axe against the broken version and count the violations, then switch to Fixed and re-run.",
    "Use the inspector to find every control with no accessible name.",
    "Try getByRole('button', { name: 'Search' }) on both versions and explain the difference.",
    "Open the dialog with the keyboard only and verify focus moves in, loops and returns.",
    "Find two colour pairs that pass AA for normal text and one that passes only for large text.",
    "Reveal the defect list and check which ones axe cannot detect.",
  ],
  render(root) {
    const qs = new URLSearchParams(location.search).get("tab");
    let tab = TABS.find((t) => t.toLowerCase().startsWith((qs || "").toLowerCase()) && qs) || TABS[0];
    const fixed = h("input", { type: "checkbox", id: "a11y-fixed", "data-testid": "a11y-fixed" });
    const reveal = h("input", { type: "checkbox", id: "a11y-reveal", "data-testid": "a11y-reveal" });
    const tabsHost = h("div"), body = h("div", { "data-testid": "a11y-stage" }), defects = h("div", { "data-testid": "a11y-defects" }), insp = h("div", { "data-testid": "a11y-inspector" });
    const timers = [];

    const forms = () => {
      const ok = fixed.checked; const msg = h("div", { "data-testid": "f-error", style: { color: "var(--bad)", display: "none", marginTop: "6px" } }, "Enter a valid email address.");
      if (ok) { msg.setAttribute("role", "alert"); msg.id = "f-err"; }
      const email = h("input", { type: "email", "data-testid": "f-email", placeholder: "Email", style: ok ? {} : { borderColor: "var(--bad)" }, ...(ok ? { id: "f-email", required: true, "aria-describedby": "f-err" } : {}) });
      const submit = h("button", { class: "btn primary", type: "button", "data-testid": "f-submit", onClick: () => { msg.style.display = email.value.includes("@") ? "none" : "block"; } }, "Subscribe");
      const search = h("button", { class: "btn", type: "button", "data-testid": "f-search", ...(ok ? { "aria-label": "Search" } : {}) }, h("span", { "aria-hidden": "true", text: "🔍" }));
      const img = h("img", { "data-testid": "f-img", width: 120, height: 60, src: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="#4338ca"/><text x="60" y="36" fill="#fff" font-size="16" text-anchor="middle">TestYard</text></svg>'), ...(ok ? { alt: "TestYard logo" } : {}) });
      return h("div", {}, h("div", { class: "field" }, ok ? h("label", { for: "f-email", text: "Email (required)" }) : null, email, msg), h("div", { class: "row" }, submit, search, img));
    };
    const keyboard = () => {
      const ok = fixed.checked; let opener = null, closeNow = null;
      const dlgHost = h("div");
      const openDialog = () => {
        const close = () => { closeNow = null; dlgHost.replaceChildren(); document.removeEventListener("keydown", onKey, true); if (ok) opener?.focus(); };
        const first = h("button", { class: "btn", type: "button", "data-testid": "kb-first", onClick: () => {} }, "First action");
        const last = h("button", { class: "btn", type: "button", "data-testid": "kb-close", onClick: close }, "Close");
        const onKey = (e) => {
          if (!ok) return;
          if (e.key === "Escape") { e.preventDefault(); close(); }
          if (e.key === "Tab") { const items = [first, last]; const i = items.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); first.focus(); } else if (i < 0) { e.preventDefault(); first.focus(); } }
        };
        document.addEventListener("keydown", onKey, true); closeNow = () => { dlgHost.replaceChildren(); document.removeEventListener("keydown", onKey, true); };
        const dlg = h("div", { class: "ml-card", "data-testid": "kb-dialog", style: { marginTop: "10px" }, ...(ok ? { role: "dialog", "aria-modal": "true", "aria-label": "Example dialog" } : {}) }, h("p", { text: "Example dialog" }), h("div", { class: "row" }, first, last));
        dlgHost.replaceChildren(dlg); if (ok) first.focus();
      };
      const open = h("button", { class: "btn primary", type: "button", "data-testid": "kb-open", onClick: (e) => { opener = e.currentTarget; openDialog(); } }, "Open dialog");
      timers.push(() => closeNow?.());
      const style = ok ? {} : { outline: "none" };
      const fake = ok ? h("button", { class: "btn", type: "button", "data-testid": "kb-action", onClick: () => { out.textContent = "Action ran"; } }, "Run action")
        : h("div", { class: "btn", "data-testid": "kb-action", style: { display: "inline-block", cursor: "pointer", ...style }, onClick: () => { out.textContent = "Action ran"; } }, "Run action");
      const out = h("p", { role: "status", "data-testid": "kb-out", text: "" });
      const css = h("style", { text: ok ? "" : "[data-testid=a11y-stage] button:focus, [data-testid=a11y-stage] button:focus-visible { outline: none !important; box-shadow: none !important; }" });
      return h("div", {}, css, h("div", { class: "row" }, fake, open), out, dlgHost);
    };
    const contrast = () => {
      const ok = fixed.checked; const fg = ok ? "#475569" : "#9aa3b5";
      const calc = h("div", { class: "ml-card", style: { marginTop: "14px" } }, h("h3", { style: { marginTop: 0 }, text: "Contrast calculator" }));
      const a = h("input", { type: "color", value: "#4338ca", "aria-label": "Text colour", "data-testid": "cc-fg" }), b = h("input", { type: "color", value: "#ffffff", "aria-label": "Background colour", "data-testid": "cc-bg" });
      const res = h("p", { role: "status", "data-testid": "cc-result" });
      const upd = () => { const r = ratio(a.value, b.value); res.textContent = `Ratio ${r.toFixed(2)}:1 · normal text ${r >= 4.5 ? "passes" : "fails"} AA · large text ${r >= 3 ? "passes" : "fails"} AA`; res.dataset.pass = String(r >= 4.5); };
      a.addEventListener("input", upd); b.addEventListener("input", upd); upd();
      calc.append(h("div", { class: "row" }, h("label", {}, "Text ", a), h("label", {}, "Background ", b)), res);
      return h("div", {}, h("div", { class: "ml-card", style: { background: "#fff" } },
        h("h1", { style: { color: "#111", fontSize: "1.3rem", margin: "0 0 6px" }, text: "Account settings" }), h(ok ? "h2" : "h4", { style: { color: "#111", fontSize: "1rem", margin: "0 0 6px" }, text: "Notifications" }),
        h("p", { "data-testid": "c-text", style: { color: fg, margin: "0 0 6px" }, text: "We email you when someone replies to your question." }),
        h("a", { href: "/practice/progress", "data-testid": "c-link" }, ok ? "Read the notification policy" : "Click here")), calc);
    };
    const builders = { "Forms and labels": forms, "Keyboard and focus": keyboard, "Contrast and content": contrast };
    const inspect = () => {
      const els = [...body.querySelectorAll("button, input:not([type=color]), img, a[href], select, textarea")];
      insp.replaceChildren(h("div", { class: "tbl-wrap" }, h("table", { "data-testid": "a11y-inspect-table" }, h("thead", {}, h("tr", {}, ["Element", "Role", "Accessible name"].map((c) => h("th", { text: c })))), h("tbody", {}, els.map((el) => {
        const role = roleOf(el) || "(none)"; const name = el.tagName === "IMG" ? (el.getAttribute("alt") ?? "") : accName(el);
        const weak = el.tagName === "INPUT" && !el.labels?.length && !el.getAttribute("aria-label") && !!name;
        return h("tr", { "data-testid": "a11y-row", class: name && !weak ? "" : "ml-bad" }, h("td", {}, h("code", { text: `<${el.tagName.toLowerCase()}>` })), h("td", { text: role }), h("td", { "data-testid": "a11y-name", text: weak ? `${norm(name)} (placeholder only, no label)` : norm(name) || "(no accessible name)" }));
      })))));
    };
    function draw() {
      timers.splice(0).forEach((f) => f());
      tabsHost.replaceChildren(tabsOf(TABS, tab, (n) => { tab = n; draw(); }, "a11y-tab-"));
      body.replaceChildren(builders[tab]());
      defects.replaceChildren(...(reveal.checked ? [h("ol", { "data-testid": "a11y-defect-list" }, DEFECTS[tab].map(([t, f]) => h("li", { "data-testid": "a11y-defect" }, h("b", { text: t + ". " }), f)))] : []));
      insp.replaceChildren();
    }
    fixed.addEventListener("change", draw); reveal.addEventListener("change", draw);
    root.append(
      h("div", { class: "row", style: { marginBottom: "10px" } }, h("label", { class: "check", for: "a11y-fixed" }, fixed, "Show fixed version"), h("label", { class: "check", for: "a11y-reveal" }, reveal, "Reveal defect list")),
      tabsHost, stage(body, h("div", { class: "row", style: { marginTop: "12px" } }, h("button", { class: "btn", type: "button", "data-testid": "a11y-inspect", onClick: inspect }, "Inspect accessible names")), insp), defects,
      stage(h("h2", { text: "Automate it" }), pre(AXE, "ref-axe")));
    draw();
    return () => { timers.splice(0).forEach((f) => f()); };
  },
});

// =============================================================== visual regression lab
const VR = `import { test, expect } from "@playwright/test";

test("profile card looks right", async ({ page }) => {
  await page.goto("/practice/visual-lab");
  await expect(page.getByTestId("vr-card")).toHaveScreenshot("profile-card.png", {
    animations: "disabled",                                  // freeze CSS animations and transitions
    mask: [page.getByTestId("vr-clock"), page.getByTestId("vr-avatar")], // ignore changing regions
    maxDiffPixelRatio: 0.01,                                 // tolerate tiny anti-aliasing noise
  });
});

// Full page, with a style sheet that hides anything unstable
await expect(page).toHaveScreenshot({ fullPage: true, stylePath: "./screenshot.css" });

// First run writes the baseline; later runs compare. Refresh deliberately:
//   npx playwright test --update-snapshots
// Baselines are stored per browser and platform, so generate them where CI runs (e.g. in Docker).`;
page({
  id: "visual-lab", group: "modern", title: "Visual regression lab",
  blurb: "A profile card with controllable changes: subtle style diffs, a ticking clock, a random avatar and an animation. Make screenshots stable.",
  tasks: [
    "Take a toHaveScreenshot baseline of the card in the baseline variant.",
    "Switch to variant B (subtle) and see which diff threshold lets it pass or fail.",
    "Turn on the clock and the random avatar and make the screenshot stable with mask.",
    "Turn on the animation and fix flakiness with animations: 'disabled'.",
    "Use “Freeze dynamic content” and compare it with the mask approach.",
    "Explain why baselines are per platform and how you would run them in CI.",
  ],
  render(root) {
    const st = { variant: "A", clock: false, avatar: false, anim: false, freeze: false };
    const card = h("div", { class: "vr-card", "data-testid": "vr-card" });
    const timers = [];
    const AV = ["#4338ca", "#0e7490", "#b42318", "#0f766e", "#92570a"];
    const draw = () => {
      timers.splice(0).forEach(clearInterval);
      const dyn = !st.freeze;
      const clockEl = h("span", { "data-testid": "vr-clock", style: { fontFamily: "var(--mono)" }, text: st.clock ? (dyn ? new Date().toLocaleTimeString() : "12:00:00 PM") : "Last seen: yesterday" });
      if (st.clock && dyn) timers.push(setInterval(() => { clockEl.textContent = new Date().toLocaleTimeString(); }, 1000));
      const color = st.avatar && dyn ? AV[Math.floor(Math.random() * AV.length)] : "#4338ca";
      const avatar = h("div", { "data-testid": "vr-avatar", "aria-hidden": "true", style: { width: "56px", height: "56px", borderRadius: "50%", background: color, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, ...(st.anim && dyn ? { animation: "ty-pulse 1.2s ease-in-out infinite" } : {}) }, text: "PU" });
      const css = { border: "1px solid var(--line)", borderRadius: st.variant === "B" ? "14px" : "12px", padding: st.variant === "B" ? "19px" : "18px", background: "var(--surface)", boxShadow: st.variant === "B" ? "0 6px 16px rgba(0,0,0,.14)" : "0 2px 8px rgba(0,0,0,.1)", display: "flex", gap: "16px", alignItems: "center", flexDirection: st.variant === "C" ? "row-reverse" : "row", maxWidth: "420px" };
      Object.assign(card.style, css); card.style.cssText = Object.entries(css).map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())}:${v}`).join(";");
      card.replaceChildren(avatar, h("div", {}, h("b", { text: "Practice User" }), h("div", { class: "muted", text: "QA engineer · Pune" }), h("div", {}, clockEl)));
    };
    const opt = (key, label, id) => h("label", { class: "check", for: id }, h("input", { type: "checkbox", id, "data-testid": id, onChange: (e) => { st[key] = e.target.checked; draw(); } }), label);
    const variant = h("select", { "data-testid": "vr-variant", "aria-label": "Variant", onChange: (e) => { st.variant = e.target.value; draw(); } }, [["A", "A: baseline"], ["B", "B: subtle (radius, padding, shadow)"], ["C", "C: layout (avatar on the right)"]].map(([v, t]) => h("option", { value: v, text: t })));
    root.append(h("style", { text: "@keyframes ty-pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.18); } }" }),
      h("div", { class: "ml-grid" }, stage(h("h2", { text: "Target" }), card),
        stage(h("h2", { text: "Controls" }), h("div", { class: "stack" }, h("label", { for: "vr-variant" }, "Variant"), variant, opt("clock", "Ticking clock", "vr-opt-clock"), opt("avatar", "Random avatar colour on every render", "vr-opt-avatar"), opt("anim", "Pulsing animation", "vr-opt-anim"), opt("freeze", "Freeze dynamic content", "vr-opt-freeze")))),
      stage(h("h2", { text: "Stabilise the screenshot" }), pre(VR, "ref-vr")));
    draw();
    return () => timers.forEach(clearInterval);
  },
});
