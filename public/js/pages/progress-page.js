import { page, GROUPS, pages } from "../registry.js";
import { h, store, copy } from "../ui.js";
import { bookmarks, notes, activity, challenges, badges } from "../progress.js";

const ring = (pct) => {
  const r = 34, c = 2 * Math.PI * r;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 84 84"); svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<circle class="trk" cx="42" cy="42" r="${r}" fill="none" stroke-width="9"/><circle class="val" cx="42" cy="42" r="${r}" fill="none" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" transform="rotate(-90 42 42)"/>`;
  return svg;
};

page({
  id: "progress", group: "challenges", title: "My progress",
  blurb: "See what you have practised, your streak, badges, bookmarks and notes. Everything is stored in this browser only.",
  tasks: [
    "Mark three pages as practiced and watch the rings update.",
    "Bookmark a page with the star and find it in the Bookmarks list.",
    "Write a note on a page and find it under Notes.",
    "Earn the “First step” badge and assert it shows as earned.",
    "Export your progress as JSON and check that it contains the practiced page ids.",
  ],
  render(root) {
    const done = new Set(store.get("done", []));
    const vis = pages.filter((p) => !p.hidden && p.id !== "progress");
    const doneCount = vis.filter((p) => done.has(p.id)).length;
    const gName = (id) => GROUPS.find((g) => g.id === id)?.title || "";
    const last = vis.find((p) => p.id === store.get("last", ""));
    const next = vis.find((p) => !done.has(p.id));
    const stat = (id, value, label) => h("div", { class: "ch-stat" }, h("b", { "data-testid": id, text: String(value) }), h("span", { text: label }));

    const rings = GROUPS.map((g) => {
      const ps = vis.filter((p) => p.group === g.id); if (!ps.length) return null;
      const n = ps.filter((p) => done.has(p.id)).length;
      return h("div", { class: "pg-ring", "data-testid": "ring-" + g.id }, ring(n / ps.length), h("b", { text: g.title }), h("small", { "data-testid": "ring-count-" + g.id, text: `${n} / ${ps.length}` }));
    }).filter(Boolean);

    const bs = badges({ done, pages: vis, groups: GROUPS });
    const bmarks = bookmarks.list().map((id) => pages.find((p) => p.id === id)).filter(Boolean);
    const noteEntries = Object.entries(notes.all()).map(([id, text]) => ({ p: pages.find((p) => p.id === id), text })).filter((e) => e.p);

    const data = () => JSON.stringify({ exportedAt: new Date().toISOString(), practiced: [...done], bookmarks: bookmarks.list(), notes: notes.all(), challenges: challenges.all(), days: activity.days() }, null, 2);
    const exportBtn = h("button", { class: "btn", type: "button", "data-testid": "pg-export", onClick: () => {
      const a = h("a", { href: URL.createObjectURL(new Blob([data()], { type: "application/json" })), download: "testyard-progress.json" });
      document.body.append(a); a.click(); a.remove();
    } }, "Download progress (JSON)");

    root.append(
      h("div", { class: "ch-stats" },
        stat("pg-practiced", `${doneCount} / ${vis.length}`, "pages practiced"),
        stat("pg-streak", activity.streak(), "day streak"),
        stat("pg-days", activity.total(), "days practiced"),
        stat("pg-solved", `${challenges.solvedCount()} / 12`, "challenges solved"),
        stat("pg-points", challenges.totalScore(), "challenge points"),
        stat("pg-badges", `${bs.filter((b) => b.earned).length} / ${bs.length}`, "badges")),
      h("div", { class: "stage" }, h("h2", { text: "Continue where you left off" }),
        h("div", { class: "row" },
          last ? h("a", { class: "btn primary", href: "/practice/" + last.id, "data-testid": "pg-continue" }, "Resume: " + last.title) : null,
          next ? h("a", { class: "btn", href: "/practice/" + next.id, "data-testid": "pg-next" }, "Next new page: " + next.title) : h("span", { class: "muted", text: "You have practiced every page. Impressive." }),
          h("a", { class: "btn", href: "/practice/challenges" }, "Try a challenge"))),
      h("div", { class: "stage" }, h("h2", { text: "Progress by area" }), h("div", { class: "pg-rings", "data-testid": "pg-rings" }, rings)),
      h("div", { class: "stage" }, h("h2", { text: "Badges" }), h("div", { class: "pg-badges", "data-testid": "pg-badge-list" }, bs.map((b) => h("div", { class: "pg-badge" + (b.earned ? " earned" : ""), "data-testid": "badge-" + b.id, "data-earned": String(b.earned) },
        h("span", { class: "st", "aria-hidden": "true", text: b.earned ? "★" : "☆" }), h("b", { text: b.title }), h("small", { text: b.text }), h("span", { class: "sr", text: b.earned ? " (earned)" : " (locked)" }))))),
      h("div", { class: "ml-grid" },
        h("div", { class: "stage" }, h("h2", { text: "Bookmarks" }),
          bmarks.length ? h("ul", { class: "pg-list", "data-testid": "pg-bookmarks" }, bmarks.map((p) => h("li", {}, h("a", { href: "/practice/" + p.id, "data-testid": "pg-bookmark" }, "★ " + p.title), h("p", { text: gName(p.group) })))) : h("p", { class: "muted", "data-testid": "pg-no-bookmarks", text: "No bookmarks yet. Use the star at the top of any page." })),
        h("div", { class: "stage" }, h("h2", { text: "Notes" }),
          noteEntries.length ? h("ul", { class: "pg-list", "data-testid": "pg-notes" }, noteEntries.map((e) => h("li", {}, h("a", { href: "/practice/" + e.p.id, "data-testid": "pg-note" }, e.p.title), h("p", { text: e.text.length > 160 ? e.text.slice(0, 160) + "…" : e.text })))) : h("p", { class: "muted", "data-testid": "pg-no-notes", text: "No notes yet. Open “My notes” at the bottom of any page." }))),
      h("div", { class: "stage" }, h("h2", { text: "Your data" }),
        h("p", { class: "muted", text: "Progress, bookmarks and notes live in this browser only. Download a copy before you clear site data." }),
        h("div", { class: "row" }, exportBtn, h("button", { class: "btn", type: "button", "data-testid": "pg-copy", onClick: () => copy(data()) }, "Copy as JSON"))));
  },
});
