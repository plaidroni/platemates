import { useMemo, useRef, useState } from 'preact/hooks';
import { FOCUS } from '../shared/catalog.js';
import { addDays, dow, monday, plannedFocus, setCount, suggest, targetText, weekStats, workSets, WEEKDAYS } from '../shared/logic.js';
import { exInfo } from '../shared/catalog.js';
import { blockEnd, blockInfo, blockWeekNo, phaseOf } from '../shared/blocks.js';
import { blankDay, blocks, crewData, crews, days, history, me, plan, planList, saveDay, streak, today, units, week } from './store.js';
import { live, mates, nameList, openSessions } from './live.js';
import { Daily } from './habits.jsx';
import { BlockStrip } from './program.jsx';
import { Avatar, colorOf, go, Icon, niceDate, Plate, Star, WeekBar } from './ui.jsx';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Each week is a barbell. Workouts are plates, rest days are bare bar.
export function Calendar({ log, planned, since, now, onPick, compact, selected, blocks: list = [] }) {
  const [ym, setYm] = useState(() => now.slice(0, 7));
  const [dir, setDir] = useState(0);
  const touch = useRef(null);
  const [y, m] = ym.split('-').map(Number);
  const move = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setDir(n); setYm(d.toISOString().slice(0, 7)); };
  const weeks = useMemo(() => {
    const first = `${ym}-01`, last = addDays(`${new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)}`, -1), out = [];
    for (let d = monday(first); d <= last; d = addDays(d, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
    return out;
  }, [ym]);
  const here = ym === now.slice(0, 7);

  return (
    <section class={`cal ${compact ? 'compact' : ''}`} aria-label="Workout calendar"
      onTouchStart={(e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; }}
      onTouchEnd={(e) => { const t = touch.current; if (!t) return; const dx = e.changedTouches[0].clientX - t[0], dy = e.changedTouches[0].clientY - t[1]; touch.current = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8) move(dx < 0 ? 1 : -1); }}>
      <header class="cal-head">
        <h1 aria-live="polite">{MONTHS[m - 1]}{String(y) !== now.slice(0, 4) && <span class="year"> {y}</span>}</h1>
        {!here && <button class="textbtn" onClick={() => { setDir(ym < now ? 1 : -1); setYm(now.slice(0, 7)); }}>Today</button>}
        <button class="iconbtn" aria-label="Previous month" onClick={() => move(-1)}><Icon name="left" /></button>
        <button class="iconbtn" aria-label="Next month" onClick={() => move(1)}><Icon name="right" /></button>
      </header>
      <div class="cal-days" aria-hidden="true">{WEEKDAYS.map((d) => <span key={d}>{d.slice(0, 3)}</span>)}</div>
      <div class={`cal-body ${dir > 0 ? 'from-right' : dir < 0 ? 'from-left' : ''}`} key={ym}>
        {weeks.map((w, i) => {
          const st = weekStats(log, planned, since, w[0]), full = st.complete;
          const b = list.find((x) => x.start <= w[0] && w[0] <= blockEnd(x) && x.key !== 'normal'), info = b && blockInfo(b), n = b && blockWeekNo(b, w[0]), thisWeek = w[0] <= now && now <= w[6];
          return (
            <div class={`cal-week ${full ? 'full' : ''} ${b ? `in-block c-${info.color}` : ''} ${b && n === 1 ? 'first' : ''} ${b && n === b.weeks ? 'last' : ''}`} key={w[0]}>
              {b && (n === 1 || i === 0 || thisWeek) && <button class="cal-block" onClick={() => go('program')}><strong>{info.name}</strong><span>{thisWeek ? `week ${n} of ${b.weeks}, ${phaseOf(b, n).toLowerCase()}` : n === 1 ? `${b.weeks} ${b.weeks === 1 ? 'week' : 'weeks'}` : `week ${n} of ${b.weeks}`}</span></button>}
              {w.map((d) => <Cell key={d} d={d} day={log[d]} planned={planned} since={since} now={now} out={d.slice(0, 7) !== ym} onPick={onPick} selected={selected === d} />)}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Cell({ d, day, planned, since, now, out, onPick, selected }) {
  const live = day && !day.deleted ? day : null;
  const focus = live?.focus || plannedFocus(planned, d), f = FOCUS[focus], num = Number(d.slice(8));
  const sets = live ? (live.sets ?? setCount(live)) : 0, started = !!live && !live.done && sets > 0;
  const past = d < now, before = d < since;
  const state = live?.done ? 'done' : started ? 'part' : !f ? 'rest' : before && !live ? 'before' : past ? 'missed' : 'todo';
  const goal = started && live.ex ? live.ex.reduce((n, e) => n + Math.max(e.n || exInfo(e).sets, workSets(e).length), 0) || 1 : 2;
  const star = !!live?.done && (live.prs?.length > 0);
  const words = { done: 'done', part: 'in progress', rest: '', missed: 'not done', todo: 'planned', before: 'before you joined' }[state];
  const Tag = onPick ? 'button' : 'div';
  return (
    <Tag class={`cell ${state} ${out ? 'out' : ''} ${d === now ? 'now' : ''} ${selected ? 'sel' : ''}`} onClick={onPick && (() => onPick(d))} aria-current={d === now ? 'date' : undefined}
      aria-label={`${niceDate(d)}: ${f && state !== 'rest' ? `${f.name}, ${words}` : 'rest day'}${star ? ', new best' : ''}`}>
      <Plate color={state === 'rest' ? 'steel' : colorOf(focus)} state={state === 'before' ? 'todo' : state} progress={started ? Math.min(0.95, sets / goal) : 0} size={0}>{num}</Plate>
      {star && <Star />}
      <span class="cell-label">{f && state !== 'rest' ? f.short : '\u00a0'}</span>
    </Tag>
  );
}

/* ---------- home ---------- */
export const MyCalendar = ({ selected }) => <Calendar log={days.value} planned={plan.value} since={me.value.since} now={today.value} blocks={blocks.value} selected={selected} onPick={(d) => go(`day/${d}`)} />;

export function Home() {
  return <div class="home"><LiveStrip /><TodayPanel /><Daily /><BlockStrip /><CrewStrip /></div>;
}

// Someone in your crew is training right now
function LiveStrip() {
  const open = openSessions.value[0], l = live.value;
  if (!l && !open) return null;
  const names = l ? mates.value.map((p) => p.name) : open.names;
  return <button class="strip live" onClick={() => go(`day/${today.value}`)}><Icon name="crew" /><span class="strip-text">{l ? (names.length ? `You are training with ${nameList(names)}.` : 'Your shared workout is open.') : `${nameList(names)} ${names.length > 1 ? 'are' : 'is'} training now. Join in?`}</span><Icon name="right" size={20} /></button>;
}

function TodayPanel() {
  const date = today.value, day = blankDay(date), focus = day.focus, f = FOCUS[focus], w = week.value, u = units.value;
  const slots = barSlots(days.value, plan.value, me.value.since, date);
  const nudges = (crewData.value?.nudges || []).filter((n) => n.to_id === me.value.id && n.date === date).map((n) => crewData.value.people.find((p) => p.id === n.from_id)?.name).filter(Boolean);
  const missed = !f && !day.done && w.done < w.goal && w.dates.filter((d) => d < date && d >= me.value.since && plannedFocus(plan.value, d) && !days.value[d]?.done).map((d) => plannedFocus(plan.value, d))[0];
  let next = null; for (let i = 1; i < 14 && !next; i++) { const d = addDays(date, i), n = plannedFocus(plan.value, d); if (n) next = { d, n }; }
  const sets = setCount(day), left = w.goal - w.done;
  const weekLine = w.goal === 0 ? 'Nothing planned this week.' : w.done >= w.goal ? 'Week complete.' : `${w.done} of ${w.goal} this week.`;

  return (
    <section class={`today c-${f ? f.color : 'steel'}`} aria-label="Today">
      {nudges.length > 0 && !day.done && f && <p class="nudged"><Icon name="bell" size={20} />{nudges.length > 2 ? `${nudges.slice(0, 2).join(', ')} and ${nudges.length - 2} more` : nudges.join(' and ')} {nudges.length > 1 ? 'are' : 'is'} waiting for your workout.</p>}
      <div class="today-top">
        <div>
          <h2>{day.done ? `${f?.name || 'Workout'}, done` : f ? f.name : 'Rest day'}</h2>
          <p class="quiet">{weekLine}{streak.value > 0 && ` ${streak.value} ${streak.value === 1 ? 'week' : 'weeks'} in a row.`}</p>
        </div>
        <WeekBar slots={slots} label={`${w.done} of ${w.goal} workouts this week`} />
      </div>
      {f && !day.done && (
        <>
          <button class="btn main" onClick={() => go(`day/${date}`)}>{sets ? 'Keep going' : 'Start workout'}</button>
          <ul class="preview">
            {day.ex.slice(0, 6).map((e) => { const i = exInfo(e), n = workSets(e).length; return <li key={e.id}><span>{i.name}</span><span class="quiet">{n ? `${n} ${n === 1 ? 'set' : 'sets'} done` : targetText(i, suggest(e, history.value, date, u), u)}</span></li>; })}
          </ul>
        </>
      )}
      {day.done && <button class="btn soft" onClick={() => go(`day/${date}`)}>See your log</button>}
      {!f && !day.done && (missed
        ? <><p>You still have {FOCUS[missed].name.toLowerCase()} open from this week. Do it today and the week stays whole.</p><button class="btn main" onClick={() => { saveDay(date, { focus: missed, ex: planList(missed, date) }); go(`day/${date}`); }}>Do {FOCUS[missed].name.toLowerCase()} today</button></>
        : <>{next && <p>Next up is {FOCUS[next.n].name.toLowerCase()} on {WEEKDAYS[dow(next.d)]}.</p>}<button class="btn soft" onClick={() => go(`day/${date}`)}>Train anyway</button></>)}
    </section>
  );
}

// One slot per planned workout; extra workouts add extra plates.
export function barSlots(log, planned, since, date) {
  const w = weekStats(log, planned, since, date);
  const done = w.dates.filter((d) => log[d]?.done && !log[d].deleted).map((d) => ({ done: true, color: colorOf(log[d].focus) }));
  return [...done, ...Array.from({ length: Math.max(0, w.goal - done.length) }, () => ({ done: false }))].slice(0, 7);
}

function CrewStrip() {
  const c = crewData.value;
  const mine = crews.value;
  if (!mine.length || !c?.people || c.people.length < 2) {
    return mine.length && c ? <button class="strip" onClick={() => go('crew')}><span class="strip-text">You are the only one in {mine[0].name}. Invite someone.</span><Icon name="right" size={20} /></button>
      : <button class="strip" onClick={() => go('crew')}><span class="strip-text">Train with friends. Start a crew and see each other's week.</span><Icon name="right" size={20} /></button>;
  }
  const mates = c.people.filter((p) => p.id !== me.value.id).map((p) => ({ ...p, did: c.days.some((d) => d.u === p.id && d.date === p.today && d.done) }));
  const did = mates.filter((p) => p.did);
  return (
    <button class="strip" onClick={() => go('crew')}>
      <span class="strip-faces">{[...mates].sort((a, b) => b.did - a.did).slice(0, 5).map((p) => <span key={p.id} class={p.did ? 'did' : 'not'}><Avatar person={p} size={36} /></span>)}</span>
      <span class="strip-text">{did.length === 0 ? 'None of your friends have trained yet today. Go first?' : did.length === mates.length ? 'Everyone you train with trained today.' : `${did.length > 2 ? `${did.slice(0, 2).map((p) => p.name).join(', ')} and ${did.length - 2} more` : did.map((p) => p.name).join(' and ')} trained today.`}</span>
      <Icon name="right" size={20} />
    </button>
  );
}
