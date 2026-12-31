// Ready-to-paste Home Screen widget for the free Scriptable app on iPhone.
export const widgetScript = (url, key, appUrl) => `// Platemates widget. Your key is inside, so keep this script to yourself.
const API = ${JSON.stringify(`${url}/widget`)};
const KEY = ${JSON.stringify(key)};
const APP = ${JSON.stringify(appUrl)};
const C = { red: "#D92D27", blue: "#1F5BD8", yellow: "#F5B80B", green: "#128750", violet: "#7A4BD6", black: "#39435E", steel: "#8693AB" };
const fm = FileManager.local(), cache = fm.joinPath(fm.cacheDirectory(), "platemates.json");
const SELF = URLScheme.forRunningScript();

async function ask(body) {
  const r = new Request(API); r.headers = { Authorization: "Bearer " + KEY, "Content-Type": "application/json" }; r.timeoutInterval = 12;
  if (body) { r.method = "POST"; r.body = JSON.stringify(body); }
  const d = await r.loadJSON();
  if (d.error) throw new Error(d.error);
  fm.writeString(cache, JSON.stringify(d));
  return d;
}
async function choose(d, only) {
  const a = new Alert(), acts = []; a.title = only === "water" ? "Water" : "Platemates";
  const add = (label, body) => { a.addAction(label); acts.push(body); };
  for (const h of d.habits || []) {
    if (only && h.id !== only) continue;
    if (h.id === "creatine") add(h.done ? "Undo creatine" : "Creatine taken", { habit: "creatine", done: !h.done });
    if (h.id === "water") {
      a.message = h.detail;
      for (const n of h.unit === "oz" ? [8, 16, 24] : [250, 500, 750]) add("+" + n + " " + h.unit, { habit: "water", add: n, unit: h.unit });
      if (!h.done) add("Full goal done", { habit: "water", done: true });
    }
  }
  if (!only) add("Open Platemates", null);
  a.addCancelAction("Cancel");
  const i = await a.presentSheet();
  if (i < 0) return d;
  if (acts[i] === null) { Safari.open(APP); return d; }
  return ask(acts[i]);
}

let d;
try {
  const tapped = config.runsInWidget ? null : args.queryParameters.habit;
  d = tapped === "creatine" ? await ask({ habit: "creatine" }) : await ask();
  if (!config.runsInWidget && tapped !== "creatine") d = await choose(d, tapped);
} catch (e) {
  if (!config.runsInWidget) { const a = new Alert(); a.title = "Not saved"; a.message = String(e.message); await a.presentAlert(); }
  d = fm.fileExists(cache) ? JSON.parse(fm.readString(cache)) : { title: "Platemates", message: "Could not load. " + e.message, color: "steel", tasks: [], habits: [], week: { days: [], done: 0, goal: 0 }, progress: {} };
}

const ink = Color.dynamic(new Color("#131A2E"), new Color("#EEF2FA"));
const soft = Color.dynamic(new Color("#56607A"), new Color("#A3AEC6"));
const family = config.widgetFamily || "medium", small = family === "small", large = family === "large";
const w = new ListWidget();
w.backgroundColor = Color.dynamic(new Color("#FFFFFF"), new Color("#1D2539"));
w.url = small ? SELF : APP; w.setPadding(14, 14, 14, 14);
const say = (s, t, size, color, bold) => { const x = s.addText(String(t)); x.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size); x.textColor = color; x.lineLimit = 1; x.minimumScaleFactor = 0.7; return x; };
const plate = (color, done) => {
  const c = new DrawContext(); c.size = new Size(60, 60); c.opaque = false; c.respectScreenScale = true;
  if (done) { c.setFillColor(new Color(C[color])); c.fillEllipse(new Rect(2, 2, 56, 56)); c.setFillColor(Color.white()); c.fillEllipse(new Rect(20, 20, 20, 20)); }
  else { c.setStrokeColor(new Color(color ? C[color] : "#AEB8C8", color ? 1 : 0.5)); c.setLineWidth(color ? 7 : 4); const p = color ? 6 : 22; c.strokeEllipse(new Rect(p, p, 60 - 2 * p, 60 - 2 * p)); }
  return c.getImage();
};
const dot = (s, color, done, size) => { const m = s.addImage(plate(color, done)); m.imageSize = new Size(size, size); };
const head = w.addStack(); head.centerAlignContent();
dot(head, d.color, d.status === "done", 22); head.addSpacer(7);
say(head, d.title, 17, ink, true);
w.addSpacer(2); say(w, d.message, 12, soft);
w.addSpacer(6);
const habits = d.habits || [];
if (!small) {
  for (const t of d.tasks.slice(0, large ? 8 : habits.length ? 1 : 3)) {
    const row = w.addStack(); row.centerAlignContent();
    dot(row, d.color, t.done, 12); row.addSpacer(6);
    say(row, t.name, 13, t.done ? soft : ink); row.addSpacer(); say(row, t.done ? "done" : t.target, 12, soft); w.addSpacer(3);
  }
} else if (d.tasks.length) { say(w, d.status === "done" ? "All done" : d.progress.done + " of " + d.progress.total + " exercises", 13, ink); w.addSpacer(3); }
if (large) w.addSpacer(6);
for (const h of habits) {
  const row = w.addStack(); row.centerAlignContent();
  if (!small) row.url = SELF + (SELF.includes("?") ? "&" : "?") + "habit=" + h.id;
  dot(row, h.id === "water" ? "blue" : "violet", h.done, small ? 13 : 18); row.addSpacer(6);
  say(row, h.name, 13, ink, !h.done);
  if (!small) { row.addSpacer(); say(row, h.id === "creatine" ? (h.done ? "taken" : "tap to check off") : h.detail, 12, soft); }
  w.addSpacer(small ? 2 : 4);
}
w.addSpacer();
const bar = w.addStack(); bar.centerAlignContent();
for (const x of d.week.days) { dot(bar, x.color, x.done, small ? 13 : 17); bar.addSpacer(small ? 3 : 5); }
if (!small) { bar.addSpacer(); say(bar, d.week.done + " of " + d.week.goal + " this week", 12, soft); }
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
Script.setWidget(w);
if (!config.runsInWidget) await w.presentMedium();
Script.complete();
`;
