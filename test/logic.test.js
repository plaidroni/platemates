import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../shared/logic.js';
import * as S from '../shared/skills.js';
import * as B from '../shared/blocks.js';
import { FOCUS, EX, EXERCISES, EQUIPMENT, GROUPS, exInfo, readVariant, variantId } from '../shared/catalog.js';

const T = '2026-12-31'; // a Thursday
const wk = (date, id, sets, extra = {}) => ({ [date]: { date, focus: 'legs', done: true, ex: [{ id, sets }], ...extra } });
const s = (lb, r, x = {}) => ({ w: L.fromUnit(lb, 'lb'), r, ...x });

test('dates and the default plan', () => {
  assert.equal(L.dow(T), 3);
  assert.equal(L.monday(T), '2026-12-28');
  assert.equal(L.addDays(T, 1), '2027-01-01');
  assert.deepEqual(L.weekDates(T).map((d) => L.plannedFocus(null, d)), ['legs', 'chest-tri', 'back-bi', 'legs-arms', null, null, null]);
  assert.equal(L.isDate('2026-02-30'), false);
  assert.equal(L.isDate('2026-02-28'), true);
});
test('templates only use known exercises', () => {
  for (const f of Object.values(FOCUS)) for (const id of f.ex) assert.ok(EX[id], id);
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length);
});
test('the bigger library keeps every earlier exercise and has no clashes', () => {
  assert.ok(EXERCISES.length > 250, String(EXERCISES.length));
  for (const id of ['back-squat', 'dumbbell-row', 'skull-crusher', 'overhead-triceps-extension', 't-bar-row', 'push-up', 'close-grip-bench-press', 'romanian-deadlift', 'rowing-machine', 'ab-wheel']) assert.ok(EX[id], id);
  for (const e of EXERCISES) { assert.ok(e.sets > 0 && e.lo > 0 && e.hi >= e.lo && e.name && (EQUIPMENT[e.eq] || e.eq === 'cardio') && GROUPS[e.group], JSON.stringify(e)); assert.ok(e.kind !== 'weight' || e.start > 0, e.id); }
});
test('variations have their own identity, name and history', () => {
  const id = variantId('leg-extension', { uni: true, eq: 'machine', style: 'paused' });
  assert.equal(id, 'leg-extension~uni~s-paused');
  assert.equal(exInfo({ id }).name, 'Leg extension (one side, paused)'); assert.equal(exInfo({ id }).uni, true);
  assert.equal(variantId('dumbbell-row', { uni: true, eq: 'dumbbell' }), 'dumbbell-row'); // already one side
  assert.deepEqual(readVariant('bench-press~e-dumbbell~g-neutral~zzz~e-__proto__'), { base: 'bench-press', uni: null, eq: 'dumbbell', grip: 'neutral', pos: null, style: null });
  assert.equal(exInfo({ id: 'bench-press~e-band' }).kind, 'body');
  assert.equal(exInfo({ id: 'my-sled~uni', name: 'Sled drag', kind: 'weight' }).name, 'Sled drag (one side)');
  const days = wk('2026-12-24', 'leg-extension', [s(100, 12), s(100, 12)]), h = L.buildHistory(days, T);
  const tip = L.suggest({ id: 'leg-extension~uni' }, h, T, 'lb');
  assert.equal(L.toUnit(tip.w, 'lb'), 45); assert.match(tip.why, /usual leg extension/);
  assert.equal(L.recordFor({ id: 'leg-extension~uni', sets: [s(500, 12)] }, h), null);
});
test('one side at a time: volume counts both, targets use the weaker side', () => {
  const day = (id, sets) => ({ ex: [{ id, sets }] });
  assert.equal(L.volume(day('leg-extension', [{ w: 10, r: 10 }])), 100);
  assert.equal(L.volume(day('leg-extension~uni', [{ w: 10, r: 10 }])), 200);
  assert.equal(L.volume(day('leg-extension~uni', [{ w: 10, r: 8, lr: [10, 8] }])), 180);
  assert.deepEqual(L.cleanSet({ w: 10, r: 99, lr: [10, 8] }), { w: 10, r: 8, lr: [10, 8] });
  assert.deepEqual(L.cleanSet({ w: 10, r: 9, lr: [9, 9] }), { w: 10, r: 9 });
  assert.equal(L.fmtSet('weight', { w: 10, r: 8, lr: [10, 8] }, 'kg'), '10 × 10/8');
  assert.deepEqual(L.loadBar(L.fromUnit(75, 'lb'), 'lb', 'ez').plates, [25]);
});
test('skill tree: every step is real, reachable and consistent', () => {
  const list = Object.values(S.SKILLS), at = new Set();
  assert.ok(list.length >= 75, String(list.length));
  for (const s of list) {
    assert.ok(EX[s.id], s.id); assert.ok(s.cue && s.sets && s.r, s.id); assert.ok(['body', 'time'].includes(EX[s.id].kind), s.id);
    for (const f of s.from) { assert.ok(S.SKILLS[f], `${s.id} needs ${f}`); if (S.SKILLS[f].branch === s.branch) assert.ok(S.SKILLS[f].row < s.row, `${s.id} above ${f}`); }
    const k = `${s.branch} ${s.col},${s.row}`; assert.ok(!at.has(k), k); at.add(k);
    if (EX[s.id].plain) assert.deepEqual([EX[s.id].sets, EX[s.id].hi], [s.sets, s.r], s.id);
  }
  // no loops, and everything can be reached from a step with no requirements
  const seen = new Set(); for (let more = true; more;) { more = false; for (const s of list) if (!seen.has(s.id) && s.from.every((f) => seen.has(f))) { seen.add(s.id); more = true; } }
  assert.equal(seen.size, list.length);
});
const did = (date, ...ex) => ({ [date]: { date, done: true, focus: 'calisthenics', ex: ex.map(([id, ...r]) => ({ id, sets: r.map((n) => ({ w: 0, r: n })) })) } });
test('skill tree unlocks from the log', () => {
  const st = (d) => S.skillStates(d);
  assert.equal(st({})['wall-push-up'].state, 'open'); assert.equal(st({})['push-up'].state, 'locked');
  let d = did('2026-12-01', ['wall-push-up', 15, 15, 14]);
  assert.equal(st(d)['knee-push-up'].state, 'locked'); assert.ok(st(d)['wall-push-up'].near > 0.95);
  d = did('2026-12-01', ['wall-push-up', 15, 15, 15]); assert.equal(st(d)['knee-push-up'].state, 'open');
  // already strong: a harder step marks the ones below it
  d = did('2026-12-01', ['push-up', 20, 15, 12]); assert.equal(st(d)['wall-push-up'].state, 'done'); assert.equal(st(d)['wall-push-up'].own, false); assert.equal(st(d)['diamond-push-up'].state, 'open'); assert.equal(st(d)['planche-lean'].state, 'open');
  // advanced steps need two days, assisted reps never pass a step
  d = did('2026-12-01', ['pull-up', 8, 8, 8]); assert.equal(st(d)['pull-up'].state, 'locked'); assert.equal(st(d)['pull-up'].hits, 1);
  d = { ...d, ...did('2026-12-04', ['pull-up', 9, 8, 8]) }; assert.equal(st(d)['pull-up'].state, 'done'); assert.equal(st(d)['dead-hang'].state, 'done'); assert.equal(st(d)['archer-pull-up'].state, 'open');
  assert.equal(st({ ...did('2026-12-01', ['pull-up~e-band', 9, 9, 9]), ...did('2026-12-02', ['pull-up~e-band', 9, 9, 9]) })['pull-up'].hits, 0);
  // a muscle-up needs both the pull and the press
  assert.equal(st(d)['muscle-up'].state, 'locked');
  d = { ...d, ...did('2026-12-06', ['chest-to-bar-pull-up', 5, 5, 5]), ...did('2026-12-08', ['chest-to-bar-pull-up', 5, 5, 5]) }; assert.equal(st(d)['muscle-up'].state, 'locked');
  d = { ...d, ...did('2026-12-10', ['straight-bar-dip', 6, 6, 6]), ...did('2026-12-12', ['straight-bar-dip', 6, 6, 6]) }; assert.equal(st(d)['muscle-up'].state, 'open');
});
test('skill targets move on instead of adding weight', () => {
  const d = did('2026-12-24', ['knee-push-up', 12, 12, 12]), t = L.suggest({ id: 'knee-push-up' }, L.buildHistory(d), T, 'lb');
  assert.equal(t.w, 0); assert.match(t.why, /leads to incline push-up/);
  assert.deepEqual(L.exerciseList('calisthenics', {}, T).map((e) => e.id), ['dead-hang', 'wall-push-up', 'bodyweight-squat', 'dead-bug']);
  const later = L.exerciseList('calisthenics', { ...d, ...did('2026-12-25', ['knee-push-up', 12, 12, 12], ['dumbbell-curl', 10]) }, T).map((e) => e.id);
  assert.ok(later.includes('incline-push-up') || later.includes('bench-dip')); assert.ok(later.includes('dumbbell-curl')); assert.ok(!later.includes('knee-push-up'));
  assert.equal(L.badgeInfo('skill:pistol-squat').title, 'Pistol squat unlocked');
});
const W = (kg) => L.fromUnit(kg, 'lb');
test('assisted moves: less help is better', () => {
  const day = (date, id, sets, extra = {}) => ({ [date]: { date, done: true, focus: 'back-bi', ex: [{ id, sets, ...extra }] } });
  const A = 'assisted-pull-up', h = (d) => L.buildHistory(d, T), s2 = (lb, r) => ({ w: W(lb), r });
  assert.equal(EX[A].kind, 'assist');
  const d = day('2026-12-24', A, [s2(50, 8), s2(50, 8), s2(50, 8)]);
  const r = L.recordFor({ id: A, sets: [s2(40, 8)] }, h(d)); assert.ok(r); assert.equal(L.gainText(r, 'lb'), '10 lb less help');
  assert.equal(L.recordFor({ id: A, sets: [s2(60, 8)] }, h(d)), null); // more help is not a record
  assert.ok(L.recordFor({ id: A, sets: [s2(50, 10)] }, h(d))); // same help, more reps is
  assert.equal(L.recordFor({ id: A, sets: [s2(45, 7)] }, h(d)).less > 0, true);
  const up = L.suggest({ id: A }, h(day('2026-12-24', A, [s2(50, 10), s2(50, 10), s2(50, 10)])), T, 'lb'); assert.equal(L.toUnit(up.w, 'lb'), 45); assert.match(up.why, /Take some help away/);
  const same = L.suggest({ id: A }, h(d), T, 'lb'); assert.equal(L.toUnit(same.w, 'lb'), 50); assert.equal(same.r, 9);
  // older logs without the help written down never block a record or look like the best ever
  const old = day('2026-12-20', A, [{ w: 0, r: 12 }]); assert.equal(L.recordFor({ id: A, sets: [s2(50, 8)] }, h(old)), null);
  assert.equal(h({ ...old, ...d })[A].reduce((a, p) => (p.best.score > a.score ? p.best : a), { score: 0 }).w, W(50));
  // your own "assisted" exercises and the machine version of a pull-up behave the same way
  assert.equal(exInfo({ id: 'my-assisted-pullups', name: 'Assisted pullups', kind: 'weight' }).kind, 'assist');
  assert.equal(exInfo({ id: 'pull-up~e-machine' }).kind, 'assist'); assert.equal(exInfo({ id: 'dip~e-machine' }).kind, 'assist'); assert.equal(exInfo({ id: 'crunch~e-machine' }).kind, 'body');
  assert.equal(L.volume({ ex: [{ id: A, sets: [s2(50, 8)] }] }), 0);
  assert.equal(L.fmtSet('assist', s2(50, 8), 'lb'), '8 with 50 lb help');
  let prev = 0; for (let w = 120; w > 0; w -= 2) { const v = L.score('assist', { w, r: 6 }); assert.ok(v > prev, `${w}`); prev = v; }
});
const M = '2027-01-04'; // a Monday
test('blocks: every slot and program is real', () => {
  for (const [k, b] of Object.entries(B.BLOCKS)) {
    assert.ok(b.name && b.about && b.weeks, k);
    for (const g of [...(b.goals || []), ...(b.after ? [b.after] : [])]) assert.ok(S.SKILLS[g], `${k} ${g}`);
    for (const day of b.sessions || []) { assert.ok(day.length >= 3); for (const slot of day) { const id = slot.split('|')[0]; assert.ok(id[0] === '>' ? S.SKILLS[id.slice(1)] : EX[id], `${k} ${slot}`); } }
  }
  for (const p of Object.values(B.PROGRAMS)) for (const k of p.blocks) assert.ok(B.BLOCKS[k], k);
});
test('blocks lie over the plan and it comes back afterwards', () => {
  const list = B.addBlocks([], [B.newBlock('first-pull-up', { mode: 'swap' })], 'next', T), p = B.composePlan(null, list);
  assert.equal(list[0].start, M); assert.equal(B.blockEnd(list[0]), '2027-02-14');
  assert.equal(L.plannedFocus(p, '2027-01-04'), 'calisthenics'); assert.equal(L.plannedFocus(p, '2027-01-05'), null); assert.equal(L.plannedFocus(p, '2027-01-08'), 'calisthenics');
  assert.equal(L.plannedFocus(p, '2026-12-28'), 'legs'); assert.equal(L.plannedFocus(p, '2027-02-15'), 'legs');
  const a = B.addBlocks([], [B.newBlock('handstand')], 'next', T); assert.equal(L.plannedFocus(B.composePlan(null, a), M), 'legs');
  assert.deepEqual([1, 2, 5, 6].map((n) => B.phaseOf(a[0], n)), ['Start', 'Build', 'Push', 'Test']);
});
test('blocks: the exercises follow the skill tree and the week', () => {
  const swap = B.addBlocks([], [B.newBlock('first-pull-up', { mode: 'swap' })], 'next', T), ids = (l) => l.map((e) => e.id);
  const day1 = B.listFor('calisthenics', {}, M, swap, null);
  assert.deepEqual(ids(day1), ['dead-hang', 'assisted-pull-up', 'inverted-row', 'dead-bug']); assert.ok(day1.every((e) => e.b && e.n));
  assert.ok(B.listFor('calisthenics', {}, '2027-02-01', swap, null)[1].n > day1[1].n); // pushes later on
  // on top of a Monday to Thursday week: Monday and Wednesday only, your own exercises stay
  const add = B.addBlocks([], [B.newBlock('first-pull-up')], 'next', T), mon = ids(B.listFor('legs', {}, M, add, null));
  assert.deepEqual(mon.slice(0, 3), ['dead-hang', 'assisted-pull-up', 'back-squat']);
  assert.deepEqual(ids(B.listFor('chest-tri', {}, '2027-01-05', add, null)), FOCUS['chest-tri'].ex);
  assert.notEqual(B.listFor('back-bi', {}, '2027-01-06', add, null)[0].id, FOCUS['back-bi'].ex[0]);
  // and they are gone once the block is over
  const logged = { [M]: { date: M, focus: 'legs', done: true, ex: [{ id: 'assisted-pull-up', b: 1, sets: [{ w: 20, r: 5 }] }, { id: 'back-squat', sets: [{ w: 60, r: 8 }] }] } };
  assert.deepEqual(ids(B.listFor('legs', logged, '2027-03-01', add, null)), ['back-squat']);
});
test('blocks: strength and easy weeks change the targets', () => {
  const str = B.addBlocks([], [B.newBlock('strength')], 'next', T), days = wk('2026-12-28', 'back-squat', [s(185, 8), s(185, 8), s(185, 8)]);
  const e = B.listFor('legs', days, M, str, null)[0]; assert.deepEqual(e.rr, [3, 6]);
  const t = L.suggest(e, L.buildHistory(days, M), M, 'lb'); assert.ok(L.toUnit(t.w, 'lb') > 185); assert.equal(t.hi, 6); assert.match(t.why, /This block uses 3 to 6/);
  const easy = B.addBlocks([], [B.newBlock('easy')], 'next', T), x = B.listFor('legs', days, M, easy, null)[0], q = L.suggest(x, L.buildHistory(days, M), M, 'lb');
  assert.ok(L.toUnit(q.w, 'lb') < 185); assert.ok(q.sets < EX['back-squat'].sets);
  // the easy week is not what the next target is built from
  const after = { ...days, [M]: { date: M, focus: 'legs', done: true, ex: [{ id: 'back-squat', easy: 1, sets: [s(155, 6), s(155, 6)] }] } };
  assert.equal(L.toUnit(L.suggest({ id: 'back-squat' }, L.buildHistory(after), '2027-01-11', 'lb').w, 'lb'), 195);
});
test('blocks: adding, moving, editing and ending', () => {
  let l = B.addBlocks([], ['pull-dip', 'easy', 'muscle-up'].map((k) => B.newBlock(k)), 'next', T);
  assert.deepEqual(l.map((b) => b.start), ['2027-01-04', '2027-02-01', '2027-02-08']);
  const [a, e, m] = l.map((b) => b.id);
  l = B.moveBlock(l, m, -1, T); assert.deepEqual(l.map((b) => [b.id, b.start]), [[a, '2027-01-04'], [m, '2027-02-01'], [e, '2027-03-15']]);
  l = B.editBlock(l, a, { weeks: 3 }, T); assert.equal(l[1].start, '2027-01-25');
  const mid = '2027-01-14'; // second week of the first block
  assert.equal(B.moveBlock(l, a, 1, mid), l); // a running block stays where it is
  const now = B.addBlocks(l, [B.newBlock('pistol')], 'next', mid); assert.deepEqual(now.map((b) => [b.key, b.weeks, b.start]), [['pull-dip', 2, '2027-01-04'], ['pistol', 4, '2027-01-18'], ['muscle-up', 6, '2027-02-15'], ['easy', 1, '2027-03-29']]);
  const end = B.addBlocks(l, [B.newBlock('pistol')], 'last', mid); assert.equal(end.at(-1).key, 'pistol'); assert.equal(end.length, 4);
  const gone = B.removeBlock(l, a, mid); assert.deepEqual(gone.map((b) => [b.key, b.weeks, b.start, b.from]), [['pull-dip', 1, '2027-01-04', '2027-01-04'], ['muscle-up', 6, '2027-01-11', mid], ['easy', 1, '2027-02-22', '2027-02-22']]);
  const today = B.addBlocks([], [B.newBlock('handstand')], 'now', '2027-01-01'); assert.deepEqual([today[0].start, today[0].from], ['2026-12-28', '2027-01-01']); assert.equal(B.blockAt(today, '2026-12-30'), null);
  for (const list of [l, now, end, gone]) assert.deepEqual(B.cleanBlocks(list), list); // survives the server unchanged
  assert.deepEqual(B.cleanBlocks([{ key: '__proto__', start: M }, { key: 'custom', start: M, weeks: 99, name: '<b>', mode: 'swap', week: ['legs', 'x'], goal: 'nope' }, { key: 'easy', start: M }, null]).map((b) => [b.key, b.weeks, b.week, b.goal]), [['custom', 16, undefined, undefined]]);
});
test('creatine check-in', () => {
  const on = { creatine: true };
  assert.equal(L.creatineDue(on, {}, 19), false); assert.equal(L.creatineDue(on, {}, 20), true); assert.equal(L.creatineDue(on, { creatine: true }, 22), false);
  assert.equal(L.creatineDue({ creatine: true, remind: 0 }, {}, 23), false); assert.equal(L.creatineDue({ creatine: true, remind: 18 }, undefined, 18), true); assert.equal(L.creatineDue({ creatine: false }, {}, 23), false);
  assert.equal(L.hourIn('America/Los_Angeles', new Date('2027-01-02T04:30:00Z')), 20);
  const p = L.widgetPayload({ days: {}, plan: null, since: T, today: T, units: 'lb', stats: {}, name: 'A', habits: L.habitList({ creatine: true }, {}, 'lb', 21) }); assert.match(p.message, /Creatine/);
});
test('units survive a round trip', () => {
  for (const lb of [45, 47.5, 132.5, 135, 225, 405]) assert.equal(L.toUnit(L.fromUnit(lb, 'lb'), 'lb'), lb);
});
test('changing the plan keeps history', () => {
  const p = L.withPlanVersion(null, ['push', null, null, null, null, null, null], '2026-12-21');
  assert.equal(L.plannedFocus(p, '2026-12-14'), 'legs');
  assert.equal(L.plannedFocus(p, '2026-12-28'), 'push');
});
test('suggestions: up, same weight, ease back, stuck', () => {
  const sug = (days, date = T) => L.suggest({ id: 'bench-press' }, L.buildHistory(days, date), date, 'lb');
  const up = sug(wk('2026-12-24', 'bench-press', [s(135, 8), s(135, 8), s(135, 8)]));
  assert.equal(L.toUnit(up.w, 'lb'), 140); assert.equal(up.r, 6); assert.equal(up.move, 'up');
  const same = sug(wk('2026-12-24', 'bench-press', [s(135, 8), s(135, 7), s(135, 6)]));
  assert.equal(L.toUnit(same.w, 'lb'), 135); assert.equal(same.r, 7);
  assert.equal(sug(wk('2026-11-01', 'bench-press', [s(135, 8)])).move, 'ease');
  const stuck = {};
  for (const [d, r] of [['2026-12-01', 7], ['2026-12-08', 6], ['2026-12-15', 6], ['2026-12-22', 6]]) Object.assign(stuck, wk(d, 'bench-press', [s(185, r), s(185, r)]));
  assert.equal(sug(stuck).move, 'ease');
  // after easing off once, it builds back up instead of dropping again
  const eased = { ...stuck, ...wk('2026-12-26', 'bench-press', [s(167.5, 8), s(167.5, 8)]) };
  assert.equal(sug(eased).move, 'up');
  assert.equal(sug({}).move, 'new');
  // warm-ups never drive the suggestion
  const warm = sug(wk('2026-12-24', 'bench-press', [s(45, 20, { t: 'warmup' }), s(135, 8), s(135, 8)]));
  assert.equal(L.toUnit(warm.w, 'lb'), 140);
});
test('records need history and a real improvement', () => {
  const h = L.buildHistory(wk('2026-12-24', 'bench-press', [s(135, 8)]));
  assert.equal(L.recordFor({ id: 'bench-press', sets: [s(135, 8)] }, h), null);
  assert.equal(L.recordFor({ id: 'bench-press', sets: [s(140, 8)] }, h).gain, 4);
  assert.equal(L.recordFor({ id: 'bench-press', sets: [s(200, 8, { t: 'warmup' })] }, h), null);
  assert.equal(L.recordFor({ id: 'back-squat', sets: [s(300, 8)] }, h), null);
});
const fullWeeks = (n, end = '2026-12-28') => {
  const days = {};
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const d = L.addDays(end, -7 * i + j); days[d] = { date: d, done: true, focus: 'legs', ex: [] }; }
  return days;
};
test('week streaks forgive moved workouts and an unfinished current week', () => {
  assert.equal(L.weekStreak(fullWeeks(3), null, '2026-01-01', T), 3);
  assert.equal(L.weekStreak(fullWeeks(3, '2026-12-21'), null, '2026-01-01', T), 3);
  const moved = fullWeeks(2); delete moved['2026-12-21']; moved['2026-12-26'] = { date: '2026-12-26', done: true, ex: [] };
  assert.equal(L.weekStreak(moved, null, '2026-01-01', T), 2);
  const missed = fullWeeks(3); delete missed['2026-12-21'];
  assert.equal(L.weekStreak(missed, null, '2026-01-01', T), 1);
  // joining midweek does not count earlier days against you
  assert.equal(L.weekStreak({ [T]: { done: true, ex: [] } }, null, T, T), 1);
});
test('a stored streak expires after a missed week', () => {
  const st = L.makeStats(fullWeeks(3), null, '2026-01-01', T);
  assert.equal(L.liveStreak(st, '2027-01-07'), 3);
  assert.equal(L.liveStreak(st, '2027-01-14'), 0);
});
test('milestones fire once', () => {
  const days = fullWeeks(1); 
  const b = L.newBadges(days, T, null, '2026-12-28', T, 'lb');
  assert.ok(b.some((x) => x.startsWith('week')));
  const one = { [T]: { date: T, done: true, ex: [{ id: 'bench-press', sets: [s(225, 1)] }] } };
  const c = L.newBadges(one, T, null, '2026-01-01', T, 'lb');
  assert.ok(c.includes('count:1')); assert.ok(c.includes('club:bench-press:225:lb')); assert.ok(!c.includes('club:bench-press:135:lb'));
});
test('plates per side', () => {
  assert.deepEqual(L.loadBar(L.fromUnit(225, 'lb'), 'lb').plates, [45, 45]);
  assert.deepEqual(L.loadBar(100, 'kg').plates, [25, 15]);
  assert.equal(L.loadBar(10, 'kg'), null);
});
test('sharing levels hide what they promise', () => {
  const day = { date: T, focus: 'legs', done: true, note: 'secret', bw: 80, feel: 1, ex: [{ id: 'bench-press', note: 'secret', sets: [s(225, 5)] }], prs: [{ id: 'bench-press', name: 'Bench press', kind: 'weight', w: 100, r: 5, gain: 3 }], badges: ['count:10', 'club:bench-press:225:lb'] };
  assert.deepEqual(L.redactDay(day, 'checkins'), { date: T, focus: 'legs', done: true });
  const hi = JSON.stringify(L.redactDay(day, 'highlights'));
  assert.ok(!hi.includes('"w"') && !hi.includes('225') && !hi.includes('vol') && hi.includes('count:10'));
  const all = JSON.stringify(L.redactDay(day, 'everything'));
  assert.ok(all.includes('"w"'));
  for (const x of [hi, all]) assert.ok(!x.includes('secret') && !x.includes('bw') && !x.includes('feel'));
});
test('cleanDay bounds hostile input', () => {
  const d = L.cleanDay({ focus: '__proto__', done: 1, ex: [{ id: 'x', sets: [{ w: 1e9, r: NaN, t: 'evil' }] }, null], badges: ['<b>', 'count:5'], evil: 1 }, T);
  assert.equal(d.focus, undefined); assert.equal(d.done, false); assert.equal(d.ex[0].sets[0].w, 1000); assert.equal(d.ex[0].sets[0].r, 0);
  assert.deepEqual(d.badges, ['count:5']); assert.equal(d.evil, undefined);
});
test('sets logged for someone else: applied once, repeats ignored, fixes by id', () => {
  const day = { date: T, opSeq: 4, ex: [{ id: 'bench-press', sets: [{ i: 'a', w: 60, r: 8, at: 1000 }] }] };
  const op = (seq, op) => ({ seq, date: T, from: 'P', op });
  const ex = { id: 'bench-press' };
  const v = L.withOps(day, [op(4, { k: 'add', ex, set: { i: 'old', w: 1, r: 1 } }), op(5, { k: 'add', ex, set: { i: 'b', w: 60, r: 8, at: 9000 } }), op(6, { k: 'add', ex, set: { i: 'c', w: 60, r: 8, at: 99000 } }), op(7, { k: 'edit', ex, i: 'c', set: { w: 60, r: 7 } }), op(8, { k: 'add', ex: { id: 'dip' }, set: { i: 'd', w: 0, r: 5 } })]);
  assert.deepEqual(v.ex[0].sets.map((s) => [s.i, s.r]), [['a', 8], ['c', 7]]);
  assert.equal(v.ex[0].sets[1].by, 'P'); assert.equal(v.ex[1].id, 'dip');
  assert.deepEqual(L.applyOp(v.ex, { k: 'del', ex, i: 'a' }).find((e) => e.id === 'bench-press').sets.map((s) => s.i), ['c']);
  const quick = L.withOps({ ...day, ex: [] }, [1, 2, 3].map((n) => op(4 + n, { k: 'add', ex, set: { i: `q${n}`, w: 60, r: 8, at: n * 1000 } })));
  assert.equal(quick.ex[0].sets.length, 3);
  assert.equal(L.cleanOp({ k: 'add', ex, set: { r: 0, i: 'z' } }), null);
  const shown = JSON.stringify(L.liveDay({ ...day, note: 'secret', bw: 80, feel: 2, ex: [{ ...day.ex[0], note: 'secret' }] }));
  assert.ok(!/secret|bw|feel/.test(shown));
});
test('habits', () => {
  assert.equal(L.fmtGoal(L.DEFAULT_HABITS.goal, 'lb'), '0.9 gal');
  let r = {}; for (const a of [{ k: 'creatine', on: true }, { k: 'water', add: 16 * L.OZ }, { k: 'water', add: -9999 }, { k: 'water', add: 100 * L.OZ }]) r = L.applyHabit(r, a);
  const [c, w] = L.habitList(L.DEFAULT_HABITS, r, 'lb');
  assert.equal(c.done, true); assert.equal(w.done, false); assert.equal(w.amount, 100); assert.equal(w.goal, 115.2);
  assert.equal(L.waterDone(115 * L.OZ, L.DEFAULT_HABITS.goal), true);
  assert.equal(L.creatineStreak({ '2026-12-30': { creatine: true }, '2026-12-29': { creatine: true } }, T), 2);
});
test('widget payload', () => {
  const p = L.widgetPayload({ days: {}, plan: null, since: '2026-12-28', today: T, units: 'lb', stats: {}, name: 'A' });
  assert.equal(p.status, 'todo'); assert.equal(p.title, 'Legs and arms'); assert.equal(p.tasks.length, 5); assert.equal(p.next.weekday, 'Monday');
  assert.equal(L.widgetPayload({ days: {}, plan: null, since: T, today: '2027-01-01', units: 'lb', stats: {}, name: 'A' }).status, 'rest');
});
