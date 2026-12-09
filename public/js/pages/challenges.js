import { page } from "../registry.js";
import { h, pick, shuffle, rand, copy, toast } from "../ui.js";
import { challenges, activity } from "../progress.js";

// Challenge mode: every challenge is a small target page that judges itself, so you can solve it by hand or with automation.
const BASE = { easy: 10, medium: 20, hard: 30 };
const code5 = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[rand(0, 31)]).join("");
const field = (id, label, extra = {}) => h("input", { id, "aria-label": label, placeholder: label, autocomplete: "off", ...extra });

const CHALLENGES = [
  {
    id: "pick-country", level: "easy", title: "Pick the country",
    goal: "Select the country named in the prompt, then press Confirm.",
    hints: ["The prompt text is in the element with test id chal-prompt: read it instead of hard-coding.", "Use selectOption on the dropdown (it accepts a label).", "Click Confirm after selecting; the page judges the confirmed value."],
    solution: `const want = (await page.getByTestId("chal-prompt").textContent())!.replace("Select: ", "");
await page.getByTestId("chal-country").selectOption({ label: want });
await page.getByTestId("chal-confirm").click();`,
    mount(box, solve) {
      const list = ["Denmark", "Finland", "Iceland", "Norway", "Sweden", "Estonia"]; const target = pick(list);
      const sel = h("select", { id: "chal-country", "data-testid": "chal-country", "aria-label": "Country" }, h("option", { value: "", text: "Choose…" }), list.map((c) => h("option", { value: c.toLowerCase(), text: c })));
      const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      box.append(h("p", { "data-testid": "chal-prompt", text: "Select: " + target }), sel, h("button", { class: "btn primary", type: "button", "data-testid": "chal-confirm", onClick: () => { if (sel.selectedOptions[0].text === target) solve(); else msg.textContent = "Not the requested country."; } }, "Confirm"), msg);
    },
  },
  {
    id: "primes", level: "easy", title: "Tick the primes",
    goal: "Tick every prime number between 1 and 9, then press Check.",
    hints: ["The primes are 2, 3, 5 and 7.", "Locate each box with getByLabel('Number 5') and call check().", "Assert with toBeChecked() before pressing Check."],
    solution: `for (const n of [2, 3, 5, 7]) await page.getByLabel(\`Number \${n}\`).check();
await page.getByTestId("chal-check").click();`,
    mount(box, solve) {
      const boxes = Array.from({ length: 9 }, (_, i) => i + 1).map((n) => h("label", { class: "check", for: "chal-num-" + n }, h("input", { type: "checkbox", id: "chal-num-" + n, "data-testid": "chal-num-" + n }), `Number ${n}`));
      const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      box.append(h("div", { class: "grid g3" }, boxes), h("button", { class: "btn primary", type: "button", "data-testid": "chal-check", onClick: () => {
        const ticked = boxes.map((l, i) => (l.querySelector("input").checked ? i + 1 : 0)).filter(Boolean).join(",");
        if (ticked === "2,3,5,7") solve(); else msg.textContent = `Not quite: you ticked ${ticked || "nothing"}.`;
      } }, "Check"), msg);
    },
  },
  {
    id: "scrape-total", level: "easy", title: "Read the order total",
    goal: "Find the amount of the order named in the prompt, type it into the answer box and submit.",
    hints: ["Orders are random on every load, so the value cannot be hard-coded.", "Locate the row by its text: page.getByRole('row', { name: /ORD-1003/ }).", "Use the cell in the Amount column and type the number with or without the $ sign."],
    solution: `const id = (await page.getByTestId("chal-prompt").textContent())!.match(/ORD-\\d+/)![0];
const amount = await page.getByRole("row", { name: id }).getByRole("cell").nth(1).textContent();
await page.getByTestId("chal-answer").fill(amount!);
await page.getByTestId("chal-submit").click();`,
    mount(box, solve) {
      const rows = shuffle([1001, 1002, 1003, 1004, 1005, 1006]).map((n) => ({ id: "ORD-" + n, amount: (rand(500, 9900) / 100).toFixed(2) }));
      const t = pick(rows);
      const ans = field("chal-answer", "Answer", { "data-testid": "chal-answer" }); const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      box.append(h("p", { "data-testid": "chal-prompt", text: `What is the amount for ${t.id}?` }),
        h("div", { class: "tbl-wrap" }, h("table", { "data-testid": "chal-orders" }, h("thead", {}, h("tr", {}, h("th", { text: "Order" }), h("th", { text: "Amount" }))), h("tbody", {}, rows.map((r) => h("tr", {}, h("td", { text: r.id }), h("td", { text: "$" + r.amount })))))),
        h("div", { class: "row", style: { marginTop: "10px" } }, ans, h("button", { class: "btn primary", type: "button", "data-testid": "chal-submit", onClick: () => { if (Number(ans.value.replace("$", "")) === Number(t.amount)) solve(); else msg.textContent = "That is not the amount."; } }, "Submit")), msg);
    },
  },
  {
    id: "late-button", level: "medium", title: "Claim the late button",
    goal: "Press Start, wait for the Claim button to appear, and click it before it disappears again.",
    hints: ["Do not sleep: the button appears after a random 1 to 3 seconds.", "Click Start, then page.getByTestId('chal-claim').click() waits for it automatically.", "The button stays for 4 seconds, which is plenty for an auto-waiting click."],
    solution: `await page.getByTestId("chal-start").click();
await page.getByTestId("chal-claim").click(); // auto-waits until the button exists`,
    mount(box, solve) {
      const slot = h("div", { style: { minHeight: "44px", marginTop: "10px" } }); const timers = [];
      const start = h("button", { class: "btn primary", type: "button", "data-testid": "chal-start" }, "Start");
      start.addEventListener("click", () => {
        start.disabled = true;
        timers.push(setTimeout(() => {
          slot.replaceChildren(h("button", { class: "btn", type: "button", "data-testid": "chal-claim", onClick: () => solve() }, "Claim"));
          timers.push(setTimeout(() => { slot.replaceChildren(h("p", { "data-testid": "chal-msg", text: "Too late. Press Reset to try again." })); }, 4000));
        }, rand(1000, 3000)));
      });
      box.append(start, slot); return () => timers.forEach(clearTimeout);
    },
  },
  {
    id: "shadow-code", level: "medium", title: "Code in the shadow",
    goal: "Read the secret code inside the shadow DOM and submit it.",
    hints: ["The code lives in an open shadow root, so it is not a normal descendant in the light DOM.", "Playwright locators pierce open shadow roots: page.getByTestId('chal-secret').", "Selenium needs element.shadow_root first."],
    solution: `const secret = await page.getByTestId("chal-secret").textContent();
await page.getByTestId("chal-code-input").fill(secret!);
await page.getByTestId("chal-code-submit").click();`,
    mount(box, solve) {
      const secret = code5(); const host = h("div", { id: "chal-shadow-host", "data-testid": "chal-shadow-host" }); const root = host.attachShadow({ mode: "open" });
      root.append(h("span", { class: "ch-code", "data-testid": "chal-secret", text: secret }));
      const inp = field("chal-code-input", "Secret code", { "data-testid": "chal-code-input" }); const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      box.append(h("p", { text: "The code below is rendered inside a shadow root." }), host, h("div", { class: "row", style: { marginTop: "10px" } }, inp, h("button", { class: "btn primary", type: "button", "data-testid": "chal-code-submit", onClick: () => { if (inp.value.trim() === secret) solve(); else msg.textContent = "Wrong code."; } }, "Submit")), msg);
    },
  },
  {
    id: "frame-code", level: "medium", title: "Code in the frame",
    goal: "Read the secret code inside the iframe and submit it.",
    hints: ["The code is in a separate document, so page.getByText cannot see it.", "Use page.frameLocator('[data-testid=chal-frame]').", "Read its text, then fill the input outside the frame."],
    solution: `const frame = page.frameLocator('[data-testid="chal-frame"]');
const secret = await frame.getByTestId("frame-secret").textContent();
await page.getByTestId("chal-code-input").fill(secret!);
await page.getByTestId("chal-code-submit").click();`,
    mount(box, solve) {
      const secret = code5();
      const frame = h("iframe", { title: "Secret frame", "data-testid": "chal-frame", style: { width: "100%", height: "70px", border: "1px solid var(--line)", borderRadius: "8px", background: "#fff" }, srcdoc: `<body style="font:700 22px monospace;padding:18px;color:#111"><span data-testid="frame-secret">${secret}</span></body>` });
      const inp = field("chal-code-input", "Secret code", { "data-testid": "chal-code-input" }); const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      box.append(frame, h("div", { class: "row", style: { marginTop: "10px" } }, inp, h("button", { class: "btn primary", type: "button", "data-testid": "chal-code-submit", onClick: () => { if (inp.value.trim() === secret) solve(); else msg.textContent = "Wrong code."; } }, "Submit")), msg);
    },
  },
  {
    id: "sort-drag", level: "medium", title: "Sort by dragging",
    goal: "Drag the tiles into ascending order (smallest on the left), then press Verify.",
    hints: ["Each tile has the test id chal-item-<number>.", "locator.dragTo(target) works with native HTML5 drag and drop.", "Read the current order, then move one tile at a time and re-read it."],
    solution: `const order = (await page.getByTestId("chal-tiles").locator("[draggable]").allTextContents()).map(Number);
// bubble sort with dragTo
for (let pass = 0; pass < order.length; pass++) {
  const cur = (await page.getByTestId("chal-tiles").locator("[draggable]").allTextContents()).map(Number);
  const i = cur.findIndex((v, k) => k > 0 && cur[k - 1] > v);
  if (i < 0) break;
  await page.getByTestId(\`chal-item-\${cur[i]}\`).dragTo(page.getByTestId(\`chal-item-\${cur[i - 1]}\`));
}
await page.getByTestId("chal-verify").click();`,
    mount(box, solve) {
      let nums = shuffle([4, 8, 15, 16, 23, 42]); while (nums.join() === [...nums].sort((a, b) => a - b).join()) nums = shuffle(nums);
      const wrap = h("div", { class: "ch-drag", "data-testid": "chal-tiles" }); let drag = null;
      const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      const draw = () => wrap.replaceChildren(...nums.map((n) => {
        const t = h("div", { draggable: "true", "data-testid": "chal-item-" + n, text: String(n) });
        t.addEventListener("dragstart", (e) => { drag = n; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(n)); });
        t.addEventListener("dragover", (e) => { e.preventDefault(); t.classList.add("over"); });
        t.addEventListener("dragleave", () => t.classList.remove("over"));
        t.addEventListener("drop", (e) => { e.preventDefault(); if (drag == null || drag === n) return; const a = nums.indexOf(drag), b = nums.indexOf(n); nums.splice(a, 1); nums.splice(b, 0, drag); drag = null; draw(); });
        return t;
      }));
      draw();
      box.append(wrap, h("button", { class: "btn primary", type: "button", "data-testid": "chal-verify", onClick: () => { if (nums.join() === [...nums].sort((a, b) => a - b).join()) solve(); else msg.textContent = "Not sorted yet."; } }, "Verify"), msg);
    },
  },
  {
    id: "shuffled-form", level: "medium", title: "The shuffled form",
    goal: "Type SAVE20 into the field labelled Coupon and click Apply coupon. Ids, classes and order change on every load.",
    hints: ["Ids are random, so id-based locators will break.", "The labels are stable and linked to the inputs: getByLabel('Coupon').", "Use getByRole('button', { name: 'Apply coupon' })."],
    solution: `await page.getByLabel("Coupon").fill("SAVE20");
await page.getByRole("button", { name: "Apply coupon" }).click();`,
    mount(box, solve) {
      const rid = () => "f" + Math.random().toString(36).slice(2, 9); let couponInput = null;
      const rows = shuffle(["Name", "Email", "Coupon", "Referral"]).map((label) => {
        const id = rid(); const inp = h("input", { id, class: rid(), autocomplete: "off" }); if (label === "Coupon") couponInput = inp;
        return h("div", { class: "field" }, h("label", { for: id, text: label }), inp);
      });
      const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      box.append(...rows, h("button", { class: "btn primary " + rid(), id: rid(), type: "button", onClick: () => { if (couponInput.value === "SAVE20") solve(); else msg.textContent = "The Coupon field does not contain SAVE20."; } }, "Apply coupon"), msg);
    },
  },
  {
    id: "toast-race", level: "hard", title: "Race the toast",
    goal: "Press Start. A code flashes in a toast for about a second. Submit it within 8 seconds.",
    hints: ["The toast disappears quickly, so wait for it with expect(...).toBeVisible() and read it right away.", "The toast has role status and test id chal-toast.", "Start the clock only after the click: read the code, fill, submit, all without sleeps."],
    solution: `await page.getByTestId("chal-start").click();
const code = (await page.getByTestId("chal-toast").textContent())!.replace("Code: ", "");
await page.getByTestId("chal-code-input").fill(code);
await page.getByTestId("chal-code-submit").click();`,
    mount(box, solve) {
      let secret = "", t0 = 0; const timers = []; const slot = h("div", { style: { minHeight: "44px", margin: "10px 0" } });
      const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      const inp = field("chal-code-input", "Code", { "data-testid": "chal-code-input" });
      const start = h("button", { class: "btn primary", type: "button", "data-testid": "chal-start", onClick: () => {
        secret = code5(); t0 = performance.now(); msg.textContent = "";
        slot.replaceChildren(h("div", { class: "alert info", role: "status", "data-testid": "chal-toast", text: "Code: " + secret }));
        timers.push(setTimeout(() => slot.replaceChildren(), 1100));
      } }, "Start");
      box.append(start, slot, h("div", { class: "row" }, inp, h("button", { class: "btn primary", type: "button", "data-testid": "chal-code-submit", onClick: () => {
        if (!secret) { msg.textContent = "Press Start first."; return; }
        if (performance.now() - t0 > 8000) { msg.textContent = "Too slow. Press Start for a new code."; secret = ""; return; }
        if (inp.value.trim() === secret) solve(); else msg.textContent = "Wrong code.";
      } }, "Submit")), msg);
      return () => timers.forEach(clearTimeout);
    },
  },
  {
    id: "flaky-save", level: "hard", title: "Survive the flaky save",
    goal: "Press Save until it succeeds. The first 2 or 3 attempts fail with a 503 error.",
    hints: ["Do not assume the first click works: assert the outcome, not the click.", "Retry with expect(async () => { ... }).toPass() or a loop that checks the status message.", "Success shows the text 'Saved' in the status element."],
    solution: `await expect(async () => {
  await page.getByTestId("chal-save").click();
  await expect(page.getByTestId("chal-status")).toHaveText(/Saved/, { timeout: 1000 });
}).toPass({ timeout: 10_000 });`,
    mount(box, solve) {
      const failures = rand(2, 3); let tries = 0;
      const status = h("p", { role: "status", "aria-live": "polite", "data-testid": "chal-status", text: "Not saved yet" });
      const att = h("span", { "data-testid": "chal-attempts", text: "Attempts: 0" });
      box.append(h("button", { class: "btn primary", type: "button", "data-testid": "chal-save", onClick: () => {
        tries++; att.textContent = "Attempts: " + tries;
        if (tries <= failures) { status.textContent = "Error 503: service unavailable, try again"; return; }
        status.textContent = "Saved"; solve();
      } }, "Save"), " ", att, status);
    },
  },
  {
    id: "lazy-find", level: "hard", title: "Find the lazy item",
    goal: "Scroll the list until the item named in the prompt appears, then click its Select button.",
    hints: ["Only 40 rows render at first; more appear as you scroll to the bottom.", "Scroll the container (locator.evaluate or mouse.wheel) and re-check with a web-first assertion.", "Use expect.poll or a loop: scroll, then check if getByText(`Item #N`) is visible."],
    solution: `const want = (await page.getByTestId("chal-prompt").textContent())!.match(/#\\d+/)![0];
const row = page.getByTestId("chal-list").locator("div", { hasText: want }).first();
await expect(async () => {
  if (!(await row.isVisible())) await page.getByTestId("chal-list").evaluate((el) => el.scrollBy(0, 600));
  await expect(row).toBeVisible({ timeout: 500 });
}).toPass({ timeout: 15_000 });
await row.getByRole("button", { name: "Select" }).click();`,
    mount(box, solve) {
      const target = rand(250, 380); let shown = 0; const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      const list = h("div", { class: "ch-scroll", "data-testid": "chal-list", tabindex: "0", "aria-label": "Items" });
      const more = () => { for (let i = 0; i < 40 && shown < 400; i++) { const n = ++shown; list.append(h("div", {}, h("span", { text: `Item #${n}` }), h("button", { class: "btn sm", type: "button", "data-testid": "chal-select-" + n, onClick: (e) => { if (n === target) { e.target.closest("div").classList.add("sel"); solve(); } else msg.textContent = `Item #${n} is not the one you need.`; } }, "Select"))); } };
      more(); list.addEventListener("scroll", () => { if (list.scrollTop + list.clientHeight >= list.scrollHeight - 30) more(); });
      box.append(h("p", { "data-testid": "chal-prompt", text: `Select Item #${target}` }), list, msg);
    },
  },
  {
    id: "keyboard-only", level: "hard", title: "Keyboard only",
    goal: "Reach the Activate button with the Tab key only and press Enter. Using the mouse or focusing it directly will not count.",
    hints: ["Use page.keyboard.press('Tab') and check the focus with toBeFocused().", "There are three buttons before Activate in the tab order.", "Press Enter once Activate is focused: a keyboard activation has no pointer."],
    solution: `await page.getByTestId("chal-before").focus();   // start from a known place, then use Tab only
await page.keyboard.press("Tab");
await page.keyboard.press("Tab");
await page.keyboard.press("Tab");
await expect(page.getByTestId("chal-activate")).toBeFocused();
await page.keyboard.press("Enter");`,
    mount(box, solve) {
      let lastKey = "", tabbed = false, pointer = false; const msg = h("p", { role: "status", "data-testid": "chal-msg" });
      const onKey = (e) => { lastKey = e.key; }; const onPointer = () => { pointer = true; };
      document.addEventListener("keydown", onKey, true); box.addEventListener("pointerdown", onPointer, true);
      const b = (n, label) => h("button", { class: "btn", type: "button", "data-testid": n }, label);
      const act = h("button", { class: "btn primary", type: "button", "data-testid": "chal-activate" }, "Activate");
      act.addEventListener("focus", () => { tabbed = lastKey === "Tab"; });
      act.addEventListener("click", (e) => {
        if (pointer) { msg.textContent = "A pointer was used. Press Reset and try again with the keyboard only."; return; }
        if (!tabbed || e.detail !== 0) { msg.textContent = "Reach the button with Tab and press Enter or Space."; return; }
        solve();
      });
      box.append(h("div", { class: "row" }, b("chal-before", "First"), b("chal-second", "Second"), b("chal-third", "Third"), act), msg);
      return () => { document.removeEventListener("keydown", onKey, true); };
    },
  },
];

