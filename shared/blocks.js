// Training blocks: a few weeks with one aim, laid over your normal week.
//   swap  the block has its own week, in place of yours
//   add   your week stays, and the block's main work goes first on two or three days
//   tune  your week and exercises stay, sets and reps change
import { EX, exInfo, FOCUS, readVariant } from './catalog.js';
import { addDays, diffDays, dow, exerciseList, isDate, monday, plannedFocus, weekDates, weekFor, DEFAULT_PLAN } from './logic.js';
import { BRANCHES, SKILLS, skillStates } from './skills.js';

// Slots: 'exercise|sets|low-high'. '>skill' means the next step on the way to that skill,
// and the sets and reps after it apply once you can already do it.
// The first two slots of each day are the main work.
export const BLOCKS = {
  foundations: {
    name: 'Calisthenics base', color: 'green', weeks: 4, goals: ['push-up', 'dip', 'chin-up'],
    about: 'Full-body basics three days a week: push, pull, legs and core, at the step you are on.',
    sessions: [
      ['>push-up|3|8-15', '>chin-up|3|4-8', '>bodyweight-bulgarian-split-squat|3|8-12', '>hollow-hold'],
      ['>dip|3|5-10', 'inverted-row|3|8-12', '>single-leg-glute-bridge|3|10-15', '>tuck-l-sit'],
      ['>chin-up|3|4-8', '>push-up|3|8-15', '>cossack-squat|3|6-10', '>lying-leg-raise|3|8-15'],
    ],
  },
  'first-pull-up': {
    name: 'First pull-up', color: 'violet', weeks: 6, goals: ['pull-up'],
    about: 'Slow negatives, assisted reps with a little less help each week, and the grip and back work around them.',
    sessions: [
      ['>pull-up|4|3-6', 'assisted-pull-up|3|5-8', 'inverted-row|3|8-12', '>hollow-hold'],
      ['negative-pull-up|3|3-5', 'scapular-pull-up|3|6-10', '>push-up|3|8-15', 'hammer-curl|3|8-12'],
      ['assisted-pull-up|4|4-6', 'lat-pulldown|3|8-10', 'dead-hang|3', '>hanging-knee-raise|3|8-12'],
    ],
  },
  'pull-dip': {
    name: 'Pull and dip strength', color: 'yellow', weeks: 4, goals: ['pull-up', 'dip', 'straight-bar-dip'], after: 'chin-up',
    about: 'Low reps and more weight on pull-ups and dips. This is the strength a muscle-up is built on.',
    sessions: [
      ['>pull-up|4|4-6', '>dip|4|5-8', 'barbell-row|3|6-10', '>hanging-leg-raise|3|6-10'],
      ['>straight-bar-dip|3|6-8', '>chin-up|4|5-8', 'inverted-row|3|8-12', '>tuck-l-sit'],
      ['>chest-to-bar-pull-up|4|3-5', '>dip|3|6-10', 'face-pull|3|12-15', '>hanging-leg-raise|3|6-10'],
    ],
  },
  'muscle-up': {
    name: 'Muscle-up', color: 'violet', weeks: 6, goals: ['chest-to-bar-pull-up', 'straight-bar-dip', 'muscle-up'], after: 'pull-up',
    about: 'Pull higher and faster, press out on a straight bar, then put the two together.',
    sessions: [
      ['>chest-to-bar-pull-up|4|3-5', '>straight-bar-dip|3|6-8', '>hanging-leg-raise|3|6-10', 'face-pull|3|12-15'],
      ['>pull-up|4|4-6', '>ring-dip|3|5-8', '>l-sit', '>hollow-hold'],
      ['>muscle-up|5|1-3', '>dip|3|6-10', 'inverted-row|3|8-12', '>toes-to-bar|3|5-8'],
    ],
  },
  handstand: {
    name: 'Handstand', color: 'green', weeks: 6, goals: ['wall-handstand', 'freestanding-handstand'],
    about: 'Balance practice first while you are fresh, then the shoulder strength that holds you up.',
    sessions: [
      ['>freestanding-handstand', '>elevated-pike-push-up|3|6-10', '>hollow-hold', 'y-raise|3|10-15'],
      ['>freestanding-handstand', '>pike-push-up|3|8-12', '>pull-up|3|5-8', 'plank|3'],
      ['>freestanding-handstand', '>elevated-pike-push-up|3|6-10', '>frog-stand', 'shoulder-dislocate|2|10-15'],
    ],
  },
  'handstand-push-up': {
    name: 'Handstand push-up', color: 'green', weeks: 6, goals: ['elevated-pike-push-up', 'wall-handstand-push-up'], after: 'pike-push-up',
    about: 'Overhead pressing through pike push-ups and slow negatives to full reps on the wall.',
    sessions: [
      ['>wall-handstand-push-up|4|3-5', '>freestanding-handstand', 'overhead-press|3|6-8', '>hollow-hold'],
      ['>elevated-pike-push-up|4|6-10', '>dip|3|6-10', '>pull-up|3|5-8', 'lateral-raise|3|12-15'],
      ['>wall-handstand-push-up|3|3-5', '>freestanding-handstand', 'face-pull|3|12-15', '>hanging-knee-raise|3|8-12'],
    ],
  },
  'straight-arm': {
    name: 'Straight-arm base', color: 'black', weeks: 4, goals: ['planche-lean', 'tuck-front-lever', 'german-hang'], after: 'push-up',
    about: 'Gets elbows, wrists and shoulders ready for levers and planche. Short holds, clean positions.',
    sessions: [
      ['>planche-lean', '>tuck-front-lever', 'scapular-pull-up|3|8-12', '>hollow-hold'],
      ['>german-hang', '>frog-stand', '>pseudo-planche-push-up|3|6-10', 'inverted-row|3|8-12'],
      ['>planche-lean', '>tuck-front-lever', '>pull-up|3|5-8', '>tuck-l-sit'],
    ],
  },
  'levers-planche': {
    name: 'Front lever and planche', color: 'red', weeks: 6, goals: ['advanced-tuck-front-lever', 'advanced-tuck-planche'], after: 'tuck-front-lever',
    about: 'One pulling hold and one pushing hold each day, with the strength work that carries them.',
    sessions: [
      ['>front-lever', '>full-planche', '>pull-up|4|4-6', '>dragon-flag|3|3-5'],
      ['>full-planche', '>back-lever', '>pseudo-planche-push-up|3|6-10', 'barbell-row|3|6-10'],
      ['>front-lever', '>full-planche', '>l-sit-pull-up|3|3-5', '>l-sit'],
    ],
  },
  pistol: {
    name: 'Pistol squat', color: 'green', weeks: 4, goals: ['box-pistol-squat', 'pistol-squat'],
    about: 'Single-leg strength, ankle range and hamstrings. Works well on top of an upper-body plan.',
    sessions: [
      ['>pistol-squat|3|4-8', '>nordic-curl|3|3-6', '>cossack-squat|3|6-10', 'single-leg-calf-raise|3|10-15'],
      ['>shrimp-squat|3|4-8', '>single-leg-glute-bridge|3|10-15', 'ankle-mobility|2', '>hollow-hold'],
    ],
  },
  muscle: { name: 'Muscle', color: 'red', weeks: 4, tune: [8, 12], about: 'Your own exercises at 8 to 12 reps, with an extra set as the weeks go on.' },
  strength: { name: 'Strength', color: 'yellow', weeks: 4, tune: [3, 6], about: 'Heavy sets of 3 to 6 on your big lifts. Smaller lifts stay at 8 to 10.' },
  easy: { name: 'Easy week', color: 'steel', weeks: 1, tune: 'easy', about: 'Fewer sets and lighter weights. Good between two hard blocks or when you feel worn down.' },
  normal: { name: 'Normal weeks', color: 'steel', weeks: 2, tune: null, about: 'Your usual plan with nothing added. Use it as a gap between blocks.' },
};
export const PROGRAMS = {
  'road-muscle-up': { name: 'Road to the muscle-up', color: 'violet', about: 'Build pulling and dipping strength, take a breath, then learn the move.', blocks: ['pull-dip', 'easy', 'muscle-up'], goal: 'muscle-up' },
  'zero-pull-up': { name: 'Zero to pull-ups', color: 'green', about: 'Start from the basics and finish with strict pull-ups.', blocks: ['foundations', 'first-pull-up'], goal: 'pull-up' },
  'upside-down': { name: 'Handstand to push-up', color: 'yellow', about: 'Hold a handstand, then press out of one.', blocks: ['handstand', 'easy', 'handstand-push-up'], goal: 'wall-handstand-push-up' },
  statics: { name: 'Levers and planche', color: 'black', about: 'Prepare your joints first, then work up the front lever and planche holds.', blocks: ['straight-arm', 'easy', 'levers-planche'], goal: 'advanced-tuck-front-lever' },
  'size-strength': { name: 'Size, then strength', color: 'red', about: 'Keeps your own exercises. Four weeks for muscle, four for strength, and an easy week.', blocks: ['muscle', 'strength', 'easy'] },
};
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const isBlock = (k) => own(BLOCKS, k);
export const blockInfo = (b) => {
  const t = own(BLOCKS, b.key) ? BLOCKS[b.key] : { name: 'My block', color: own(SKILLS, b.goal) ? BRANCHES[SKILLS[b.goal].branch].color : 'violet', tune: b.tune || null };
  return { ...t, name: b.name || t.name, goals: t.goals || (b.goal ? [b.goal] : []) };
};

