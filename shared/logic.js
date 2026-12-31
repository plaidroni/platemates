// Pure training logic shared by the app, the server and the tests.
// Weights are stored in kg. Dates are local 'YYYY-MM-DD' strings.
import { DEFAULT_WEEK, FOCUS, exInfo } from './catalog.js';

/* ---------- dates ---------- */
const DAY = 864e5;
const toUTC = (d) => { const [y, m, day] = d.split('-').map(Number); return Date.UTC(y, m - 1, day); };
export const addDays = (d, n) => new Date(toUTC(d) + n * DAY).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / DAY);
export const dow = (d) => (new Date(toUTC(d)).getUTCDay() + 6) % 7; // Monday = 0
export const monday = (d) => addDays(d, -dow(d));
export const weekDates = (d) => { const m = monday(d); return Array.from({ length: 7 }, (_, i) => addDays(m, i)); };
export const isDate = (d) => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(toUTC(d)) && addDays(d, 0) === d;
export const todayIn = (tz, now = new Date()) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); }
  catch { return now.toISOString().slice(0, 10); }
};
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/* ---------- units ---------- */
export const LB = 0.45359237;
export const toUnit = (kg, u) => { const v = u === 'lb' ? kg / LB : kg; return Math.round(v * 10) / 10; };
export const fromUnit = (v, u) => Math.round((u === 'lb' ? v * LB : v) * 1000) / 1000;
export const fmtNum = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
export const fmtW = (kg, u) => `${fmtNum(toUnit(kg, u))} ${u}`;

/* ---------- plan ---------- */
// A plan is a list of versions, oldest first: [{ from: date, week: [focus|null x7] }].
// Editing adds a version, so history keeps the plan that was in force at the time.
export const DEFAULT_PLAN = [{ from: '2000-01-01', week: DEFAULT_WEEK }];
export const weekFor = (plan, date) => {
  const list = plan?.length ? plan : DEFAULT_PLAN;
  let cur = list[0];
  for (const v of list) if (v.from <= date) cur = v;
  return cur.week;
};
export const plannedFocus = (plan, date) => weekFor(plan, date)[dow(date)] || null;
export const withPlanVersion = (plan, week, from) =>
  [...(plan?.length ? plan : DEFAULT_PLAN).filter((v) => v.from < from), { from, week }].slice(-40);

/* ---------- sets and scoring ---------- */
export const workSets = (entry) => (entry.sets || []).filter((s) => s.t !== 'warmup');
export const e1rm = (w, r) => (r <= 1 ? w : w * (1 + Math.min(r, 12) / 30));
// One comparable number per set, higher is better.
export const score = (kind, s) =>
  kind === 'weight' ? e1rm(s.w || 0, s.r || 0)
  : kind === 'body' ? (s.w || 0) * 3 + (s.r || 0)
  : (s.r || 0);
export const bestSet = (entry) => {
  const kind = exInfo(entry).kind; let best = null, b = 0;
  for (const s of workSets(entry)) { const v = score(kind, s); if (v > b) { b = v; best = s; } }
  return best && { ...best, score: b };
};
export const setCount = (day) => (day.ex || []).reduce((n, e) => n + workSets(e).length, 0);
export const volume = (day) => (day.ex || []).reduce((n, e) =>
  n + (exInfo(e).kind === 'weight' ? e.sets.reduce((m, s) => m + (s.w || 0) * (s.r || 0), 0) : 0), 0);
export const hasLog = (day) => !!day && !day.deleted && (day.done || setCount(day) > 0);

export const fmtSet = (kind, s, u) =>
  kind === 'weight' ? `${fmtNum(toUnit(s.w || 0, u))} × ${s.r}`
  : kind === 'body' ? (s.w ? `${s.r} with +${fmtW(s.w, u)}` : `${s.r}`)
  : kind === 'time' ? fmtSecs(s.r)
  : `${fmtNum(s.r)} min${s.d ? `, ${fmtDist(s.d, u)}` : ''}`;
export const fmtSecs = (s) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
export const fmtDist = (km, u) => (u === 'lb' ? `${fmtNum(km / 1.609344)} mi` : `${fmtNum(km)} km`);

