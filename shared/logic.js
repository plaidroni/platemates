// Pure training logic shared by the app, the server and the tests.
// Weights are stored in kg. Dates are local 'YYYY-MM-DD' strings.
import { DEFAULT_WEEK, FOCUS, GEAR, exInfo, readVariant } from './catalog.js';
import { blockAt, blockInfo, blockWeekNo, listFor, phaseOf } from './blocks.js';
import { isHold, midName, SKILLS, skillOf, skillSession, standardText } from './skills.js';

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
// Assisted reps: what you lift yourself goes up as the help comes down. Without knowing your
// bodyweight this assumes 80 kg, which only matters for trading reps against help.
const lifted = (help) => (help <= 60 ? 80 - help : 20 * Math.exp((60 - help) / 20));
// One comparable number per set, higher is better.
export const score = (kind, s) =>
  kind === 'weight' ? e1rm(s.w || 0, s.r || 0)
  : kind === 'body' ? (s.w || 0) * 3 + (s.r || 0)
  : kind === 'assist' ? (s.w ? e1rm(lifted(s.w), s.r || 0) : (s.r || 0) / 100) // no help written down: barely counts
  : (s.r || 0);
export const bestSet = (entry) => {
  const kind = exInfo(entry).kind; let best = null, b = 0;
  for (const s of workSets(entry)) { const v = score(kind, s); if (v > b) { b = v; best = s; } }
  return best && { ...best, score: b };
};
export const setCount = (day) => (day.ex || []).reduce((n, e) => n + workSets(e).length, 0);
export const volume = (day) => (day.ex || []).reduce((n, e) => {
  const i = exInfo(e);
  // one side at a time: both sides were lifted
  return n + (i.kind === 'weight' ? e.sets.reduce((m, s) => m + (s.w || 0) * (s.lr ? s.lr[0] + s.lr[1] : (s.r || 0) * (i.uni ? 2 : 1)), 0) : 0);
}, 0);
export const hasLog = (day) => !!day && !day.deleted && (day.done || setCount(day) > 0);

// lr holds left and right when they differ; r is then the lower of the two
const reps = (s) => (s.lr ? `${s.lr[0]}/${s.lr[1]}` : `${s.r}`);
export const fmtSet = (kind, s, u) =>
  kind === 'weight' ? `${fmtNum(toUnit(s.w || 0, u))} × ${reps(s)}`
  : kind === 'body' ? (s.w ? `${reps(s)} with +${fmtW(s.w, u)}` : reps(s))
  : kind === 'assist' ? (s.w ? `${reps(s)} with ${fmtW(s.w, u)} help` : reps(s))
  : kind === 'time' ? (s.lr ? s.lr.map(fmtSecs).join('/') : fmtSecs(s.r))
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
      if (best) (h[e.id] ||= []).push({ date, best, sets: workSets(e), ...(e.easy && { easy: 1 }) });
    }
  }
  return h;
};

/* ---------- smart suggestions ---------- */
export const stepFor = (info, u) => {
  const light = ['dumbbell', 'kettlebell'].includes(info.eq);
  const lower = info.region === 'lower' && !light && !info.uni;
  if (u === 'lb') return (lower ? 10 : 5) * LB;
  return lower ? 5 : light ? 2 : 2.5;
};
const roundTo = (kg, info, u) => {
  const inc = u === 'lb' ? (info.eq === 'dumbbell' ? 5 : 2.5) * LB : info.eq === 'dumbbell' ? 1 : 1.25;
  return Math.max(0, Math.round((Math.round(kg / inc) * inc) * 1000) / 1000);
};