/* ---------- where a date falls ---------- */
export const blockEnd = (b) => addDays(b.start, b.weeks * 7 - 1);
const begins = (b) => (b.from > b.start ? b.from : b.start);
export const blockAt = (blocks, date) => (blocks || []).find((b) => begins(b) <= date && date <= blockEnd(b)) || null;
export const blockWeekNo = (b, date) => Math.max(1, Math.min(b.weeks, Math.floor(diffDays(date, b.start) / 7) + 1));
// What a given week of the block is for
export const phaseOf = (b, n) => {
  const t = blockInfo(b);
  if (t.tune === 'easy') return 'Easy';
  if (b.key === 'normal' || b.weeks < 3) return 'Build';
  if (n === b.weeks) return t.goals.length ? 'Test' : 'Easy';
  return n === 1 ? 'Start' : n === b.weeks - 1 ? 'Push' : 'Build';
};
export const PHASE_TEXT = {
  Start: 'Find your level and leave a little in the tank.', Build: 'Add reps or take a little more weight where you can.', Push: 'The hardest week. One more set on the main work.',
  Test: 'Fewer sets on everything else, so you are fresh to test your goal.', Easy: 'Fewer sets and lighter weights, so you come back stronger.',
};
const weekOf = (b, base) => {
  if (b.mode !== 'swap') return base;
  if (b.week) return b.week;
  const n = BLOCKS[b.key]?.sessions?.length || 3, at = n === 2 ? [1, 4] : [0, 2, 4];
  return Array.from({ length: 7 }, (_, i) => (at.includes(i) ? 'calisthenics' : null));
};
// Your plan with the blocks laid over it, in the same shape as any plan.
export const composePlan = (plan, blocks) => {
  if (!blocks?.length) return plan;
  const base = plan?.length ? plan : DEFAULT_PLAN;
  const marks = [...new Set([...base.map((v) => v.from), ...blocks.flatMap((b) => [begins(b), addDays(blockEnd(b), 1)])])].sort();
  return marks.map((from) => { const b = blockAt(blocks, from), week = weekFor(base, from); return { from, week: b ? weekOf(b, week) : week }; });
};