/* ---------- history ---------- */
// days: { [date]: day }. Returns { [exerciseId]: [{ date, best, sets }] } oldest first, strictly before `before`.
export const buildHistory = (days, before = '9999') => {
  const h = {};
  for (const date of Object.keys(days).sort()) {
    if (date >= before) break;
    const day = days[date];
    if (!day || day.deleted) continue;
    for (const e of day.ex || []) {
      const best = bestSet(e);
      if (best) (h[e.id] ||= []).push({ date, best, sets: workSets(e) });
    }
  }
  return h;
};

/* ---------- smart suggestions ---------- */
export const stepFor = (info, u) => {
  const lower = info.region === 'lower' && info.eq !== 'dumbbell';
  if (u === 'lb') return (lower ? 10 : 5) * LB;
  return lower ? 5 : info.eq === 'dumbbell' ? 2 : 2.5;
};
const roundTo = (kg, info, u) => {
  const inc = u === 'lb' ? (info.eq === 'dumbbell' ? 5 : 2.5) * LB : info.eq === 'dumbbell' ? 1 : 1.25;
  return Math.max(0, Math.round((Math.round(kg / inc) * inc) * 1000) / 1000);
};

// What to aim for today, and why, from the last sessions of this exercise.
export const suggest = (entry, history, date, u) => {
  const info = exInfo(entry), past = history[entry.id] || [], last = past.at(-1);
  const base = { sets: info.sets, lo: info.lo, hi: info.hi };
  if (!last) {
    if (info.kind === 'weight') return { ...base, w: u === 'lb' ? Math.max(1, Math.round((info.start ?? 10) / LB / 5)) * 5 * LB : info.start ?? 10, r: info.hi, why: `First time here. Start light and find a weight you can lift ${info.hi} times with good form.`, move: 'new' };
    return { ...base, w: 0, r: info.lo, why: 'First time here. Whatever you do today is your starting point.', move: 'new' };
  }
  const sets = last.sets, n = Math.max(sets.length, 1), target = Math.max(info.sets, Math.min(n, 6));
  const gap = diffDays(date, last.date);
  const recap = lastText(info.kind, sets, u);

  if (info.kind === 'cardio') {
    const r = Math.min(info.hi * 2, Math.round((last.best.r || info.lo) + 1));
    return { ...base, sets: 1, w: 0, r, why: `You did ${recap} last time. One more minute today.`, move: 'up' };
  }
  if (info.kind === 'time') {
    return { ...base, sets: target, w: 0, r: last.best.r + 5, why: `You held ${recap} last time. Add 5 seconds.`, move: 'up' };
  }
  const minR = Math.min(...sets.map((s) => s.r));
  if (info.kind === 'body') {
    const w = last.best.w || 0;
    if (minR >= info.hi && sets.length >= 2) return { ...base, sets: target, w: roundTo(w + (u === 'lb' ? 5 * LB : 2.5), info, u), r: info.lo, why: `You did ${recap} last time. That is strong enough to add weight.`, move: 'up' };
    return { ...base, sets: target, w, r: minR + 1, why: `You did ${recap} last time. Go for one more rep per set.`, move: 'reps' };
  }

  // Weighted lifts: double progression around the heaviest working weight.
  const w = Math.max(...sets.map((s) => s.w || 0));
  const top = sets.filter((s) => s.w >= w * 0.98);
  const topMin = Math.min(...top.map((s) => s.r)), topMax = Math.max(...top.map((s) => s.r));
  const grind = top.some((s) => s.rir === 0) && topMin < info.lo;

  if (gap >= 21) {
    const lw = roundTo(w * 0.9, info, u);
    return { ...base, sets: target, w: lw, r: Math.min(info.hi, Math.max(info.lo, topMax)), why: `It has been ${Math.round(gap / 7)} weeks. Ease back in a little lighter than ${fmtW(w, u)}.`, move: 'ease' };
  }
  // Stuck means four sessions at the same weight with nothing gained. Once the weight
  // changes, this no longer applies, so it never lowers the weight twice in a row.
  if (past.length >= 4 && topMin < info.hi) {
    const four = past.slice(-4), loads = four.map((p) => Math.max(...p.sets.map((x) => x.w || 0)));
    const flat = loads.every((x) => Math.abs(x - w) <= w * 0.02), gained = Math.max(...four.slice(1).map((p) => p.best.score)) > four[0].best.score * 1.004;
    if (flat && !gained) {
      return { ...base, sets: target, w: roundTo(w * 0.9, info, u), r: info.hi, why: `This one has been stuck for a few sessions. Drop to a lighter weight for ${info.hi} clean reps, then build back up.`, move: 'ease' };
    }
  }
  if (topMin >= info.hi && top.length >= Math.min(2, info.sets)) {
    const nw = roundTo(w + stepFor(info, u), info, u);
    return { ...base, sets: target, w: nw, r: info.lo, why: `You did ${recap} last time. Time to go up to ${fmtW(nw, u)}.`, move: 'up' };
  }
  if (grind) {
    return { ...base, sets: target, w, r: Math.max(1, topMin), why: `${fmtW(w, u)} was a grind last time. Same again, aim for cleaner reps.`, move: 'hold' };
  }
  const r = Math.min(info.hi, Math.max(topMin + 1, info.lo));
  return { ...base, sets: target, w, r, why: `You did ${recap} last time. Same weight, aim for ${r} reps.`, move: 'reps' };
};

