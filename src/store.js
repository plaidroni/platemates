// App state. Everything is written to this device first and synced in the background,
// so logging never waits for the network.
import { batch, computed, signal } from '@preact/signals';
import { api, hasServer, setToken } from './api.js';
import { disablePush } from './push.js';
import { applyHabit, buildHistory, hasLog, makeStats, plannedFocus, setCount, todayIn, weekStats, weekStreak } from '../shared/logic.js';
import { composePlan, listFor } from '../shared/blocks.js';

const KEY = 'platemates';
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const localToday = () => todayIn(tz);
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

const saved = read(KEY) || {};
const guest = () => ({ name: '', color: 'red', units: /-(US|LR|MM)$/.test(navigator.language) ? 'lb' : 'kg', share: 'highlights', plan: null, habits: null, blocks: null, since: localToday(), crew: null });

export const today = signal(localToday());
export const hour = signal(new Date().getHours());
export const session = signal(saved.token || null);
export const me = signal(saved.me || guest());
export const days = signal(saved.days || {});
export const crewData = signal(saved.crew?.crews ? saved.crew : null);
export const crewTab = signal(saved.crewTab || null); // the crew on screen
export const started = signal(!!saved.started || !!saved.token);
export const widgetKey = signal(saved.widgetKey || null);
export const habits = signal(saved.habits || {}); // { [date]: { creatine, water in ml } }
let habitQueue = saved.habitQueue || []; // check-offs the server has not confirmed
export const hooks = { ops: null, fast: () => false }; // filled in by live.js
export const cursor = () => Object.values(days.value).reduce((n, d) => Math.max(n, d?.opSeq || 0), 0);
export const syncState = signal('idle'); // idle | saving | offline
let dirty = new Set(saved.dirty || []), lastSync = saved.lastSync || 0, seenAt = saved.seenAt || 0;
setToken(session.value);

export const units = computed(() => me.value.units);
export const crews = computed(() => me.value.crews || (me.value.crew ? [{ share: me.value.share, ...me.value.crew }] : []));
// the crew whose plan you train by when you have none of your own
export const planCrew = computed(() => crews.value.find((c) => c.id === me.value.follow) || crews.value[0] || null);
export const basePlan = computed(() => me.value.plan || planCrew.value?.plan || null); // your normal week
export const blocks = computed(() => me.value.blocks || []);
export const plan = computed(() => composePlan(basePlan.value, blocks.value)); // with training blocks laid over it
export const planList = (focus, date) => listFor(focus, days.value, date, blocks.value, basePlan.value);
export const history = computed(() => buildHistory(days.value, today.value));
export const week = computed(() => weekStats(days.value, plan.value, me.value.since, today.value));
export const streak = computed(() => weekStreak(days.value, plan.value, me.value.since, today.value));

let timer;
const persist = () => {
  clearTimeout(timer);
  timer = setTimeout(flush, 150);
};
export const flush = () => {
  clearTimeout(timer);
  const ok = write(KEY, { token: session.value, me: me.value, days: days.value, crew: crewData.value, dirty: [...dirty], lastSync, started: started.value, widgetKey: widgetKey.value, seenAt, crewTab: crewTab.value, habits: habits.value, habitQueue });
  if (!ok) toast('This device is out of storage, so new logs may not be kept offline.');
};
addEventListener('pagehide', flush);

/* ---------- toasts ---------- */
export const toasts = signal([]);
let toastId = 0;
export const toast = (text, opts = {}) => {
  const id = ++toastId;
  toasts.value = [...toasts.value.slice(-1), { id, text, ...opts }];
  setTimeout(() => { toasts.value = toasts.value.filter((t) => t.id !== id); }, opts.ms || 4200);
};
export const celebration = signal(null);