/* ---------- today's exercises ---------- */
// The open step closest to the goal: everything before it is done, and it leads there.
export const stepToward = (st, target) => {
  const path = new Set(), walk = (id) => { if (!path.has(id)) { path.add(id); SKILLS[id].from.forEach(walk); } };
  walk(target);
  const open = [...path].filter((id) => st[id].state === 'open'), same = open.filter((id) => SKILLS[id].branch === SKILLS[target].branch);
  return (same.length ? same : open).sort((a, b) => SKILLS[b].row - SKILLS[a].row)[0] || target;
};
const readSlot = (slot, st) => {
  const [name, sets, range] = slot.split('|'), skill = name[0] === '>' && name.slice(1), rr = range?.split('-').map(Number);
  const id = skill ? (st[skill].state === 'done' ? skill : stepToward(st, skill)) : name, asGiven = !skill || id === skill && st[skill].state === 'done';
  return { id, n: (asGiven && Number(sets)) || SKILLS[id]?.sets || EX[id].sets, ...(asGiven && rr && { rr }) };
};
const memo = new WeakMap();
// The exercise list for a day, with any block applied. `base` is the plan without blocks.
export const listFor = (focus, days, date, blocks, base) => {
  const b = focus && blockAt(blocks, date);
  if (!b) return exerciseList(focus, days, date);
  let cache = memo.get(days); if (!cache) memo.set(days, (cache = new Map()));
  const key = `${focus}|${date}|${JSON.stringify(b)}|${JSON.stringify(weekFor(base, date))}`;
  if (!cache.has(key)) cache.set(key, build(focus, days, date, b, base));
  return cache.get(key).map((e) => ({ ...e, sets: [] }));
};
// On top of your own week a block takes up to three training days, never two in a row.
const spread = (training) => training.reduce((list, d) => (list.length < 3 && (!list.length || diffDays(d, list.at(-1)) >= 2) ? [...list, d] : list), []);
// Which days of a week (0 is Monday) carry the block's own exercises
export const blockDays = (b, base, date) => {
  const t = blockInfo(b), plan = composePlan(base, [b]), week = weekDates(date);
  if (!t.sessions && !b.goal) return [];
  const on = b.mode === 'swap' && t.sessions ? week.filter((d) => plannedFocus(plan, d) === 'calisthenics') : spread(week.filter((d) => plannedFocus(plan, d)));
  return on.map((d) => week.indexOf(d));
};
const build = (focus, days, date, b, base) => {
  const t = blockInfo(b), n = blockWeekNo(b, date), phase = phaseOf(b, n), usual = () => exerciseList(focus, days, date);
  const plan = composePlan(base, [b]), training = weekDates(date).filter((d) => plannedFocus(plan, d));
  const extraDays = spread(training); // the sessions rotate over these from week to week
  const turn = training.filter((d) => d < date).length, spot = extraDays.indexOf(date);
  const past = Object.fromEntries(Object.entries(days).filter(([d]) => d < date)), st = skillStates(past);
  const late = phase === 'Push' || (phase === 'Build' && n > b.weeks / 2), last = phase === 'Test' || phase === 'Easy';
  const scale = (e, i) => ({ ...e, b: 1, n: Math.max(2, e.n + (late && i < 2 ? 1 : last && i > 0 ? -1 : 0)) });
  const unique = (list) => list.filter((e, i) => list.findIndex((x) => x.id === e.id) === i);

  let list;
  const sessions = t.sessions || (b.goal ? [[`>${b.goal}|4|3-6`]] : null);
  if (sessions && b.mode === 'swap' && t.sessions) {
    if (focus !== 'calisthenics') return usual();
    const mine = unique(sessions[turn % sessions.length].map((s) => readSlot(s, st))).map(scale);
    // anything you added yourself on this day last week comes along
    const lastWeek = past[addDays(date, -7)], extra = (blockAt([b], addDays(date, -7)) && lastWeek?.ex || []).filter((e) => !e.b && e.sets?.length).map(({ id, name, kind, gear }) => ({ id, ...(name && { name }), ...(kind && { kind }), ...(gear && { gear }) }));
    return unique([...mine, ...extra]);
  }
  list = usual();
  if (t.tune) list = list.map((e) => {
    const i = exInfo(e), big = i.lo <= 8;
    if (t.tune === 'easy') return { ...e, b: 0, n: Math.max(1, i.sets - 1), easy: 1 };
    const rr = i.kind !== 'weight' ? undefined : t.tune[1] <= 6 ? (big ? t.tune : [8, 10]) : i.lo >= 12 ? [12, 15] : t.tune;
    return { ...e, n: Math.max(2, i.sets + (late && big ? 1 : last ? -1 : 0)), ...(rr && { rr }), ...(last && { easy: 1 }) };
  }).map(({ b: _, ...e }) => e);
  if (sessions && (b.mode === 'add' || !t.sessions) && spot >= 0) {
    const main = sessions[((n - 1) * extraDays.length + spot) % sessions.length].slice(0, 2).map((s) => readSlot(s, st)).map(scale);
    list = unique([...main, ...list]);
  }
  return list;
};