const lastText = (kind, sets, u) => {
  if (kind === 'weight') {
    const w = Math.max(...sets.map((s) => s.w || 0));
    const reps = sets.filter((s) => (s.w || 0) >= w * 0.98).map((s) => s.r);
    return `${reps.slice(0, 5).join(', ')} at ${fmtW(w, u)}`;
  }
  return sets.slice(0, 5).map((s) => fmtSet(kind, s, u)).join(', ');
};
export const targetText = (info, s, u) =>
  info.kind === 'cardio' ? `${s.r} min`
  : info.kind === 'time' ? `${s.sets} × ${fmtSecs(s.r)}`
  : info.kind === 'body' ? `${s.sets} × ${s.r}${s.w ? ` with +${fmtW(s.w, u)}` : ''}`
  : `${s.sets} × ${s.r} at ${fmtW(s.w, u)}`;

// The exercise list for a day: what you did last time you trained this, or the starter template.
export const exerciseList = (focus, days, date) => {
  const prev = Object.keys(days).filter((d) => d < date).sort().reverse()
    .find((d) => days[d]?.focus === focus && !days[d].deleted && (days[d].ex || []).some((e) => e.sets?.length));
  if (prev) return days[prev].ex.filter((e) => e.sets?.length).map(({ id, name, kind }) => ({ id, ...(name && { name }), ...(kind && { kind }), sets: [] }));
  return (FOCUS[focus]?.ex || []).map((id) => ({ id, sets: [] }));
};

/* ---------- weeks and streaks ---------- */
export const weekStats = (days, plan, since, date) => {
  const dates = weekDates(date);
  const planned = dates.filter((d) => plannedFocus(plan, d) && (!since || d >= since));
  const done = dates.filter((d) => days[d]?.done && !days[d].deleted);
  return { dates, goal: planned.length, done: done.length, complete: planned.length > 0 && done.length >= planned.length };
};
// Weeks in a row where you did as many workouts as planned. Any day counts, so a
// missed Monday can be made up on Friday. The current week only ever adds.
export const weekStreak = (days, plan, since, today) => {
  let n = weekStats(days, plan, since, today).complete ? 1 : 0;
  let m = addDays(monday(today), -7);
  for (let i = 0; i < 520; i++, m = addDays(m, -7)) {
    if (since && addDays(m, 6) < since) break;
    const w = weekStats(days, plan, since, m);
    if (w.goal === 0 && w.done === 0) { if (since && m < since) break; continue; }
    if (!w.complete) break;
    n++;
  }
  return n;
};
// Snapshot stored with the account so friends and the widget can show it without your full history.
export const makeStats = (days, plan, since, today) => {
  const done = Object.values(days).filter((d) => d.done && !d.deleted);
  return {
    total: done.length,
    streak: weekStreak(days, plan, since, today),
    streakWeek: weekStats(days, plan, since, today).complete ? monday(today) : addDays(monday(today), -7),
  };
};
export const liveStreak = (stats, today) =>
  stats?.streak && stats.streakWeek >= addDays(monday(today), -7) ? stats.streak : 0;

