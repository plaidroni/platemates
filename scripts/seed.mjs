// Fills a local server with sample people so you can try the app: npm run seed
import { FOCUS, exInfo } from '../shared/catalog.js';
import { addDays, buildHistory, exerciseList, makeStats, monday, newBadges, plannedFocus, recordsFor, suggest, todayIn } from '../shared/logic.js';
import { deriveKey } from './derive.mjs';
const API = process.env.API || 'http://127.0.0.1:8787';
const call = async (m, p, b, t) => { const r = await fetch(API + p, { method: m, headers: { 'Content-Type': 'application/json', ...(t && { Authorization: `Bearer ${t}` }) }, body: b && JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(`${p}: ${j.error}`); return j; };
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, today = todayIn(tz);
let rnd = 7; const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);

export async function person({ name, color, weeks, skip = 0, trainedToday, invite, share }) {
  const username = name.toLowerCase(), since = addDays(monday(today), -7 * weeks);
  const r = await call('POST', '/auth/signup', { username, name, color, units: 'lb', tz, since, invite, key: await deriveKey(username, 'password123') });
  const days = {};
  for (let d = since; d <= today; d = addDays(d, 1)) {
    const focus = plannedFocus(null, d);
    if (!focus || (d === today && !trainedToday) || (d < today && rand() < skip)) continue;
    const h = buildHistory(days, d), start = Date.parse(`${d}T17:30:00Z`);
    const day = { date: d, focus, done: true, start, end: start + (45 + rand() * 25) * 6e4, updated: start,
      ex: exerciseList(focus, days, d).map((e) => { const s = suggest(e, h, d, 'lb'), i = exInfo(e), boost = h[e.id] ? 1 : 3; return { ...e, sets: Array.from({ length: s.sets }, (_, k) => ({ w: i.kind === 'weight' ? s.w * boost : 0, r: Math.max(3, Math.min(i.hi, s.r + (rand() < 0.45 ? 1 : -1) - (k > 1 ? 1 : 0))) })) }; }) };
    day.prs = recordsFor(day, h); days[d] = day;
    day.badges = newBadges(days, d, null, since, d, 'lb');
  }
  const list = Object.values(days);
  for (let i = 0; i < list.length; i += 50) await call('POST', '/days', { days: list.slice(i, i + 50), stats: makeStats(days, null, since, today) }, r.token);
  if (share) await call('PATCH', '/me', { share }, r.token);
  return r;
}
const me = await person({ name: 'Sam', color: 'red', weeks: 6, skip: 0.04 });
const crew = (await call('POST', '/crew', { name: 'Garage gym' }, me.token)).me.crew;
const a = await person({ name: 'Priya', color: 'blue', weeks: 5, trainedToday: true, invite: crew.code });
const b = await person({ name: 'Marcus', color: 'green', weeks: 4, skip: 0.2, invite: crew.code, share: 'everything' });
const c = await person({ name: 'Joel', color: 'violet', weeks: 2, skip: 0.3, invite: crew.code, share: 'checkins' });
const last = addDays(today, -1);
for (const [p, e] of [[a, '🔥'], [b, '👏'], [c, '🔥']]) await call('POST', '/react', { to: me.me.id, date: plannedFocus(null, last) ? last : addDays(monday(today), 2), emoji: e }, p.token).catch(() => {});
await call('POST', '/nudge', { to: me.me.id }, a.token).catch(() => {});
console.log(JSON.stringify({ username: 'sam', password: 'password123', invite: crew.code, crewMates: 3, trained: FOCUS[plannedFocus(null, today)]?.name || 'rest day' }));
