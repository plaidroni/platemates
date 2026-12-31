// Saving sets, and everything that should happen right after one: records, big
// numbers, confetti and the rest timer. Used for your own taps and for sets a
// training partner logs for you.
import { signal } from '@preact/signals';
import { exInfo } from '../shared/catalog.js';
import { buildHistory, isBar, isRepeat, newBadges, recordFor, recordsFor, setCount, suggest, workSets } from '../shared/logic.js';
import { blankDay, celebration, days, me, plan, saveDay, today, toast, units } from './store.js';
import { burst, buzz } from './confetti.js';

export const rest = signal(null); // { end, total }
export const setId = () => Math.random().toString(36).slice(2, 10);

let lock = null;
export const keepAwake = async () => { try { lock ||= await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch {} };
export const letSleep = () => { lock?.release?.(); lock = null; };

export function commit(date, ex, extra = {}) {
  const day = blankDay(date), history = buildHistory(days.value, date), at = Date.now(), next = { ...day, ex, ...extra }, sets = setCount(next);
  return saveDay(date, { ex, prs: recordsFor(next, history), ...(date === today.value && sets > 0 && { at, start: day.start || at, ...(!day.done && { end: at }) }), ...extra });
}

// by: { id, name } when somebody else logged it. Returns false when the set was already there.
export function logSet(date, item, set, { el, by, extra = {} } = {}) {
  const day = blankDay(date), u = units.value, now = today.value, history = buildHistory(days.value, date);
  const list = day.ex.some((e) => e.id === item.id) ? day.ex : [...day.ex, { ...item, sets: [] }], e = list.find((x) => x.id === item.id);
  const full = { ...set, i: set.i || setId(), at: set.at || Date.now(), ...(by && { by: by.id }) };
  if (isRepeat(e, full, by?.id)) {
    if (extra.opSeq) commit(date, day.ex, extra); else toast('That set is already logged.');
    return false;
  }
  const sets = [...(e.sets || []), full], ex = list.map((x) => (x.id === e.id ? { ...x, sets } : x));
  const before = recordFor(e, history), rec = set.t === 'warmup' ? null : recordFor({ ...e, sets }, history), name = exInfo(e).name.toLowerCase();
  // big numbers on the big lifts get their moment straight away
  const club = newBadges({ ...days.value, [date]: { ...day, ex } }, date, plan.value, me.value.since, now, u).filter((b) => b.startsWith('club'));
  const known = day.badges || [], num = (b) => Number(b.split(':')[2]), family = (b) => b.split(':').slice(0, 2).join(':');
  const fresh = club.filter((b) => !known.includes(b) && num(b) > Math.max(0, ...known.filter((k) => family(k) === family(b)).map(num)));
  commit(date, ex, { ...(club.length && { badges: [...known.filter((k) => !fresh.length || k.split(':')[1] !== e.id), ...fresh] }), ...extra });

  buzz(); if (date === now) keepAwake();
  if (by) toast(`${by.name} logged a set of ${name} for you.`);
  if (fresh.length && history[e.id]?.length) celebration.value = { kind: 'badge', badge: fresh[0] };
  else if (rec && !before) { burst(el, 46); toast(`New best on ${name}, up ${rec.gain}%`, { star: true }); }
  if (ex.every((x) => workSets(x).length >= suggest(x, history, date, u).sets)) rest.value = null;
  else if (date === now && !day.done && set.t !== 'warmup') { const total = isBar(exInfo(e).eq) ? 150 : 90; rest.value = { end: Date.now() + total * 1000, total }; }
  return true;
}