/* ---------- records ---------- */
export const recordFor = (entry, history) => {
  const past = history[entry.id], best = bestSet(entry);
  if (!past?.length || !best) return null;
  const prev = past.reduce((a, p) => (p.best.score > a.score ? p.best : a), { score: 0 });
  if (best.score <= prev.score * 1.004) return null;
  return {
    id: entry.id, name: exInfo(entry).name, kind: exInfo(entry).kind, w: best.w || 0, r: best.r,
    gain: Math.max(1, Math.round((best.score / prev.score - 1) * 100)),
  };
};
export const recordsFor = (day, history) => (day.ex || []).map((e) => recordFor(e, history)).filter(Boolean);

/* ---------- milestones ---------- */
const COUNTS = [1, 5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 365, 500, 750, 1000];
const STREAKS = [2, 4, 8, 12, 20, 26, 39, 52, 78, 104];
// kg moved in total, with something to picture
export const LOADS = [
  [12000, 'a city bus'], [60000, 'a dozen elephants'], [150000, 'a blue whale'], [420000, 'the International Space Station'],
  [1000000, 'a hundred school buses'], [2900000, 'a fueled Saturn V rocket'],
];
const CLUB_LIFTS = ['back-squat', 'bench-press', 'deadlift', 'overhead-press'];
const CLUBS = { lb: [95, 135, 185, 225, 275, 315, 365, 405, 455, 495, 585], kg: [40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 260] };

// { id, title, text, private? } — private ones reveal weights and follow your sharing setting.
export const badgeInfo = (id, u = 'lb') => {
  const [k, a, b, c] = id.split(':');
  if (k === 'count') return { id, big: a, title: a === '1' ? 'First workout' : `${a} workouts`, text: a === '1' ? 'The hardest one is done.' : `That is ${a} times you showed up.` };
  if (k === 'streak') return { id, big: a, title: `${a} weeks in a row`, text: 'Every planned workout, every week.' };
  if (k === 'week') return { id, big: '✓', title: 'Week complete', text: 'You did every workout you planned.' };
  if (k === 'load') { const l = LOADS.find((x) => String(x[0]) === a); return { id, private: true, big: fmtShort(toUnit(+a, u)), title: `${fmtShort(toUnit(+a, u))} ${u} lifted`, text: `All together, that weighs about as much as ${l?.[1] || 'a lot of plates'}.` }; }
  if (k === 'club') return { id, private: true, big: b, title: `${b} ${c} ${exInfo({ id: a }).name.toLowerCase()}`, text: 'A new number on the bar.' };
  return { id, big: '★', title: 'Milestone', text: '' };
};
export const fmtShort = (n) => (n >= 1e6 ? `${fmtNum(n / 1e6)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${fmtNum(n / 1e3)}k` : fmtNum(n));