// What to aim for today, and why, from the last sessions of this exercise.
export const suggest = (entry, history, date, u) => {
  const s = aim(entry, history, date, u);
  // easy weeks in a training block
  return entry.easy && s.w && s.move !== 'new' && exInfo(entry).kind === 'weight'
    ? { ...s, w: roundTo(s.w * 0.85, exInfo(entry), u), r: s.lo, why: 'Easy week. Lighter and fewer sets, so you come back stronger.', move: 'ease' } : s;
};
const aim = (entry, history, date, u) => {
  // a training block can set its own number of sets (n) and rep range (rr)
  const own = exInfo(entry), info = entry.n || entry.rr ? { ...own, sets: entry.n || own.sets, lo: entry.rr?.[0] ?? own.lo, hi: entry.rr?.[1] ?? own.hi } : own;
  const all = history[entry.id] || [], hard = all.filter((p) => !p.easy), past = hard.length ? hard : all, last = past.at(-1);
  const base = { sets: info.sets, lo: info.lo, hi: info.hi };
  if (!last) {
    // a new variation of something you already do: start from what you know
    const v = readVariant(entry.id), usual = v.base !== entry.id && !v.eq && v.uni !== false && (history[v.base] || []).at(-1);
    if (usual && info.kind === 'weight') {
      const w = Math.max(...usual.sets.map((s) => s.w || 0)) * (v.uni ? 0.45 : 1) * (v.style ? 0.85 : 1) * (v.grip || v.pos ? 0.9 : 1);
      return { ...base, w: roundTo(w, info, u), r: info.lo, why: `First time doing it this way. Worked out from your usual ${exInfo({ id: v.base, name: entry.name, kind: entry.kind }).name.toLowerCase()}, on the light side.`, move: 'new' };
    }
    if (info.kind === 'weight') return { ...base, w: u === 'lb' ? Math.max(1, Math.round((info.start ?? 10) / LB / 5)) * 5 * LB : info.start ?? 10, r: info.hi, why: `First time here. Start light and find a weight you can lift ${info.hi} times with good form.`, move: 'new' };
    if (info.kind === 'assist') return { ...base, w: u === 'lb' ? Math.round((info.start ?? 30) / LB / 5) * 5 * LB : info.start ?? 30, r: info.lo, why: `First time here. Set enough help for ${info.lo} to ${info.hi} clean reps. The goal is to need less over time.`, move: 'new' };
    return { ...base, w: 0, r: info.lo, why: 'First time here. Whatever you do today is your starting point.', move: 'new' };
  }
  const sets = last.sets, n = Math.max(sets.length, 1), target = entry.n || Math.max(info.sets, Math.min(n, 6));
  const gap = diffDays(date, last.date);
  const recap = lastText(info.kind, sets, u);

  if (info.kind === 'cardio') {
    const r = Math.min(info.hi * 2, Math.round((last.best.r || info.lo) + 1));
    return { ...base, sets: 1, w: 0, r, why: `You did ${recap} last time. One more minute today.`, move: 'up' };
  }
  // skill steps move on to a harder movement, they do not get heavier or longer for ever
  const step = info.plain && skillOf(entry.id);
  if (step && sets.filter((s) => s.r >= step.r).length >= step.sets) {
    const next = step.to.map(midName), r = Math.max(step.r, isHold(step.id) ? step.r : Math.min(...sets.map((s) => s.r)));
    return { ...base, sets: entry.n || step.sets, w: 0, r, why: `You did ${recap} last time, which meets the standard of ${standardText(step)}.${next.length ? ` It leads to ${next.join(' and ')}.` : ' That is the top of this branch.'}`, move: 'up' };
  }
  if (info.kind === 'time') {
    if (last.best.r < 20) return { ...base, sets: target, w: 0, r: last.best.r + 2, why: `You held ${recap} last time. Add 2 seconds.`, move: 'up' };
    return { ...base, sets: target, w: 0, r: last.best.r + 5, why: `You held ${recap} last time. Add 5 seconds.`, move: 'up' };
  }
  const minR = Math.min(...sets.map((s) => s.r));
  if (info.kind === 'body') {
    const w = last.best.w || 0;
    if (minR >= info.hi && sets.length >= 2) return { ...base, sets: target, w: roundTo(w + (u === 'lb' ? 5 * LB : 2.5), info, u), r: info.lo, why: `You did ${recap} last time. That is strong enough to add weight.`, move: 'up' };
    return { ...base, sets: target, w, r: minR + 1, why: `You did ${recap} last time. Go for one more rep per set.`, move: 'reps' };
  }

  // Assisted: reps first, then take some help away.
  if (info.kind === 'assist') {
    const known = sets.filter((s) => s.w > 0);
    if (!known.length) return { ...base, sets: target, w: u === 'lb' ? 65 * LB : 30, r: info.lo, why: `You did ${recap} last time, without writing down the help. Set it today and the app tracks it coming down.`, move: 'new' };
    const w = Math.min(...known.map((s) => s.w)), best = known.filter((s) => s.w <= w * 1.02), low = Math.min(...best.map((s) => s.r)), nw = roundTo(w - stepFor(info, u), info, u);
    if (gap >= 21) return { ...base, sets: target, w: roundTo(w * 1.15, info, u), r: info.lo, why: `It has been ${Math.round(gap / 7)} weeks. Start with a little more help than ${fmtW(w, u)}.`, move: 'ease' };
    if (low >= info.hi && best.length >= Math.min(2, info.sets)) {
      return nw > 0 ? { ...base, sets: target, w: nw, r: info.lo, why: `You did ${recap} last time. Take some help away: down to ${fmtW(nw, u)}.`, move: 'up' }
        : { ...base, sets: target, w, r: info.lo, why: `You only need ${fmtW(w, u)} of help now. Try your first set without any.`, move: 'up' };
    }
    if (low < info.lo && best.some((s) => s.rir === 0)) return { ...base, sets: target, w, r: Math.max(1, low), why: `${fmtW(w, u)} of help was hard work last time. Keep it there and aim for cleaner reps.`, move: 'hold' };
    const r = Math.min(info.hi, Math.max(low + 1, info.lo));
    return { ...base, sets: target, w, r, why: `You did ${recap} last time. Same help, aim for ${r} reps.`, move: 'reps' };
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
  // a block changed the rep range: work the weight out from what you can already do
  if (entry.rr && (topMin > info.hi + 1 || topMin < info.lo - 1)) {
    const nw = roundTo((e1rm(w, topMin) / (1 + info.hi / 30)) * 0.97, info, u);
    return { ...base, sets: target, w: nw, r: info.hi, why: `This block uses ${info.lo} to ${info.hi} reps. Worked out from your ${recap}.`, move: 'up' };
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
  if (kind === 'assist' && sets.some((s) => s.w > 0)) {
    const w = Math.min(...sets.filter((s) => s.w > 0).map((s) => s.w));
    return `${sets.filter((s) => s.w > 0 && s.w <= w * 1.02).slice(0, 5).map((s) => s.r).join(', ')} with ${fmtW(w, u)} of help`;
  }
  if (kind === 'weight') {
    const w = Math.max(...sets.map((s) => s.w || 0));
    const reps = sets.filter((s) => (s.w || 0) >= w * 0.98).map((s) => s.r);
    return `${reps.slice(0, 5).join(', ')} at ${fmtW(w, u)}`;
  }
  return sets.slice(0, 5).map((s) => fmtSet(kind, s, u)).join(', ');
};
export const targetText = (info, s, u) => {
  const side = info.uni ? ' a side' : '';
  return info.kind === 'cardio' ? `${s.r} min`
    : info.kind === 'time' ? `${s.sets} × ${fmtSecs(s.r)}${side}`
    : info.kind === 'assist' ? `${s.sets} × ${s.r}${side}${s.w ? ` with ${fmtW(s.w, u)} help` : ''}`
    : info.kind === 'body' ? `${s.sets} × ${s.r}${side}${s.w ? ` with +${fmtW(s.w, u)}` : ''}`
    : `${s.sets} × ${s.r}${side} at ${fmtW(s.w, u)}`;
};

// The exercise list for a day: what you did last time you trained this, or the starter template.
export const exerciseList = (focus, days, date) => {
  if (focus === 'calisthenics') {
    // the next steps on the skill tree, plus anything else you did last time
    const past = Object.fromEntries(Object.entries(days).filter(([d]) => d < date)), steps = skillSession(past).map((id) => ({ id, sets: [] }));
    const before = Object.keys(past).sort().reverse().find((d) => past[d]?.focus === focus && !past[d].deleted && past[d].ex?.some((e) => e.sets?.length));
    return [...steps, ...(before ? past[before].ex.filter((e) => e.sets?.length && !e.b && !SKILLS[readVariant(e.id).base]).map(({ id, name, kind, gear }) => ({ id, ...(name && { name }), ...(kind && { kind }), ...(gear && { gear }), sets: [] })) : [])];
  }
  const prev = Object.keys(days).filter((d) => d < date).sort().reverse()
    .find((d) => days[d]?.focus === focus && !days[d].deleted && (days[d].ex || []).some((e) => e.sets?.length));
  // exercises a training block put in are not yours to repeat after it ends
  const mine = prev && days[prev].ex.filter((e) => e.sets?.length && !e.b);
  if (mine?.length) return mine.map(({ id, name, kind, gear }) => ({ id, ...(name && { name }), ...(kind && { kind }), ...(gear && { gear }), sets: [] }));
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
  const info = exInfo(entry), help = info.kind === 'assist', best = bestSet(entry);
  // assisted sets only compare with sets where the help was written down
  const past = (history[entry.id] || []).filter((p) => !help || p.best.w > 0);
  if (!past.length || !best || (help && !best.w)) return null;
  const prev = past.reduce((a, p) => (p.best.score > a.score ? p.best : a), { score: 0 });
  if (best.score <= prev.score * 1.004) return null;
  const less = help ? Math.round((Math.min(...past.map((p) => p.best.w)) - best.w) * 1000) / 1000 : 0;
  return {
    id: entry.id, name: info.name, kind: info.kind, w: best.w || 0, r: best.r,
    gain: Math.max(1, Math.round((best.score / prev.score - 1) * 100)), ...(less > 0.1 && { less }),
  };
};
// 'up 4%', or for assisted moves the help you no longer need
export const gainText = (p, u) => (p.less ? `${fmtW(p.less, u)} less help` : `up ${p.gain}%`);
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
  if (k === 'skill') return { id, big: '★', title: `${exInfo({ id: a }).name} unlocked`, text: 'You met the standard. On to the next step.' };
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
const BARS = { barbell: BAR, ez: { lb: 25, kg: 10 }, trap: { lb: 55, kg: 25 } };
export const isBar = (eq) => Object.hasOwn(BARS, eq);
export const barWeight = (eq, u) => BARS[eq][u];
const PLATES = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };
export const loadBar = (kg, u, eq = 'barbell') => {
  let side = (toUnit(kg, u) - BARS[eq][u]) / 2;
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
const KINDS = ['weight', 'body', 'time', 'cardio', 'assist'];
const flag = (v) => (v ? 1 : undefined);
const range = (v) => { const [a, b] = Array.isArray(v) ? v.map((x) => num(x, 1, 100)) : []; return a && b && b >= a ? [a, b] : undefined; };
// i = set id, at = when it was logged, by = who logged it when that was not you
const sides = (v) => { const [l, r] = Array.isArray(v) ? v.map((x) => num(x, 0, 36000)) : []; return l !== undefined && r !== undefined && l !== r ? [l, r] : undefined; };
export const cleanSet = (s) => drop({
  w: num(s?.w, 0, 1000) ?? 0, r: sides(s?.lr) ? Math.min(...sides(s.lr)) : num(s?.r, 0, 36000) ?? 0, lr: sides(s?.lr), d: num(s?.d, 0, 1000),
  t: ['warmup', 'drop', 'fail'].includes(s?.t) ? s.t : undefined, rir: num(s?.rir, 0, 5),
  i: str(s?.i, 16), at: num(s?.at, 0, 4e12), by: str(s?.by, 32),
});
export const cleanEntry = (e) => drop({ id: str(e?.id, 120) || 'exercise', name: str(e?.name, 50), kind: KINDS.includes(e?.kind) ? e.kind : undefined });
export const cleanDay = (d, date) => {
  const ex = (Array.isArray(d.ex) ? d.ex : []).slice(0, 30).map((e) => drop({
    ...cleanEntry(e), note: str(e?.note, 280), gear: (Array.isArray(e?.gear) && e.gear.filter((g) => typeof g === 'string' && Object.hasOwn(GEAR, g)).slice(0, 9)) || undefined, n: num(e?.n, 1, 10), rr: range(e?.rr), b: flag(e?.b), easy: flag(e?.easy), sets: (Array.isArray(e?.sets) ? e.sets : []).slice(0, 30).map(cleanSet),
  }));
  return drop({
    date, focus: typeof d.focus === 'string' && Object.hasOwn(FOCUS, d.focus) ? d.focus : undefined, done: d.done === true, ex,
    start: num(d.start, 0, 4e12), end: num(d.end, 0, 4e12), at: num(d.at, 0, 4e12),
    feel: num(d.feel, 1, 4), bw: num(d.bw, 20, 400), note: str(d.note, 1000), quick: d.quick === true || undefined,
    prs: (Array.isArray(d.prs) ? d.prs : []).slice(0, 30).map((p) => drop({ id: str(p?.id, 120), name: str(p?.name, 120), kind: KINDS.includes(p?.kind) ? p.kind : 'weight', w: num(p?.w, 0, 1000) ?? 0, r: num(p?.r, 0, 36000) ?? 0, gain: num(p?.gain, 1, 999) ?? 1, less: num(p?.less, 0.1, 500) })),
    badges: (Array.isArray(d.badges) ? d.badges : []).map((b) => str(b, 60)).filter((b) => /^(count|streak|week|load|club|skill):[\w:.-]+$/.test(b || '')).slice(0, 10),
    deleted: d.deleted === true || undefined, opSeq: num(d.opSeq, 0, 1e15), updated: num(d.updated, 0, 4e12) ?? 0,
  });
};
export const cleanWeek = (w) => (Array.isArray(w) && w.length === 7 ? w.map((f) => (typeof f === 'string' && Object.hasOwn(FOCUS, f) ? f : null)) : null);
export const cleanPlan = (p) => {
  if (!Array.isArray(p)) return null;
  const out = p.slice(-40).map((v) => ({ from: isDate(v?.from) ? v.from : null, week: cleanWeek(v?.week) })).filter((v) => v.from && v.week);
  return out.length ? out.sort((a, b) => (a.from < b.from ? -1 : 1)) : null;
};

/* ---------- training together ---------- */
// What people in the same session see of each other. Notes, bodyweight and effort are left out.
export const liveDay = (d) => ({
  date: d.date, focus: d.focus, done: !!d.done, opSeq: d.opSeq || 0,
  ex: (d.ex || []).map(({ id, name, kind, sets }) => ({ id, ...(name && { name }), ...(kind && { kind }), sets: (sets || []).map(({ rir, ...s }) => s) })),
  prs: (d.prs || []).map(({ id, name, gain }) => ({ id, name, gain })),
});
export const cleanCard = (c) => ({
  focus: typeof c?.focus === 'string' && Object.hasOwn(FOCUS, c.focus) ? c.focus : null,
  ex: (Array.isArray(c?.ex) ? c.ex : []).slice(0, 30).map((e) => ({ ...cleanEntry(e), tip: { sets: num(e?.tip?.sets, 1, 20) ?? 3, w: num(e?.tip?.w, 0, 1000) ?? 0, r: num(e?.tip?.r, 0, 36000) ?? 8 } })),
});
export const cleanOp = (o) => {
  const ex = cleanEntry(o?.ex), i = str(o?.i, 16);
  if (o?.k === 'ex') return { k: 'ex', ex };
  if (o?.k === 'del' && i) return { k: 'del', ex, i };
  const set = cleanSet(o?.set); delete set.by;
  if (!(set.r > 0)) return null;
  if (o?.k === 'edit' && i) return { k: 'edit', ex, i, set };
  return o?.k === 'add' && set.i ? { k: 'add', ex, set } : null;
};
// Two different people tapping "log" for the same set land seconds apart. One person entering
// several equal sets in a row is catching up, so those all count.
export const isRepeat = (entry, set, from) => (entry?.sets || []).some((s) => (s.i && s.i === set.i) || (s.by !== from && s.w === set.w && s.r === set.r && String(s.lr) === String(set.lr) && s.t === set.t && s.at && set.at && Math.abs(s.at - set.at) < 20000));
export const applyOp = (ex, op, from) => {
  const has = ex.find((e) => e.id === op.ex.id), list = has ? ex : [...ex, { ...op.ex, sets: [] }];
  const on = (fn) => list.map((e) => (e.id === op.ex.id ? { ...e, sets: fn(e.sets || []) } : e));
  if (op.k === 'add') return isRepeat(has, op.set, from) ? ex : on((s) => [...s, { ...op.set, by: from }]);
  if (op.k === 'edit') return has ? on((s) => s.map((x) => (x.i === op.i ? { ...op.set, i: op.i, at: x.at, by: from } : x))) : ex;
  if (op.k === 'del') return has ? on((s) => s.filter((x) => x.i !== op.i)) : ex;
  return list;
};
// A person's log as everyone should see it: what their phone last saved, plus sets still on their way to it.
export const withOps = (day, ops) => {
  let ex = day.ex;
  for (const o of ops) if (o.seq > (day.opSeq || 0) && o.date === day.date) ex = applyOp(ex, o.op, o.from);
  return { ...day, ex };
};

/* ---------- daily habits ---------- */
export const OZ = 29.5735295625, GAL = OZ * 128;
export const DEFAULT_HABITS = { creatine: true, water: true, goal: Math.round(0.9 * GAL) }; // ml
export const cleanHabits = (h) => (h && typeof h === 'object' ? drop({ creatine: h.creatine === true, water: h.water === true, grams: num(h.grams, 0.5, 50), remind: num(h.remind, 0, 23) ?? 20, goal: Math.round(num(h.goal, 250, 15000) ?? DEFAULT_HABITS.goal) }) : null);
export const cleanHabitAct = (a) => {
  const id = str(a?.id, 20), date = isDate(a?.date) ? a.date : null;
  if (!id || !date) return null;
  if (a.k === 'creatine') return { id, date, k: 'creatine', on: a.on === true };
  const set = num(a.set, 0, 20000), add = num(a.add, -20000, 20000);
  return a.k === 'water' && (set ?? add) !== undefined ? { id, date, k: 'water', ...(set !== undefined ? { set: Math.round(set) } : { add: Math.round(add) }) } : null;
};
export const applyHabit = (row, a) => (a.k === 'creatine'
  ? { ...row, creatine: a.on }
  : { ...row, water: Math.max(0, Math.min(20000, a.set ?? (row.water || 0) + a.add)) });
export const waterDone = (ml, goal) => ml >= goal - 15; // within half an ounce
export const fmtWater = (ml, u) => (u === 'lb' ? `${Math.round(ml / OZ)} oz` : `${fmtNum(Math.round(ml / 100) / 10)} L`);
export const fmtGoal = (ml, u) => (u === 'lb' ? `${Math.round((ml / GAL) * 100) / 100} gal` : `${Math.round(ml / 10) / 100} L`);
export const creatineStreak = (rows, today) => { let n = rows[today]?.creatine ? 1 : 0; for (let d = addDays(today, -1); rows[d]?.creatine; d = addDays(d, -1)) n++; return n; };
// 0 turns the evening check-in off; 8 PM unless you choose otherwise
export const remindHour = (cfg) => (cfg?.creatine ? cfg.remind ?? 20 : 0);
export const creatineDue = (cfg, row, hour) => !!remindHour(cfg) && !row?.creatine && hour >= remindHour(cfg);
export const hourIn = (tz, now = new Date()) => { try { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(now)); } catch { return now.getUTCHours(); } };
export const habitList = (cfg, row, u, hour = 0) => {
  if (!cfg) return [];
  const ml = row?.water || 0, out = [];
  if (cfg.creatine) out.push({ id: 'creatine', name: 'Creatine', done: !!row?.creatine, due: creatineDue(cfg, row, hour), detail: cfg.grams ? `${cfg.grams} g` : '' });
  if (cfg.water) out.push({
    id: 'water', name: 'Water', done: waterDone(ml, cfg.goal), detail: `${fmtWater(ml, u)} of ${fmtGoal(cfg.goal, u)}`,
    amount: u === 'lb' ? Math.round(ml / OZ) : Math.round(ml), goal: u === 'lb' ? Math.round((cfg.goal / OZ) * 10) / 10 : cfg.goal, unit: u === 'lb' ? 'oz' : 'ml', progress: Math.min(1, Math.round((ml / cfg.goal) * 100) / 100),
  });
  return out;
};

/* ---------- widget ---------- */
export const widgetPayload = ({ days, plan, base = plan, blocks = [], since, today, units, stats, name, crew = [], nudges = [], habits = [] }) => {
  const day = days[today], focus = day?.focus || plannedFocus(plan, today), f = focus && FOCUS[focus];
  const wk = weekStats(days, plan, since, today), history = buildHistory(days, today);
  const list = f ? (day?.ex?.length ? day.ex : listFor(focus, days, today, blocks, base)) : [];
  const tasks = day?.quick ? [] : list.map((e) => {
    const i = exInfo(e), s = suggest(e, history, today, units), n = workSets(e).length;
    return { name: i.name, target: targetText(i, s, units), sets_done: n, sets_goal: s.sets, done: n >= s.sets || (!!day?.done && n > 0) };
  });
  const status = !f ? 'rest' : day?.done ? 'done' : day && setCount(day) ? 'active' : 'todo';
  let next = null;
  for (let i = 1; i <= 14 && !next; i++) { const d = addDays(today, i), n = plannedFocus(plan, d); if (n) next = { date: d, weekday: WEEKDAYS[dow(d)], title: FOCUS[n].name }; }
  const left = wk.goal - wk.done;
  const block = blockAt(blocks, today), late = habits.some((h) => h.due);
  const message = nudges.length ? `${nudges[0]} is waiting for your workout`
    : late ? 'Creatine is not checked off yet'
    : status === 'done' ? (wk.complete ? 'Week complete. Enjoy it.' : `Done for today. ${left} to go this week.`)
    : status === 'active' ? 'In progress'
    : status === 'rest' ? (next ? `Rest day. ${next.title} on ${next.weekday}.` : 'Rest day')
    : `${tasks.length} exercises today`;
  return {
    version: 1, date: today, weekday: WEEKDAYS[dow(today)], name, status, title: f ? f.name : 'Rest day', color: f ? f.color : 'steel', message,
    progress: { done: tasks.filter((t) => t.done).length, total: tasks.length }, tasks,
    week: { done: wk.done, goal: wk.goal, days: wk.dates.map((d) => { const x = days[d]?.focus || plannedFocus(plan, d); return { date: d, title: x ? FOCUS[x].short : null, color: x ? FOCUS[x].color : null, done: !!days[d]?.done }; }) },
    habits, streak_weeks: liveStreak(stats, today), next, crew,
    block: block && { name: blockInfo(block).name, week: blockWeekNo(block, today), weeks: block.weeks, phase: phaseOf(block, blockWeekNo(block, today)) },
  };
};
