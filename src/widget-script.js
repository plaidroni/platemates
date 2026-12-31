// Ready-to-paste Home Screen widget for the free Scriptable app on iPhone.
export const widgetScript = (url, key, appUrl) => `// Platemates widget. Your key is inside, so keep this script to yourself.
const API = ${JSON.stringify(`${url}/widget`)};
const KEY = ${JSON.stringify(key)};
const APP = ${JSON.stringify(appUrl)};
const C = { red: "#D92D27", blue: "#1F5BD8", yellow: "#F5B80B", green: "#128750", violet: "#7A4BD6", black: "#39435E", steel: "#8693AB" };
const fm = FileManager.local(), cache = fm.joinPath(fm.cacheDirectory(), "platemates.json");
let d;
try {
  const r = new Request(API); r.headers = { Authorization: "Bearer " + KEY }; r.timeoutInterval = 12;
  d = await r.loadJSON();
  if (d.error) throw new Error(d.error);
  fm.writeString(cache, JSON.stringify(d));
} catch (e) { d = fm.fileExists(cache) ? JSON.parse(fm.readString(cache)) : { title: "Platemates", message: "Could not load. " + e.message, color: "steel", tasks: [], week: { days: [], done: 0, goal: 0 }, progress: {} }; }

const ink = Color.dynamic(new Color("#131A2E"), new Color("#EEF2FA"));
const soft = Color.dynamic(new Color("#56607A"), new Color("#A3AEC6"));
const small = config.widgetFamily === "small", large = config.widgetFamily === "large";
const w = new ListWidget();
w.backgroundColor = Color.dynamic(new Color("#FFFFFF"), new Color("#1D2539"));
w.url = APP; w.setPadding(14, 14, 14, 14);
const say = (s, t, size, color, bold) => { const x = s.addText(String(t)); x.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size); x.textColor = color; x.lineLimit = size > 15 ? 2 : 1; x.minimumScaleFactor = 0.7; return x; };
const plate = (color, done, size) => {
  const c = new DrawContext(); c.size = new Size(60, 60); c.opaque = false; c.respectScreenScale = true;
  if (done) { c.setFillColor(new Color(C[color])); c.fillEllipse(new Rect(2, 2, 56, 56)); c.setFillColor(Color.white()); c.fillEllipse(new Rect(20, 20, 20, 20)); }
  else { c.setStrokeColor(new Color(color ? C[color] : "#AEB8C8", color ? 1 : 0.5)); c.setLineWidth(color ? 7 : 4); const p = color ? 6 : 22; c.strokeEllipse(new Rect(p, p, 60 - 2 * p, 60 - 2 * p)); }
  return c.getImage();
};
const head = w.addStack(); head.centerAlignContent();
const i = head.addImage(plate(d.color, d.status === "done", 22)); i.imageSize = new Size(22, 22); head.addSpacer(7);
say(head, d.title, 17, ink, true);
w.addSpacer(3); say(w, d.message, 12, soft);
w.addSpacer(8);
if (!small || !d.tasks.length) {
  for (const t of d.tasks.slice(0, large ? 8 : 3)) {
    const row = w.addStack(); row.centerAlignContent();
    const m = row.addImage(plate(d.color, t.done, 12)); m.imageSize = new Size(12, 12); row.addSpacer(6);
    say(row, t.name, 13, t.done ? soft : ink); row.addSpacer(); say(row, t.done ? "done" : t.target, 12, soft); w.addSpacer(3);
  }
} else say(w, d.status === "done" ? "All done" : d.progress.done + " of " + d.progress.total + " exercises", 13, ink);
w.addSpacer();
const bar = w.addStack(); bar.centerAlignContent();
for (const x of d.week.days) { const p = bar.addImage(plate(x.color, x.done, 16)); p.imageSize = new Size(small ? 14 : 18, small ? 14 : 18); bar.addSpacer(small ? 3 : 5); }
if (!small) { bar.addSpacer(); say(bar, d.week.done + " of " + d.week.goal + " this week", 12, soft); }
w.refreshAfterDate = new Date(Date.now() + 20 * 60 * 1000);
Script.setWidget(w);
if (!config.runsInWidget) await w.presentMedium();
Script.complete();
`;
