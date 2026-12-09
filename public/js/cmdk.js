// Command palette: Ctrl/Cmd+K opens a fuzzy finder over every page plus a few actions.
import { h, $ } from "./ui.js";

const score = (text, q) => {
  const t = text.toLowerCase();
  if (!q) return 1;
  const i = t.indexOf(q);
  if (i >= 0) return 100 - i + (i === 0 ? 40 : 0);
  let ti = 0, hits = 0;
  for (const ch of q) { const j = t.indexOf(ch, ti); if (j < 0) return 0; ti = j + 1; hits++; }
  return hits ? 10 : 0;
};

export function initPalette({ getPages, groups, bookmarks, go, actions }) {
  let box = null, input, list, items = [], active = 0, prev = null;

  const build = (query) => {
    const q = query.trim().toLowerCase();
    const bm = new Set(bookmarks());
    const gname = (id) => groups.find((g) => g.id === id)?.title || "";
    const pageItems = getPages().map((p) => ({ kind: "page", id: p.id, label: p.title, hint: gname(p.group), star: bm.has(p.id), s: score(`${p.title} ${gname(p.group)} ${p.blurb}`, q) + (bm.has(p.id) ? 5 : 0), run: () => go("/practice/" + p.id) }));
    const actionItems = actions().map((a) => ({ kind: "action", id: a.id, label: a.label, hint: "Action", s: score(a.label, q) + 1, run: a.run }));
    items = [...actionItems, ...pageItems].filter((i) => i.s > 0).sort((a, b) => b.s - a.s).slice(0, 12);
    active = 0;
    list.replaceChildren(...(items.length ? items.map((it, i) => h("li", { role: "option", id: "cmdk-opt-" + i, "data-testid": "palette-item", "aria-selected": String(i === 0), onClick: () => choose(it), onMouseenter: () => setActive(i) },
      h("span", { class: "cmdk-label", text: (it.star ? "★ " : "") + it.label }), h("span", { class: "cmdk-hint", text: it.hint }))) : [h("li", { class: "cmdk-empty", "data-testid": "palette-empty", text: "No matches. Try another word." })]));
    input.setAttribute("aria-activedescendant", items.length ? "cmdk-opt-0" : "");
  };
  const setActive = (i) => {
    active = i;
    [...list.children].forEach((li, n) => li.setAttribute("aria-selected", String(n === i)));
    input.setAttribute("aria-activedescendant", "cmdk-opt-" + i);
    list.children[i]?.scrollIntoView({ block: "nearest" });
  };
  const choose = (it) => { close(); it.run(); };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); if (items.length) setActive((active + 1) % items.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (items.length) setActive((active - 1 + items.length) % items.length); }
    else if (e.key === "Enter") { e.preventDefault(); if (items[active]) choose(items[active]); }
    else if (e.key === "Tab") { e.preventDefault(); }
  };
  function open() {
    if (box) return;
    prev = document.activeElement;
    input = h("input", { type: "text", role: "combobox", "aria-expanded": "true", "aria-controls": "cmdk-list", "aria-label": "Search pages and actions", placeholder: "Search pages and actions…", autocomplete: "off", "data-testid": "palette-input" });
    list = h("ul", { id: "cmdk-list", role: "listbox", "aria-label": "Results", "data-testid": "palette-list" });
    box = h("div", { class: "cmdk-back", "data-testid": "palette-backdrop", onClick: (e) => { if (e.target === box) close(); } },
      h("div", { class: "cmdk", role: "dialog", "aria-modal": "true", "aria-label": "Command palette", "data-testid": "palette" }, input, list,
        h("div", { class: "cmdk-foot", text: "↑↓ move · Enter open · Esc close" })));
    input.addEventListener("input", () => build(input.value));
    box.addEventListener("keydown", onKey);
    document.body.append(box);
    build(""); input.focus();
  }
  function close() { if (!box) return; box.remove(); box = null; prev?.focus?.(); }

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); box ? close() : open(); }
  });
  $("#cmdk-btn")?.addEventListener("click", open);
  return { open, close };
}