page({
  id: "challenges", group: "challenges", title: "Challenge mode",
  blurb: "Twelve self-judging challenges with hints and a score. Solve them by hand or write the automation: the page tells you when you pass.",
  tasks: [
    "Solve one easy challenge by hand, then again with a Playwright script.",
    "Solve “Read the order total” without hard-coding the answer: it changes on every load.",
    "Use as few hints as possible: each hint costs 20% of the points, the solution leaves 40%.",
    "Automate “Race the toast” with no sleeps.",
    "Complete all twelve challenges to earn the Flawless badge.",
  ],
  render(root) {
    const qs = new URLSearchParams(location.search).get("c");
    let cur = CHALLENGES.find((c) => c.id === qs) || CHALLENGES[0]; let cleanup = null;
    const stats = h("div", { class: "ch-stats" });
    const list = h("ul", { class: "ch-list", "data-testid": "chal-list-nav" });
    const panel = h("div", { class: "stage", "data-testid": "chal-panel" });
    const points = (c, st) => Math.max(1, Math.round(BASE[c.level] * Math.max(0.4, 1 - 0.2 * st.hints)));
    const drawStats = () => { stats.replaceChildren(
      h("div", { class: "ch-stat" }, h("b", { "data-testid": "chal-solved", text: `${challenges.solvedCount()} / ${CHALLENGES.length}` }), h("span", { text: "solved" })),
      h("div", { class: "ch-stat" }, h("b", { "data-testid": "chal-score", text: String(challenges.totalScore()) }), h("span", { text: "points" })),
      h("div", { class: "ch-stat" }, h("b", { text: String(activity.streak()) }), h("span", { text: "day streak" }))); };
    const drawList = () => list.replaceChildren(...CHALLENGES.map((c) => h("li", {}, h("button", { class: "ch-item", type: "button", "data-testid": "chal-nav-" + c.id, "aria-current": String(c.id === cur.id), onClick: () => { cur = c; history.replaceState({}, "", "/practice/challenges?c=" + c.id); draw(); } },
      h("span", { class: "lvl " + c.level, text: c.level }), h("span", { text: c.title }), challenges.get(c.id).solved ? h("span", { class: "tick", "aria-label": "solved", text: "✓" }) : null))));
    function draw() {
      if (typeof cleanup === "function") cleanup(); cleanup = null;
      drawStats(); drawList();
      const st = challenges.get(cur.id);
      const result = h("div", { class: "ch-result" + (st.solved ? " pass" : ""), role: "status", "aria-live": "polite", "data-testid": "challenge-result", "data-state": st.solved ? "pass" : "pending", text: st.solved ? `PASS: ${st.score} points` : "Not solved yet" });
      const aids = h("div", { "data-testid": "chal-aids" });
      const drawAids = () => {
        const s3 = challenges.get(cur.id);
        const hintBtn = h("button", { class: "btn sm", type: "button", "data-testid": "chal-hint-btn", disabled: s3.hints >= 3 || s3.solved, onClick: () => { challenges.save(cur.id, { hints: s3.hints + 1 }); drawAids(); } }, s3.hints >= 3 ? "No more hints" : `Show hint (${s3.hints}/3 used, -20%)`);
        const solBtn = h("button", { class: "btn sm", type: "button", "data-testid": "chal-solution-btn", disabled: s3.solved, onClick: () => { challenges.save(cur.id, { hints: 3, seen: true }); drawAids(); } }, "Show Playwright solution (leaves 40%)");
        aids.replaceChildren(
          h("div", { class: "row" }, hintBtn, solBtn, h("button", { class: "btn sm", type: "button", "data-testid": "chal-reset", onClick: () => draw() }, "Reset challenge"),
            s3.solved ? h("button", { class: "btn sm", type: "button", "data-testid": "chal-clear", onClick: () => { challenges.save(cur.id, { solved: false, score: 0, hints: 0, seen: false }); draw(); } }, "Clear result") : null),
          h("ol", { class: "ch-hints", "data-testid": "chal-hints" }, cur.hints.slice(0, s3.hints).map((t) => h("li", { "data-testid": "chal-hint", text: t }))),
          s3.seen ? h("div", {}, h("pre", { "data-testid": "chal-solution", text: cur.solution }), h("button", { class: "btn sm", type: "button", onClick: () => copy(cur.solution) }, "Copy")) : null);
      };
      drawAids();
      const box = h("div", { class: "ch-box", "data-testid": "chal-box" });
      const solve = () => {
        const s2 = challenges.get(cur.id); if (s2.solved) return;
        const pts = points(cur, s2); challenges.save(cur.id, { solved: true, score: pts }); activity.record();
        toast(`Challenge solved: +${pts} points`, "ok");
        result.className = "ch-result pass"; result.dataset.state = "pass"; result.textContent = `PASS: ${pts} points`;
        drawStats(); drawList(); drawAids();
      };
      panel.replaceChildren(
        h("div", { class: "page-head-top" }, h("h2", { style: { margin: 0 }, "data-testid": "chal-title", text: cur.title }), h("span", { class: "lvl-chip meta-chip", text: `${cur.level} · up to ${BASE[cur.level]} points` })),
        h("p", { "data-testid": "chal-goal", text: cur.goal }), box, result, aids);
      if (!st.solved) cleanup = cur.mount(box, solve);
      else box.append(h("p", { class: "muted", text: "Solved. Press “Clear result” to play this challenge again." }));
    }
    root.append(stats, h("div", { class: "ch-layout" }, h("div", {}, list), panel));
    draw();
    return () => { if (typeof cleanup === "function") cleanup(); };
  },
});
