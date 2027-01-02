import { useEffect, useState } from 'preact/hooks';
import { FOCUS, REACTIONS } from '../shared/catalog.js';
import { addDays, badgeInfo, diffDays, fmtSet, fmtShort, gainText, liveStreak, plannedFocus, toUnit, weekStats } from '../shared/logic.js';
import { api, hasServer } from './api.js';
import { crewData, crews, crewTab, loadCrew, me, session, setMe, today, toast, units } from './store.js';
import { Avatar, back, copy, Err, go, Icon, niceDate, Plate, Sheet, Star, useAction, WeekBar } from './ui.jsx';
import { barSlots, Calendar } from './calendar.jsx';
import { openSessions } from './live.js';
import { rain } from './confetti.js';

const c0 = () => crewData.value;

export const inviteUrl = (code) => `${location.origin}${location.pathname}#/join/${code}`;
export async function shareInvite(c) {
  const url = inviteUrl(c.code);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: c.name, text: `Join ${c.name} on Platemates and let's keep each other training.`, url }); } catch {} return; }
  toast((await copy(url)) ? 'Invite link copied. Send it to a friend.' : `Your invite link: ${url}`, { ms: 8000 });
}
const logOf = (id) => Object.fromEntries((crewData.value?.days || []).filter((d) => d.u === id).map((d) => [d.date, d]));

export function CrewPage({ id }) {
  useEffect(() => { loadCrew(); }, []);
  if (!hasServer) return <Empty title="Crews are not switched on yet" text="This copy of Platemates has no server connected, so workouts stay on this device. Whoever set it up can finish the last step in the project's README." />;
  if (!session.value) return <Empty title="Better with friends" text="Start a crew, send one link, and see who trained today. You decide how much they see."><button class="btn main" onClick={() => go('signup')}>Create account</button><button class="btn soft" onClick={() => go('signin')}>Sign in</button></Empty>;
  if (!crews.value.length) return <div class="page"><h1>Your crew</h1><StartCrew /></div>;
  if (!crewData.value) return <div class="page"><h1>{crews.value[0].name}</h1><p class="quiet">Loading your crew</p></div>;
  const person = id && crewData.value.people.find((p) => p.id === id);
  return person ? <Person p={person} /> : <Crew />;
}
const Empty = ({ title, text, children }) => (
  <div class="page empty"><WeekBar big slots={['red', 'violet', 'yellow', 'green'].map((color) => ({ done: true, color }))} label="A loaded barbell" /><h1>{title}</h1><p>{text}</p>{children && <div class="stack">{children}</div>}</div>
);

// Start one, or join with a link. Also used to add another.
function StartCrew({ onDone }) {
  const [name, setName] = useState(''), [code, setCode] = useState('');
  const make = useAction(async () => { const r = await api('POST', '/crew', { name }); setMe(r.me); crewTab.value = r.id; await loadCrew(); onDone?.(); });
  const join = useAction(async () => { const r = await api('POST', '/crew/join', { code: code.split('/').pop() }); setMe(r.me); crewTab.value = r.id; await loadCrew(); onDone?.(); });
  return (
    <div class="stack"><p>A crew is a small group, up to 20 people. Everyone in it sees everyone's week. You can be in several, and choose what each one sees.</p>
      <form class="stack card" onSubmit={(e) => { e.preventDefault(); make.run(); }}><label class="field"><span>Name your crew</span><input value={name} onInput={(e) => setName(e.target.value)} maxLength="30" required placeholder="Garage gym" /></label><Err>{make.error}</Err><button class="btn main" disabled={make.busy}>Start crew</button></form>
      <form class="stack card" onSubmit={(e) => { e.preventDefault(); join.run(); }}><label class="field"><span>Got an invite?</span><input value={code} onInput={(e) => setCode(e.target.value)} required placeholder="Paste the link or code" autocapitalize="characters" /></label><Err>{join.error}</Err><button class="btn soft" disabled={join.busy}>Join crew</button></form>
    </div>
  );
}