/* ---------- days ---------- */
export const focusOf = (date) => days.value[date]?.focus || plannedFocus(plan.value, date);
export const blankDay = (date) => {
  const d = days.value[date];
  if (d && !d.deleted) return d.ex?.length || !d.focus ? d : { ...d, ex: planList(d.focus, date) };
  const focus = plannedFocus(plan.value, date);
  return { date, focus, done: false, ex: focus ? planList(focus, date) : [], ...(d?.opSeq && { opSeq: d.opSeq }) };
};
export function saveDay(date, change) {
  const next = { ...blankDay(date), ...change, date, updated: Date.now() };
  delete next.deleted;
  days.value = { ...days.value, [date]: next };
  if (date < me.value.since) patchLocal({ since: date });
  dirty.add(date); persist(); schedulePush();
  return next;
}
export function clearDay(date) {
  days.value = { ...days.value, [date]: { date, ex: [], done: false, deleted: true, updated: Date.now(), ...(days.value[date]?.opSeq && { opSeq: days.value[date].opSeq }) } };
  dirty.add(date); persist(); schedulePush();
}
const patchLocal = (p) => { me.value = { ...me.value, ...p }; persist(); };

/* ---------- habits ---------- */
export function habitAct(a) {
  const act = { ...a, id: Math.random().toString(36).slice(2, 12), date: a.date || today.value };
  habits.value = { ...habits.value, [act.date]: applyHabit(habits.value[act.date] || {}, act) };
  if (session.value) habitQueue.push(act);
  persist(); schedulePush();
}
// What the server says, plus anything it has not heard about yet.
function takeHabits(rows) {
  const next = { ...habits.value };
  for (const { date, creatine, water } of rows) next[date] = habitQueue.filter((a) => a.date === date).reduce(applyHabit, { creatine, water });
  habits.value = next;
}
async function pushHabits() {
  while (habitQueue.length) {
    const acts = habitQueue.slice(0, 100), r = await api('POST', '/habits', { acts }), sent = new Set(acts.map((a) => a.id));
    habitQueue = habitQueue.filter((a) => !sent.has(a.id)); takeHabits(r.rows);
  }
}

/* ---------- sync ---------- */
let pushTimer, busy = false, again = false;
const schedulePush = () => { if (session.value) { clearTimeout(pushTimer); pushTimer = setTimeout(sync, hooks.fast() ? 150 : 1200, hooks.fast()); } };

// quick: only send, used while training together
export async function sync(quick = false) {
  if (!session.value || !hasServer) return;
  if (busy) { again = true; return; }
  busy = true; clearTimeout(pushTimer);
  if (dirty.size || habitQueue.length) syncState.value = 'saving';
  try {
    while (dirty.size) {
      const dates = [...dirty].slice(0, 60), sent = dates.map((d) => days.value[d]).filter(Boolean);
      await api('POST', '/days', { days: sent, stats: makeStats(days.value, plan.value, me.value.since, today.value) });
      // keep anything that changed again while we were sending
      for (const d of dates) if (!days.value[d] || sent.find((s) => s.date === d)?.updated === days.value[d].updated) dirty.delete(d);
    }
    await pushHabits();
    if (quick === true) { syncState.value = 'idle'; return; }
    const r = await api('GET', `/sync?since=${lastSync}&cur=${cursor()}`);
    batch(() => {
      const next = { ...days.value }; let changed = false;
      for (const d of r.days) if (!dirty.has(d.date) && (d.updated || 0) > (next[d.date]?.updated || 0)) { next[d.date] = d; changed = true; }
      if (changed) days.value = next;
      const since = [me.value.since, r.me.since, ...Object.keys(next).filter((d) => hasLog(next[d]))].sort()[0];
      me.value = { ...r.me, since };
    });
    takeHabits(r.habits); hooks.ops?.(r.ops);
    lastSync = r.now; syncState.value = 'idle';
  } catch (e) {
    if (e.status === 401) { signOutLocal(true); toast('You were signed out. Sign in again to keep syncing.'); }
    syncState.value = 'offline';
  } finally { busy = false; persist(); if (again) { again = false; schedulePush(); } }
  loadCrew();
}
export async function loadCrew() {
  if (!session.value || !hasServer) return;
  if (!crews.value.length) { crewData.value = null; return; }
  try {
    const c = await api('GET', '/crew');
    crewData.value = c.crew ? c : null; persist(); announce(c);
  } catch { /* keep showing what we had */ }
}
// Tell people about new reactions once.
function announce(c) {
  if (!c.crew) return;
  const mine = c.reactions.filter((r) => r.to_id === me.value.id && r.at > seenAt);
  if (!mine.length) return;
  const names = [...new Set(mine.map((r) => c.people.find((p) => p.id === r.from_id)?.name).filter(Boolean))];
  seenAt = Math.max(...mine.map((r) => r.at)); persist();
  if (names.length) toast(`${names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(' and ')} cheered your workout ${[...new Set(mine.map((r) => r.emoji))].join('')}`, { cheer: true, ms: 6000 });
}