const totals = (days) => {
  let count = 0, load = 0; const lifts = {};
  for (const d of Object.values(days)) {
    if (!d || d.deleted) continue;
    if (d.done) count++;
    load += volume(d);
    for (const e of d.ex || []) if (CLUB_LIFTS.includes(e.id)) for (const s of e.sets) if (s.r >= 1 && s.w > (lifts[e.id] || 0)) lifts[e.id] = s.w;
  }
  return { count, load, lifts };
};
export const earnedBadges = (days, plan, since, today, u) => {
  const { count, load, lifts } = totals(days), out = [];
  for (const c of COUNTS) if (count >= c) out.push(`count:${c}`);
  const s = weekStreak(days, plan, since, today);
  for (const c of STREAKS) if (s >= c) out.push(`streak:${c}`);
  for (const [kg] of LOADS) if (load >= kg) out.push(`load:${kg}`);
  for (const id of CLUB_LIFTS) for (const c of CLUBS[u]) if (toUnit(lifts[id] || 0, u) >= c) out.push(`club:${id}:${c}:${u}`);
  return out;
};
// Milestones that this day tipped over. Only the biggest of each family.
export const newBadges = (days, date, plan, since, today, u) => {
  const without = { ...days }; delete without[date];
  const seen = new Set(Object.values(without).flatMap((d) => d?.badges || []));
  const before = new Set(earnedBadges(without, plan, since, today, u));
  const fresh = earnedBadges(days, plan, since, today, u).filter((b) => !before.has(b) && !seen.has(b));
  const family = {};
  for (const b of fresh) family[b.split(':').slice(0, b.startsWith('club') ? 2 : 1).join(':')] = b;
  const out = Object.values(family);
  if (monday(date) === monday(today) && weekStats(days, plan, since, date).complete && !weekStats(without, plan, since, date).complete && !out.some((b) => b.startsWith('streak'))) out.push(`week:${monday(date)}`);
  return out;
};
export const nextGoals = (days, plan, since, today, u) => {
  const { count, load } = totals(days), s = weekStreak(days, plan, since, today), out = [];
  const c = COUNTS.find((x) => x > count), k = STREAKS.find((x) => x > s), l = LOADS.find(([x]) => x > load);
  if (c) out.push({ ...badgeInfo(`count:${c}`, u), at: count, of: c, label: `${count} of ${c}` });
  if (k) out.push({ ...badgeInfo(`streak:${k}`, u), at: s, of: k, label: `${s} of ${k}` });
  if (l) out.push({ ...badgeInfo(`load:${l[0]}`, u), at: load, of: l[0], label: `${fmtShort(toUnit(load, u))} of ${fmtShort(toUnit(l[0], u))} ${u}` });
  return out;
};

/* ---------- plates on the bar ---------- */
export const BAR = { lb: 45, kg: 20 };
const PLATES = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };
export const loadBar = (kg, u) => {
  let side = (toUnit(kg, u) - BAR[u]) / 2;
  if (side < 0) return null;
  const plates = [];
  for (const p of PLATES[u]) while (side >= p - 0.01 && plates.length < 12) { plates.push(p); side -= p; }
  return { plates, rest: Math.round(side * 20) / 10 };
};

/* ---------- sharing ---------- */
// Everything a crew member could ever see of a day. Notes, bodyweight, effort and
// full set lists are never part of it. The server stores this next to the full log.
export const pubDay = (day) => ({
  date: day.date, focus: day.focus, done: !!day.done, sets: setCount(day),
  ...(day.start && day.end && { mins: Math.max(1, Math.round((day.end - day.start) / 6e4)) }),
  active: !day.done && day.at ? day.at : 0,
  prs: day.prs || [], badges: day.badges || [], vol: Math.round(volume(day)),
  top: (day.ex || []).map((e) => { const b = bestSet(e), i = exInfo(e); return b && { name: i.name, kind: i.kind, w: b.w || 0, r: b.r, n: workSets(e).length }; }).filter(Boolean),
});
// Cut that down to the level its owner chose.
export const limitPub = (p, level) => {
  if (level === 'everything') return p;
  if (level !== 'highlights') return { date: p.date, focus: p.focus, done: p.done };
  const { vol, top, ...rest } = p;
  return { ...rest, prs: p.prs.map(({ id, name, kind, gain }) => ({ id, name, kind, gain })), badges: p.badges.filter((b) => !badgeInfo(b).private) };
};
export const redactDay = (day, level) => limitPub(pubDay(day), level);

