// Local-only progress features: bookmarks, notes, practice streak, challenge scores and badges.
import { store } from "./ui.js";

const today = () => new Date().toLocaleDateString("en-CA");
const dayDiff = (a, b) => Math.round((new Date(a + "T00:00:00") - new Date(b + "T00:00:00")) / 86400000);

export const bookmarks = {
  list: () => store.get("bookmarks", []),
  has: (id) => bookmarks.list().includes(id),
  toggle(id) {
    const l = bookmarks.list();
    const next = l.includes(id) ? l.filter((x) => x !== id) : [...l, id];
    store.set("bookmarks", next);
    return next.includes(id);
  },
};

export const notes = {
  all: () => store.get("notes", {}),
  get: (id) => notes.all()[id] || "",
  set(id, text) {
    const all = notes.all();
    if (text.trim()) all[id] = text; else delete all[id];
    store.set("notes", all);
  },
};

export const activity = {
  days: () => store.get("days", []),
  record() {
    const d = today(); const days = activity.days();
    if (!days.includes(d)) store.set("days", [...days, d].slice(-400));
  },
  /** Consecutive practice days, still alive if the last one was today or yesterday. */
  streak() {
    const days = [...new Set(activity.days())].sort();
    if (!days.length) return 0;
    if (dayDiff(today(), days.at(-1)) > 1) return 0;
    let n = 1;
    for (let i = days.length - 1; i > 0; i--) { if (dayDiff(days[i], days[i - 1]) === 1) n++; else break; }
    return n;
  },
  total: () => new Set(activity.days()).size,
};

export const challenges = {
  all: () => store.get("challenges", {}),
  get: (id) => challenges.all()[id] || { solved: false, hints: 0, score: 0 },
  save(id, patch) { const all = challenges.all(); all[id] = { ...challenges.get(id), ...patch }; store.set("challenges", all); },
  solvedCount: () => Object.values(challenges.all()).filter((c) => c.solved).length,
  totalScore: () => Object.values(challenges.all()).reduce((s, c) => s + (c.solved ? c.score : 0), 0),
};

/** Badges are computed from existing progress, never stored. */
export function badges({ done, pages, groups }) {
  const byGroup = (g) => { const ids = pages.filter((p) => p.group === g && !p.hidden).map((p) => p.id); return ids.length && ids.every((i) => done.has(i)); };
  const solved = challenges.solvedCount();
  const streak = activity.streak();
  return [
    { id: "first-step", title: "First step", text: "Mark your first page as practiced", earned: done.size >= 1 },
    { id: "ten-pages", title: "Ten down", text: "Practice 10 pages", earned: done.size >= 10 },
    { id: "thirty-pages", title: "Well rounded", text: "Practice 30 pages", earned: done.size >= 30 },
    { id: "group-clear", title: "Area cleared", text: "Finish every page in one area", earned: groups.some((g) => byGroup(g.id)) },
    { id: "locator-pro", title: "Locator pro", text: "Practice the Locator Lab and cheat sheet", earned: done.has("locators") && done.has("locator-cheatsheet") },
    { id: "playwright-fan", title: "Playwright fan", text: "Practice 5 Playwright lab pages", earned: pages.filter((p) => p.group === "playwright" && done.has(p.id)).length >= 5 },
    { id: "challenger", title: "Challenger", text: "Solve your first challenge", earned: solved >= 1 },
    { id: "challenge-six", title: "Problem solver", text: "Solve 6 challenges", earned: solved >= 6 },
    { id: "challenge-all", title: "Flawless", text: "Solve every challenge", earned: solved >= 12 },
    { id: "streak-3", title: "On a roll", text: "Practice 3 days in a row", earned: streak >= 3 },
    { id: "streak-7", title: "Habit formed", text: "Practice 7 days in a row", earned: streak >= 7 },
    { id: "note-taker", title: "Note taker", text: "Save a note on any page", earned: Object.keys(notes.all()).length >= 1 },
    { id: "curator", title: "Curator", text: "Bookmark 3 pages", earned: bookmarks.list().length >= 3 },
  ];
}