/* ---------- arranging ---------- */
export const newBlock = (key, extra = {}) => ({ id: Math.random().toString(36).slice(2, 10), key, weeks: BLOCKS[key]?.weeks || 4, mode: BLOCKS[key]?.sessions ? 'add' : 'tune', ...extra });
// Finished blocks stay put, the first one still to finish keeps its dates, the rest follow on.
export const packBlocks = (blocks, today) => {
  const out = []; let next = null;
  for (const b of blocks) {
    const nb = next ? { ...b, start: next, from: next } : b;
    out.push(nb);
    if (next || blockEnd(nb) >= today) next = addDays(blockEnd(nb), 1);
  }
  return out;
};
const ordered = (blocks) => [...(blocks || [])].sort((a, b) => (a.start < b.start ? -1 : 1));
// when: 'now' (from today), 'next' (next Monday) or 'last' (after everything else)
export const addBlocks = (blocks, items, when, today) => {
  const list = ordered(blocks), mon = monday(today), tail = list.at(-1), end = tail && blockEnd(tail);
  let start = when === 'now' ? mon : addDays(mon, 7), from = when === 'now' ? today : start;
  if (when === 'last' && end && end >= start) { start = addDays(end, 1); from = start; }
  else if (when === 'last' && end && end >= today) { start = addDays(end, 1); from = start; }
  const before = [], later = [];
  for (const b of list) {
    if (blockEnd(b) < start) before.push(b);
    else if (b.start < start) before.push({ ...b, weeks: Math.round(diffDays(start, b.start) / 7) }); // cut short
    else if (when !== 'now' || begins(b) >= today) later.push(b); // one that started earlier this week is replaced
  }
  const placed = []; for (const b of items) { placed.push({ ...b, start, from }); start = addDays(start, b.weeks * 7); from = start; }
  return packBlocks([...before, ...placed, ...later], today);
};
export const moveBlock = (blocks, id, by, today) => {
  const list = ordered(blocks), i = list.findIndex((b) => b.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= list.length || begins(list[i]) <= today || begins(list[j]) <= today) return blocks;
  const first = list[Math.min(i, j)].start; [list[i], list[j]] = [list[j], list[i]];
  const k = Math.min(i, j); list[k] = { ...list[k], start: first, from: first };
  return packBlocks(list, today);
};
export const editBlock = (blocks, id, patch, today) => packBlocks(ordered(blocks).map((b) => (b.id === id ? { ...b, ...patch } : b)), today);
// Running blocks end today, upcoming ones disappear and the rest move up.
export const removeBlock = (blocks, id, today) => {
  const list = ordered(blocks), i = list.findIndex((b) => b.id === id), b = list[i];
  if (!b) return blocks;
  const weeks = Math.floor(diffDays(today, b.start) / 7), rest = list.filter((x) => x.id !== id);
  if (begins(b) <= today && weeks >= 1) return packBlocks([...list.slice(0, i), { ...b, weeks }, ...moveUp(list.slice(i + 1), addDays(b.start, weeks * 7), today)], today);
  return packBlocks([...rest.slice(0, i), ...moveUp(rest.slice(i), b.start, today)], today);
};
const moveUp = (list, start, today) => list.map((b, i) => { if (i) return b; const s = start < monday(today) ? monday(today) : start; return { ...b, start: s, from: s < today ? today : s }; });