/* ---------- validation ---------- */
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, n) : undefined);
const drop = (o) => { for (const k in o) if (o[k] === undefined || o[k] === '') delete o[k]; return o; };
const KINDS = ['weight', 'body', 'time', 'cardio'];
export const cleanDay = (d, date) => {
  const ex = (Array.isArray(d.ex) ? d.ex : []).slice(0, 30).map((e) => drop({
    id: str(e?.id, 60) || 'exercise', name: str(e?.name, 50), kind: KINDS.includes(e?.kind) ? e.kind : undefined, note: str(e?.note, 280),
    sets: (Array.isArray(e?.sets) ? e.sets : []).slice(0, 30).map((s) => drop({
      w: num(s?.w, 0, 1000) ?? 0, r: num(s?.r, 0, 36000) ?? 0, d: num(s?.d, 0, 1000),
      t: ['warmup', 'drop'].includes(s?.t) ? s.t : undefined, rir: num(s?.rir, 0, 5),
    })),
  }));
  return drop({
    date, focus: typeof d.focus === 'string' && Object.hasOwn(FOCUS, d.focus) ? d.focus : undefined, done: d.done === true, ex,
    start: num(d.start, 0, 4e12), end: num(d.end, 0, 4e12), at: num(d.at, 0, 4e12),
    feel: num(d.feel, 1, 4), bw: num(d.bw, 20, 400), note: str(d.note, 1000), quick: d.quick === true || undefined,
    prs: (Array.isArray(d.prs) ? d.prs : []).slice(0, 30).map((p) => drop({ id: str(p?.id, 60), name: str(p?.name, 50), kind: KINDS.includes(p?.kind) ? p.kind : 'weight', w: num(p?.w, 0, 1000) ?? 0, r: num(p?.r, 0, 36000) ?? 0, gain: num(p?.gain, 1, 999) ?? 1 })),
    badges: (Array.isArray(d.badges) ? d.badges : []).map((b) => str(b, 60)).filter((b) => /^(count|streak|week|load|club):[\w:.-]+$/.test(b || '')).slice(0, 10),
    deleted: d.deleted === true || undefined, updated: num(d.updated, 0, 4e12) ?? 0,
  });
};
export const cleanWeek = (w) => (Array.isArray(w) && w.length === 7 ? w.map((f) => (typeof f === 'string' && Object.hasOwn(FOCUS, f) ? f : null)) : null);
export const cleanPlan = (p) => {
  if (!Array.isArray(p)) return null;
  const out = p.slice(-40).map((v) => ({ from: isDate(v?.from) ? v.from : null, week: cleanWeek(v?.week) })).filter((v) => v.from && v.week);
  return out.length ? out.sort((a, b) => (a.from < b.from ? -1 : 1)) : null;
};

/* ---------- widget ---------- */
export const widgetPayload = ({ days, plan, since, today, units, stats, name, crew = [], nudges = [] }) => {
  const day = days[today], focus = day?.focus || plannedFocus(plan, today), f = focus && FOCUS[focus];
  const wk = weekStats(days, plan, since, today), history = buildHistory(days, today);
  const list = f ? (day?.ex?.length ? day.ex : exerciseList(focus, days, today)) : [];
  const tasks = day?.quick ? [] : list.map((e) => {
    const i = exInfo(e), s = suggest(e, history, today, units), n = workSets(e).length;
    return { name: i.name, target: targetText(i, s, units), sets_done: n, sets_goal: s.sets, done: n >= s.sets || (!!day?.done && n > 0) };
  });
  const status = !f ? 'rest' : day?.done ? 'done' : day && setCount(day) ? 'active' : 'todo';
  let next = null;
  for (let i = 1; i <= 14 && !next; i++) { const d = addDays(today, i), n = plannedFocus(plan, d); if (n) next = { date: d, weekday: WEEKDAYS[dow(d)], title: FOCUS[n].name }; }
  const left = wk.goal - wk.done;
  const message = nudges.length ? `${nudges[0]} is waiting for your workout`
    : status === 'done' ? (wk.complete ? 'Week complete. Enjoy it.' : `Done for today. ${left} to go this week.`)
    : status === 'active' ? 'In progress'
    : status === 'rest' ? (next ? `Rest day. ${next.title} on ${next.weekday}.` : 'Rest day')
    : `${tasks.length} exercises today`;
  return {
    version: 1, date: today, weekday: WEEKDAYS[dow(today)], name, status, title: f ? f.name : 'Rest day', color: f ? f.color : 'steel', message,
    progress: { done: tasks.filter((t) => t.done).length, total: tasks.length }, tasks,
    week: { done: wk.done, goal: wk.goal, days: wk.dates.map((d) => { const x = days[d]?.focus || plannedFocus(plan, d); return { date: d, title: x ? FOCUS[x].short : null, color: x ? FOCUS[x].color : null, done: !!days[d]?.done }; }) },
    streak_weeks: liveStreak(stats, today), next, crew,
  };
};