function Crew() {
  const c = crewData.value, mine = me.value.id, [adding, setAdding] = useState(false);
  const crew = c.crews.find((x) => x.id === crewTab.value) || c.crews[0], people = c.people.filter((p) => p.crews.includes(crew.id));
  const rows = people.map((p) => {
    const log = logOf(p.id), wk = weekStats(log, p.plan, p.since, p.today), t = log[p.today], focus = t?.focus || plannedFocus(p.plan, p.today);
    const active = t && !t.done && t.active && c.now - t.active < 45 * 6e4;
    return { p, log, wk, focus, done: !!t?.done, active, slots: barSlots(log, p.plan, p.since, p.today), streak: liveStreak(p.stats, p.today) };
  }).sort((a, b) => b.wk.done / (b.wk.goal || 1) - a.wk.done / (a.wk.goal || 1) || (b.p.id === mine) - (a.p.id === mine));
  const goal = rows.reduce((n, r) => n + r.wk.goal, 0), done = rows.reduce((n, r) => n + Math.min(r.wk.done, r.wk.goal), 0), all = goal > 0 && done >= goal;
  // the whole crew finishing the week is worth a party, once
  useEffect(() => {
    if (!all || rows.length < 2) return;
    const k = `platemates-crew-${crew.id}-${rows[0].wk.dates[0]}`;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch { return; }
    rain(); toast(`Everyone in ${crew.name} finished the week.`, { star: true, ms: 7000 });
  }, [all, crew.id]);

  return (
    <div class="page crew">
      <div class="chips scroll crewtabs" role="tablist" aria-label="Your crews">{c.crews.map((x) => <button key={x.id} class="chip" role="tab" aria-selected={x.id === crew.id} onClick={() => { crewTab.value = x.id; }}>{x.name}</button>)}<button class="chip add" onClick={() => setAdding(true)}><Icon name="plus" size={18} />Add crew</button></div>
      {adding && <Sheet title="Add a crew" onClose={() => setAdding(false)}><StartCrew onDone={() => setAdding(false)} /></Sheet>}
      <header class="page-head"><h1>{crew.name}</h1><button class="btn soft slim" onClick={() => shareInvite(crew)}><Icon name="share" size={18} />Invite</button></header>
      {goal > 0 && <div class="crewgoal"><p><strong>{done} of {goal}</strong> workouts done together this week</p><div class="meter" role="img" aria-label={`${done} of ${goal}`}>{rows.flatMap((r) => r.slots.filter((s) => s.done).slice(0, r.wk.goal)).map((s, i) => <i key={i} class={`c-${s.color}`} />)}{Array.from({ length: goal - done }, (_, i) => <i key={`e${i}`} />)}</div></div>}
      {rows.length === 1 && <p class="note">It is just you so far. Send the invite link to someone you train with.</p>}
      <ul class="mates">{rows.map((r) => <Mate key={r.p.id} r={r} self={r.p.id === mine} nudged={c.nudges.some((n) => n.from_id === mine && n.to_id === r.p.id && n.date === r.p.today)} />)}</ul>
      <Feed people={people} />
    </div>
  );
}

function Mate({ r, self, nudged }) {
  const { p } = r, name = p.name;
  const nudge = useAction(async () => { try { await api('POST', '/nudge', { to: p.id }); toast(`${name} will see that you are waiting.`); } catch (e) { toast(e.message); } loadCrew(); });
  const joinable = !self && openSessions.value.some((s) => c0().live.some((m) => m.id === s.id && m.u === p.id));
  const status = r.active || joinable ? 'Training right now' : r.done ? `Did ${(FOCUS[r.focus]?.name || 'a workout').toLowerCase()} today` : r.focus ? `${FOCUS[r.focus].name} today` : 'Rest day';
  return (
    <li class={`mate ${r.active ? 'live' : ''}`}>
      <button class="mate-main" onClick={() => go(`crew/${p.id}`)} aria-label={`${self ? 'You' : name}: ${r.wk.done} of ${r.wk.goal} this week. ${status}`}>
        <Avatar person={p} size={44} />
        <span class="mate-text"><strong>{self ? 'You' : name}</strong><span class="quiet">{status}{r.streak > 1 && `, ${r.streak} weeks in a row`}</span></span>
        <WeekBar slots={r.slots} label="" />
      </button>
      {joinable && <button class="btn soft slim" onClick={() => go(`day/${today.value}`)}>Join in</button>}
      {!self && !r.done && !r.active && !joinable && r.focus && <button class="btn soft slim" disabled={nudged || nudge.busy} onClick={nudge.run}>{nudged ? 'Nudged' : 'Nudge'}</button>}
    </li>
  );
}

