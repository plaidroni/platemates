// Training together. While you are in a session this asks the server every couple of
// seconds what changed. Your own phone is the only one that writes your log: sets that
// others enter for you arrive as numbered notes, and are added here exactly once.
import { computed, effect, signal } from '@preact/signals';
import { applyOp, buildHistory, exerciseList, setCount, suggest, withOps } from '../shared/logic.js';
import { exInfo } from '../shared/catalog.js';
import { api, hasServer } from './api.js';
import { blankDay, crewData, crews, cursor, days, hooks, loadCrew, me, plan, saveDay, session, today, toast, units } from './store.js';
import { commit, logSet, setId } from './log.js';
import { go, route } from './ui.jsx';
import { burst } from './confetti.js';

export const live = signal(null); // { id, people, ops }
export const liveTab = signal(null); // whose log is on screen, null for your own
let tag = '', out = [], timer = 0, polling = false, gen = 0;

export const nameOf = (id) => (live.value?.people || crewData.value?.people || []).find((p) => p.id === id)?.name || crewData.value?.people?.find((p) => p.id === id)?.name || 'A friend';
export const mates = computed(() => (live.value?.people || []).filter((p) => p.id !== me.value.id));
// Sessions in your crew that you could join
export const openSessions = computed(() => {
  const c = crewData.value, by = {};
  if (!c?.live) return [];
  for (const m of c.live) if (m.u !== me.value.id && m.id !== live.value?.id) (by[m.id] ||= []).push(c.people.find((p) => p.id === m.u)?.name || 'A friend');
  return Object.entries(by).map(([id, names]) => ({ id, names }));
});
export const nameList = (n) => (n.length > 2 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n.join(' and '));

// Someone's log right now, including sets their phone has not picked up yet.
export function viewOf(p) {
  const card = p.card.ex.map(({ tip, ...e }) => ({ ...e, sets: [] }));
  const day = p.day ? { ...p.day, ex: p.day.ex.length ? p.day.ex : card } : { date: p.date, focus: p.card.focus, done: false, ex: card, prs: [], opSeq: p.opSeq };
  return withOps(day, live.value.ops.filter((o) => o.to === p.id));
}
export const tipOf = (p, e) => { const i = exInfo(e); return p.card.ex.find((x) => x.id === e.id)?.tip || { sets: i.sets, w: i.start || 0, r: i.lo }; };

/* ---------- sets logged for you ---------- */
function applyMine(ops) {
  for (const o of [...ops].sort((a, b) => a.seq - b.seq)) {
    if (o.to !== me.value.id || o.seq <= cursor() || !o.op) continue;
    const extra = { opSeq: o.seq }, by = { id: o.from, name: nameOf(o.from) };
    if (o.op.k === 'add') logSet(o.date, o.op.ex, o.op.set, { by, extra });
    else {
      const ex = blankDay(o.date).ex, next = applyOp(ex, o.op, o.from);
      commit(o.date, next, extra);
      if (o.op.k !== 'ex') toast(`${by.name} ${o.op.k === 'del' ? 'removed' : 'changed'} a set of ${exInfo(o.op.ex).name.toLowerCase()} for you.`);
    }
  }
}
hooks.ops = applyMine;
hooks.fast = () => !!live.value;