/* ---------- account ---------- */
export function begin() { started.value = true; persist(); }
export function signedIn(r) {
  const wasGuest = !session.value;
  batch(() => {
    const since = me.value.since < r.me.since && Object.values(days.value).some((d) => setCount(d) || d.done) ? me.value.since : r.me.since;
    session.value = r.token; setToken(r.token);
    me.value = { ...r.me, since }; started.value = true;
  });
  if (wasGuest) {
    for (const d of Object.keys(days.value)) dirty.add(d);
    habitQueue = Object.entries(habits.value).flatMap(([date, h]) => [h.creatine && { k: 'creatine', on: true, date }, h.water && { k: 'water', set: h.water, date }]).filter(Boolean).map((a) => ({ ...a, id: Math.random().toString(36).slice(2, 12) }));
  }
  lastSync = 0; flush(); sync();
}
export function signOutLocal(keep = false) {
  batch(() => {
    session.value = null; setToken(null); crewData.value = null; widgetKey.value = null; lastSync = 0;
    if (!keep) { days.value = {}; habits.value = {}; habitQueue = []; me.value = guest(); started.value = false; dirty = new Set(); }
  });
  flush();
}
export async function signOut() {
  if (dirty.size || habitQueue.length) await sync();
  if (dirty.size || habitQueue.length) throw new Error('Some workouts are not saved to your account yet. Connect to the internet, then sign out.');
  await disablePush();
  await api('POST', '/auth/logout').catch(() => {});
  signOutLocal();
}
export async function updateMe(patch) {
  const before = me.value;
  patchLocal(patch);
  if (!session.value) return;
  try { const r = await api('PATCH', '/me', patch); me.value = { ...r.me, since: me.value.since }; persist(); if (crewData.value) loadCrew(); }
  catch (e) { me.value = before; persist(); throw e; }
}
// Changes the training blocks. A workout already opened today but not started picks up the change.
export async function saveBlocks(next) {
  const d = days.value[today.value];
  if (d && !d.deleted && !d.done && !setCount(d)) clearDay(today.value);
  await updateMe({ blocks: next });
}
export const setMe = (m) => { me.value = { ...m, since: me.value.since }; persist(); };
export const setWidgetKey = (k) => { widgetKey.value = k; persist(); };

/* ---------- staying fresh ---------- */
const tick = () => { today.value = localToday(); hour.value = new Date().getHours(); };
const wake = () => { tick(); sync(); };
document.addEventListener('visibilitychange', () => { document.hidden ? flush() : wake(); });
addEventListener('online', () => sync());
let n = 0;
setInterval(() => { if (!document.hidden) { tick(); if (crews.value.length && (n++ % 3 === 0 || (crewData.value?.people?.length || 0) < 40)) loadCrew(); } }, 45000);
if (session.value) { sync(); api('PATCH', '/me', { tz }).catch(() => {}); }

export { tz };