/* ---------- progress ---------- */
export const blockStats = (b, days, plan, today) => {
  let goal = 0, done = 0, sofar = 0; const end = blockEnd(b);
  for (let d = begins(b); d <= end; d = addDays(d, 1)) { const p = !!plannedFocus(plan, d); if (p) { goal++; if (d < today) sofar++; } if (days[d]?.done && !days[d].deleted) done++; }
  return { goal, done, due: sofar };
};
export const cleanBlocks = (list) => {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const b of list.slice(-60)) {
    if (!b || typeof b !== 'object' || !(isBlock(b.key) || b.key === 'custom') || !isDate(b.start) || dow(b.start) !== 0) continue;
    const t = BLOCKS[b.key], weeks = Math.max(1, Math.min(16, Math.round(Number(b.weeks)) || 4)), custom = b.key === 'custom';
    out.push({
      id: String(b.id || '').replace(/[^\w-]/g, '').slice(0, 16) || `b${out.length}`, key: b.key, start: b.start, from: isDate(b.from) && b.from >= b.start ? b.from : b.start, weeks,
      mode: t?.tune !== undefined ? 'tune' : b.mode === 'swap' ? 'swap' : 'add',
      ...(custom && {
        name: String(b.name || 'My block').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 30) || 'My block', ...(own(SKILLS, b.goal) && { goal: b.goal }),
        ...(b.mode === 'swap' && Array.isArray(b.week) && b.week.length === 7 && { week: b.week.map((f) => (own(FOCUS, f) ? f : null)) }),
        ...(b.tune === 'easy' ? { tune: 'easy' } : Array.isArray(b.tune) && b.tune[0] === 3 ? { tune: [3, 6] } : Array.isArray(b.tune) && b.tune[0] === 8 ? { tune: [8, 12] } : {}),
      }),
    });
  }
  out.sort((a, b) => (a.start < b.start ? -1 : 1));
  // never two at once
  return out.filter((b, i) => !out.slice(0, i).some((x) => blockEnd(x) >= begins(b)));
};