/* ---------- keeping up ---------- */
function take(v) {
  if (v.same) return;
  const before = live.value;
  if (!v.id) { applyMine(v.ops); if (before) { toast('The session has ended.'); end(); } return; }
  for (const p of v.people) out = out.filter((o) => o.to !== p.id || o.seq > p.opSeq);
  const have = new Set(v.ops.map((o) => o.seq));
  tag = v.tag || '';
  live.value = { id: v.id, people: v.people, ops: [...v.ops, ...out.filter((o) => !have.has(o.seq))] };
  applyMine(v.ops);
  if (!v.people.some((p) => p.id === liveTab.value)) liveTab.value = null;
  if (before?.id !== v.id) return;
  for (const p of v.people) {
    if (p.id === me.value.id) continue;
    const old = before.people.find((x) => x.id === p.id);
    if (!old) { toast(`${p.name} joined.`); continue; }
    const best = p.day?.prs.find((r) => !old.day?.prs.some((x) => x.id === r.id));
    if (best) { burst(null, 46); toast(`${p.name} hit a new best on ${best.name.toLowerCase()}, up ${best.gain}%`, { star: true }); }
    else if (p.day?.done && !old.day?.done) toast(`${p.name} finished.`);
  }
  for (const p of before.people) if (p.id !== me.value.id && !v.people.some((x) => x.id === p.id)) toast(`${p.name} left.`);
}
export async function poll() {
  if (polling || !session.value || !crews.value.length || !hasServer) return;
  polling = true; const g = gen;
  try { const v = await api('GET', `/live?cur=${cursor()}&tag=${tag}`); if (g === gen) take(v); } catch { /* try again on the next round */ } finally { polling = false; loop(); }
}
function loop() {
  clearTimeout(timer);
  if (live.value && !document.hidden) timer = setTimeout(poll, route.value[0] === 'day' ? 2000 : 8000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && live.value) poll(); });
// after a reload, pick the session up again
effect(() => { const c = crewData.value; if (c?.live?.some((m) => m.u === me.peek().id) && !live.peek()) queueMicrotask(poll); });

/* ---------- what others see of your plan for today ---------- */
const myCard = (date) => {
  const day = blankDay(date), h = buildHistory(days.value, date), u = units.value;
  return { focus: day.focus, ex: day.ex.map((e) => { const s = suggest(e, h, date, u); return { id: e.id, name: e.name, kind: e.kind, tip: { sets: s.sets, w: s.w, r: s.r } }; }) };
};
let sentCard = '';
effect(() => {
  const l = live.value, mine = l?.people.find((p) => p.id === me.value.id);
  if (!mine || !days.value) return;
  const day = blankDay(mine.date), key = `${l.id}|${day.focus}|${day.ex.map((e) => e.id).join()}`;
  if (key === sentCard) return;
  const first = !sentCard; sentCard = key;
  if (!first) api('POST', '/live/card', { card: myCard(mine.date) }).catch(() => { sentCard = 'retry'; });
});

/* ---------- joining, leaving, logging for someone ---------- */
export async function startLive(join, crew) {
  const date = today.value;
  gen++; out = []; tag = ''; sentCard = '';
  const v = await api('POST', '/live', { join, crew, date, card: myCard(date), cur: cursor() });
  take(v); liveTab.value = null;
  // joining on a rest day: do what they are doing
  const theirs = v.people.find((p) => p.id !== me.value.id)?.card.focus;
  if (join && theirs && !blankDay(date).focus) saveDay(date, { focus: theirs, ex: exerciseList(theirs, days.value, date) });
  loop(); loadCrew(); go(`day/${date}`);
}
function end() { gen++; clearTimeout(timer); live.value = null; liveTab.value = null; out = []; tag = ''; sentCard = ''; }
export async function leaveLive() {
  end();
  try { await api('POST', '/live/leave', {}); } catch { /* it runs out by itself */ }
  loadCrew();
}
// Nobody left to train with
export const wrapUp = () => { if (live.value && mates.value.every((p) => p.day?.done)) leaveLive(); };

export async function sendOp(p, op) {
  const o = { seq: Infinity, to: p.id, from: me.value.id, date: p.date, op };
  const show = () => { if (live.value) live.value = { ...live.value, ops: [...live.value.ops.filter((x) => !out.includes(x) && x !== o), ...out] }; };
  out = [...out, o]; show();
  try { o.seq = (await api('POST', '/live/op', { to: p.id, op })).seq; tag = ''; }
  catch (e) {
    if (live.value) live.value = { ...live.value, ops: live.value.ops.filter((x) => x !== o) };
    out = out.filter((x) => x !== o); show();
    toast(e.status ? e.message : `No connection, so that was not saved for ${p.name}. Try again.`);
    return false;
  }
  return true;
}
export const newSet = (s) => ({ ...s, i: setId(), at: Date.now() });
export const progressOf = (p) => { const v = viewOf(p); return { done: setCount(v), goal: v.ex.reduce((n, e) => n + Math.max(tipOf(p, e).sets, (e.sets || []).filter((s) => s.t !== 'warmup').length), 0) }; };