function Feed({ people, only }) {
  const c = crewData.value, u = units.value, name = Object.fromEntries(people.map((p) => [p.id, p]));
  const items = c.days.filter((d) => d.done && (only ? d.u === only : true) && name[d.u]).sort((a, b) => (a.date === b.date ? b.updated - a.updated : a.date < b.date ? 1 : -1)).slice(0, only ? 10 : 16);
  if (!items.length) return <p class="note">{only ? 'No workouts in the last few weeks.' : 'Finished workouts show up here.'}</p>;
  let day = '';
  return (
    <section class="feed" aria-label="Recent workouts">
      {items.map((d) => {
        const p = name[d.u], self = d.u === me.value.id, ago = diffDays(today.value, d.date), label = ago <= 0 ? 'Today' : ago === 1 ? 'Yesterday' : ago < 7 ? niceDate(d.date, { weekday: 'long' }) : niceDate(d.date, { month: 'long', day: 'numeric' });
        const head = label !== day ? <h2 class="feed-day">{(day = label)}</h2> : null;
        const bits = [d.sets > 0 && `${d.sets} ${d.sets === 1 ? 'set' : 'sets'}`, d.mins >= 5 && `${d.mins} minutes`, d.vol > 0 && `${fmtShort(toUnit(d.vol, u))} ${u}`].filter(Boolean).join(', ');
        return (
          <div key={`${d.u}${d.date}`}>{head}
            <article class="post">
              <Plate color={FOCUS[d.focus]?.color} size={40}>{[...p.name][0]}</Plate>
              <div class="post-body">
                <p><strong>{self ? 'You' : p.name}</strong> did {(FOCUS[d.focus]?.name || 'a workout').toLowerCase()}{bits && <span class="quiet"> {bits}</span>}</p>
                {(d.prs?.length > 0 || d.badges?.length > 0) && <ul class="wins">{(d.badges || []).map((b) => <li key={b}><Star />{badgeInfo(b, u).title}</li>)}{(d.prs || []).map((x) => <li key={x.id}><Star />New best on {x.name.toLowerCase()}, {gainText(x, u)}{x.r ? ` (${fmtSet(x.kind, x, u)})` : ''}</li>)}</ul>}
                {only && d.top?.length > 0 && <ul class="tops">{d.top.map((t) => <li key={t.name}><span>{t.name}</span><span class="quiet">{fmtSet(t.kind, t, u)}{t.kind === 'weight' ? ` ${u}` : ''}</span></li>)}</ul>}
                <Reactions d={d} self={self} name={name} />
              </div>
            </article>
          </div>
        );
      })}
    </section>
  );
}

function Reactions({ d, self, name }) {
  const mine = me.value.id, list = crewData.value.reactions.filter((r) => r.to_id === d.u && r.date === d.date);
  const toggle = async (emoji, on) => {
    const c = crewData.value, r = { to_id: d.u, from_id: mine, date: d.date, emoji, at: Date.now() };
    const same = (x) => x.to_id === r.to_id && x.from_id === mine && x.date === r.date && x.emoji === emoji;
    crewData.value = { ...c, reactions: on ? [...c.reactions, r] : c.reactions.filter((x) => !same(x)) };
    try { await api('POST', '/react', { to: d.u, date: d.date, emoji, on }); } catch (e) { crewData.value = c; toast(e.message); }
  };
  const fresh = diffDays(today.value, d.date) <= 3;
  if (!list.length && (self || !fresh)) return null;
  return (
    <div class="reacts">
      {REACTIONS.map((e) => {
        const who = list.filter((r) => r.emoji === e), on = who.some((r) => r.from_id === mine), names = who.map((r) => (r.from_id === mine ? 'You' : name[r.from_id]?.name)).filter(Boolean).join(', ');
        if (self || !fresh) return who.length ? <span key={e} class="react still" title={names}>{e} <span>{names}</span></span> : null;
        return <button key={e} class="react" aria-pressed={on} title={names} aria-label={`${e} ${who.length || ''}`} onClick={() => toggle(e, !on)}>{e}{who.length > 0 && <span>{who.length}</span>}</button>;
      })}
    </div>
  );
}

function Person({ p }) {
  const log = logOf(p.id), self = p.id === me.value.id, streak = liveStreak(p.stats, p.today), done = Object.values(log).filter((d) => d.done);
  const bests = done.reduce((n, d) => n + (d.prs?.length || 0), 0);
  const facts = [[streak, streak === 1 ? 'week in a row' : 'weeks in a row'], p.stats.total > 0 && [p.stats.total, 'workouts'], p.share !== 'checkins' && [bests, bests === 1 ? 'recent best' : 'recent bests']].filter(Boolean);
  return (
    <div class="page">
      <header class="day-head"><button class="iconbtn" aria-label="Back" onClick={() => back('crew')}><Icon name="left" /></button><div class="who"><Avatar person={p} size={44} /><h1>{self ? 'You' : p.name}</h1></div><span /></header>
      <dl class="facts">{facts.map(([v, l]) => <div key={l}><dd>{v}</dd><dt>{l}</dt></div>)}</dl>
      <Calendar compact log={log} planned={p.plan} since={p.since > addDays(p.today, -35) ? p.since : addDays(p.today, -35)} now={p.today} />
      <Feed people={[p]} only={p.id} />
      <p class="quiet small">{self ? 'This is your own view. Each crew sees what you chose for it under You, Settings.' : { checkins: `${p.name} shares check-ins only.`, highlights: `${p.name} shares highlights. Weights stay private.`, everything: `${p.name} shares everything, weights included.` }[p.share]}</p>
    </div>
  );
}
