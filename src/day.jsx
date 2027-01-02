import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FOCUS, GEAR, exInfo } from '../shared/catalog.js';
import {
  barWeight, buildHistory, fmtNum, fmtSet, fmtShort, fromUnit, gainText, isBar, isDate, loadBar, newBadges,
  plannedFocus, recordFor, setCount, suggest, targetText, toUnit, volume, weekStats, workSets,
} from '../shared/logic.js';
import { blankDay, blocks, celebration, clearDay, crewData, crews, crewTab, days, loadCrew, me, plan, planList, saveDay, session, today, units } from './store.js';
import { blockAt, blockInfo, blockWeekNo } from '../shared/blocks.js';
import { commit, letSleep, logSet, openNext, rest } from './log.js';
import { leaveLive, live, liveTab, mates, nameList, nameOf, newSet, openSessions, progressOf, sendOp, startLive, tipOf, viewOf, wrapUp } from './live.js';
import { Avatar, back, BarEnd, Choice, colorOf, Err, go, Icon, niceDate, Plate, Sheet, Star, Stepper, useAction } from './ui.jsx';
import { ExercisePicker, OptionsSheet } from './picker.jsx';
import { buzz } from './confetti.js';

/* ---------- rest timer ---------- */
function RestTimer() {
  const [, tick] = useState(0), r = rest.value;
  useEffect(() => { if (!r) return; const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, [r]);
  if (!r) return null;
  const left = Math.ceil((r.end - Date.now()) / 1000), over = left <= 0;
  if (left < -20) { queueMicrotask(() => { rest.value = null; }); return null; }
  if (over && !r.rang) { r.rang = true; buzz([80, 60, 80]); }
  const nudge = (s) => { rest.value = { ...r, end: Math.max(Date.now() + 1000, r.end + s * 1000), rang: false }; };
  return (
    <div class={`timer ${over ? 'over' : ''}`} role="timer" style={{ '--p': over ? 1 : 1 - left / r.total }}>
      {over ? <strong>Rest is up. Next set.</strong> : <><button onClick={() => nudge(-15)} aria-label="15 seconds less">−15</button><strong>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</strong><button onClick={() => nudge(15)} aria-label="15 seconds more">+15</button></>}
      <button class="iconbtn" aria-label="Stop rest timer" onClick={() => { rest.value = null; }}><Icon name="x" size={20} /></button>
    </div>
  );
}
/* ---------- page ---------- */
export function DayPage({ date }) {
  if (!isDate(date)) { go(''); return null; }
  return <Day key={date} date={date} />;
}
function Day({ date }) {
  const day = blankDay(date), u = units.value, f = FOCUS[day.focus], now = today.value, future = date > now;
  const history = useMemo(() => buildHistory(days.value, date), [days.value, date]);
  const firstOpen = () => day.ex.find((e) => workSets(e).length < suggest(e, history, date, u).sets)?.id ?? null;
  const [openId, setOpen] = useState(() => { const want = openNext.peek(); return want && day.ex.some((e) => e.id === want) ? want : day.done || future ? null : firstOpen(); });
  const [sheet, setSheet] = useState(null);
  useEffect(() => { openNext.value = null; if (future || date !== now) rest.value = null; if (crews.value.length && date === now) loadCrew(); return letSleep; }, []);

  const save = (ex, extra) => commit(date, ex, extra);
  const change = (id, patch) => day.ex.map((e) => (e.id === id ? { ...e, ...patch } : e));
  const pick = (focus) => {
    setSheet(null);
    const kept = day.ex.filter((e) => e.sets?.length);
    const ex = focus ? [...kept, ...planList(focus, date).filter((e) => !kept.some((k) => k.id === e.id))] : kept;
    saveDay(date, { focus, ex }); setOpen(ex.find((e) => !e.sets.length)?.id ?? null);
  };
  useAdvance(day.ex, openId, setOpen, (e) => suggest(e, history, date, u).sets);

  const finish = (quick) => {
    rest.value = null;
    const base = { ...day, done: true, ...(quick === true && { quick: true }) };
    const all = { ...days.value, [date]: base };
    const extra = newBadges(all, date, plan.value, me.value.since, now, u);
    const badges = [...new Set([...(day.badges || []), ...extra])].slice(0, 10);
    const saved = save(day.ex, { done: true, badges, ...(quick === true && { quick: true }), ...(day.start && !day.done && { end: day.at || Date.now() }) });
    celebration.value = { kind: 'finish', date, badges: extra.filter((b) => !(day.badges || []).includes(b)), prs: saved.prs };
    wrapUp();
  };

  const sets = setCount(day), goalSets = day.ex.reduce((n, e) => n + suggest(e, history, date, u).sets, 0);
  const title = f ? f.name : 'Rest day', found = blockAt(blocks.value, date), block = found?.key === 'normal' ? null : found;
  const inLive = date === now && !!live.value, mate = inLive && mates.value.find((p) => p.id === liveTab.value);
  if (mate) return <MateDay key={mate.id} p={mate} u={u} />;
  return (
    <div class={`day c-${f ? f.color : 'steel'}`}>
      <header class="day-head">
        <button class="iconbtn" aria-label="Back" onClick={() => back()}><Icon name="left" /></button>
        <div><h1>{title}</h1><p class="quiet">{date === now ? 'Today' : niceDate(date)}{block && `, ${blockInfo(block).name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} week ${blockWeekNo(block, date)} of ${block.weeks}`}</p></div>
        <button class="textbtn" onClick={() => setSheet('swap')}>Change</button>
      </header>
      {date === now && <Together done={day.done} />}

      {!f && <RestDay date={date} future={future} onPick={pick} more={() => setSheet('swap')} />}
      {f && future && <p class="note">Coming up on {niceDate(date)}. These are the targets if you trained today.</p>}
      {day.done && <Summary day={day} u={u} onReopen={() => { saveDay(date, { done: false, badges: [] }); setOpen(day.ex[0]?.id ?? null); }} />}

      {f && (
        <ol class="exs">
          {day.ex.map((e) => (
            <Exercise key={e.id} e={e} open={openId === e.id} locked={future} tip={suggest(e, history, date, u)} rec={recordFor(e, history)} u={u} block={block}
              onToggle={() => setOpen(openId === e.id ? null : e.id)} onLog={(s, el) => logSet(date, e, s, { el })}
              onSave={(at, s) => save(change(e.id, { sets: e.sets.map((x, i) => (i === at ? { ...s, i: x.i, at: x.at } : x)) }))} onDelete={(at) => save(change(e.id, { sets: e.sets.filter((_, i) => i !== at) }))} onNote={(note) => save(change(e.id, { note }))}
              onRemove={() => { save(day.ex.filter((x) => x.id !== e.id)); setOpen(null); }} onSwap={() => setSheet({ swap: e.id })} onOptions={() => setSheet({ options: e })} />
          ))}
        </ol>
      )}
      {f && !future && <button class="btn soft add" onClick={() => setSheet('add')}><Icon name="plus" size={20} />Add exercise</button>}

      {f && !future && !day.done && (
        <div class={`finish ${rest.value ? 'resting' : ''}`}>
          <RestTimer />
          {sets > 0
            ? <button class="btn main" onClick={() => finish()}>{rest.value ? 'Finish' : <>Finish workout<span class="count">{sets} of {Math.max(goalSets, sets)} sets</span></>}</button>
            : <button class="btn soft" onClick={() => finish(true)}>I did it, skip the details</button>}
        </div>
      )}

      {sheet === 'swap' && <FocusSheet current={day.focus} planned={plannedFocus(plan.value, date)} onPick={pick} onClose={() => setSheet(null)} onClear={days.value[date] && !days.value[date].deleted ? () => { clearDay(date); setSheet(null); setOpen(null); rest.value = null; } : null} logged={sets > 0 || day.done} />}
      {(sheet === 'add' || sheet?.swap) && (
        <ExercisePicker title={sheet.swap ? 'Swap exercise' : undefined} have={day.ex.map((e) => e.id)} focus={day.focus} onClose={() => setSheet(null)} onPick={(item) => {
          const entry = { ...item, sets: [] };
          save(sheet.swap ? day.ex.map((e) => (e.id === sheet.swap ? entry : e)) : [...day.ex, entry]); setOpen(item.id); setSheet(null);
        }} />
      )}
      {sheet?.options && <OptionsSheet entry={sheet.options} taken={day.ex.map((e) => e.id)} logged={sheet.options.sets.length} action="Save options" onClose={() => setSheet(null)}
        onSave={({ id, gear }) => { save(change(sheet.options.id, { id, gear })); setOpen(id); setSheet(null); }} />}
    </div>
  );
}

function RestDay({ date, future, onPick, more }) {
  const p = plan.value, wk = weekStats(days.value, p, me.value.since, date);
  const open = [...new Set(wk.dates.filter((d) => d < date && d >= me.value.since && plannedFocus(p, d) && !days.value[d]?.done).map((d) => plannedFocus(p, d)))];
  if (future) return <p class="note">Nothing planned. Your body builds muscle on days like this.</p>;
  return (
    <div class="restday">
      <p>{open.length && wk.done < wk.goal ? 'Rest is part of the plan. If you want to catch up, you still have this open:' : 'Rest is part of the plan. Feeling good anyway? Pick something.'}</p>
      <div class="picks">
        {(open.length && wk.done < wk.goal ? open : ['cardio', 'core', 'arms']).map((k) => <button key={k} class="pick" onClick={() => onPick(k)}><Plate color={colorOf(k)} size={40} /><span>{FOCUS[k].name}</span></button>)}
        <button class="pick" onClick={more}><Plate color="steel" state="todo" size={40} /><span>Something else</span></button>
      </div>
    </div>
  );
}

/* ---------- one exercise ---------- */
// mate: the person you are logging for, when it is not your own log
function Exercise({ e, open, locked, tip, rec, u, mate, block, onToggle, onLog, onSave, onDelete, onNote, onRemove, onSwap, onOptions }) {
  const info = exInfo(e), n = workSets(e).length, complete = n >= tip.sets, mine = me.value.id;
  const [editKey, setEditing] = useState(null), [menu, setMenu] = useState(false);
  // sets can change under you while training together, so follow the set and not its position
  const keyOf = (s, i) => s.i || `#${i}`, at = editKey === null ? -1 : e.sets.findIndex((s, i) => keyOf(s, i) === editKey), editing = at < 0 ? null : at;
  const last = e.sets.at(-1), byOther = last && (mate ? last.by !== mine : !!last.by);
  const ref = useRef(), was = useRef(open);
  useEffect(() => { if (open && !was.current) { const r = ref.current.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 90) ref.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } was.current = open; if (!open) { setEditing(null); setMenu(false); } }, [open]);
  let w = 0;
  return (
    <li class={`ex ${open ? 'open' : ''} ${complete ? 'complete' : ''}`} ref={ref}>
      <button class="ex-head" aria-expanded={open} onClick={onToggle}>
        <Plate color="focus" size={34} state={complete ? 'done' : n ? 'part' : 'todo'} progress={n / tip.sets}>{complete ? <Icon name="check" size={13} /> : ''}</Plate>
        <span class="ex-name">{info.title || info.name}{rec && <Star />}{info.detail && <small>{info.detail}</small>}{e.b && block && <small class="from-block">{blockInfo(block).name}</small>}</span>
        <span class="ex-sum">{n ? <>{n}<span class="quiet"> of {Math.max(tip.sets, n)}</span></> : <span class="quiet">{targetText(info, tip, u)}</span>}</span>
      </button>
      {(open || e.sets.length > 0) && e.sets.length > 0 && (
        <ul class="sets">
          {e.sets.map((s, i) => {
            const warm = s.t === 'warmup'; if (!warm) w++;
            return <li key={i}><button class={`set ${warm ? 'warm' : ''} ${editing === i ? 'on' : ''}`} disabled={locked || (mate && !s.i)} aria-label={`${warm ? 'Warm-up' : `Set ${w}`}: ${fmtSet(info.kind, s, u)}. Edit`} onClick={() => { if (!open) onToggle(); setEditing(editing === i ? null : keyOf(s, i)); }}>{fmtSet(info.kind, s, u)}{s.t === 'drop' && <small> drop</small>}{s.t === 'fail' && <small> to failure</small>}{warm && <small> warm-up</small>}{s.by && s.by !== (mate?.id || mine) && <small> by {s.by === mine ? 'you' : nameOf(s.by)}</small>}</button></li>;
          })}
        </ul>
      )}
      {open && !locked && (
        <div class="ex-body">
          {editing === null && <p class={`tip ${tip.move}`}>{complete ? `That is all ${n} sets. Add another if ${mate ? `${mate.name} has more` : 'you have more in you'}.` : mate ? `${mate.name}'s target is ${targetText(info, tip, u)}.` : tip.why}</p>}
          <Composer key={editing === null ? `new${byOther ? last.i : ''}` : editKey} info={info} u={u} tip={tip} last={last} editing={editing === null ? null : e.sets[editing]} index={n + 1} mate={mate}
            onLog={onLog}
            onSave={(s) => { onSave(editing, s); setEditing(null); }}
            onDelete={() => { onDelete(editing); setEditing(null); }} />
          {!mate && <div class="ex-more">
            {!menu && <div class="row wrap">{info.kind !== 'cardio' && <button class="textbtn" onClick={onOptions}><Icon name="sliders" size={18} />Options</button>}<button class="textbtn" onClick={() => setMenu(true)}>{e.note ? 'Edit note, swap or remove' : 'Note, swap or remove'}</button></div>}
            {!menu && e.gear?.length > 0 && <p class="quiet">With {nameList(e.gear.map((g) => GEAR[g].toLowerCase()))}</p>}
            {menu && <><textarea rows="2" maxLength="280" placeholder="Seat height, grip, how it felt. Only you see this." aria-label={`Note for ${info.name}`} defaultValue={e.note || ''} onChange={(x) => onNote(x.target.value)} />
              <div class="row"><button class="textbtn" onClick={onSwap}><Icon name="swap" size={18} />Swap exercise</button><button class="textbtn danger" onClick={onRemove}><Icon name="trash" size={18} />Remove</button></div></>}
            {!menu && e.note && <p class="quiet">{e.note}</p>}
          </div>}
        </div>
      )}
    </li>
  );
}

function Composer({ info, u, tip, last, editing, index, mate, onLog, onSave, onDelete }) {
  const seed = editing || (last && last.t !== 'warmup' ? last : { w: last && info.kind !== 'weight' ? last.w : tip.w, r: tip.r });
  const [w, setW] = useState(toUnit(seed.w || 0, u)), [r, setR] = useState(seed.r || 0), [d, setD] = useState(seed.d ? Math.round((u === 'lb' ? seed.d / 1.609344 : seed.d) * 100) / 100 : 0);
  const [type, setType] = useState(editing?.t || 'work'), [lr, setLr] = useState(info.uni && editing?.lr ? editing.lr : null), [rir, setRir] = useState(editing?.rir ?? null), [showAdded, setAdded] = useState((seed.w || 0) > 0);
  const btn = useRef(), kind = info.kind;
  const make = () => ({ w: kind === 'weight' || kind === 'assist' || (kind === 'body' && showAdded) ? fromUnit(w, u) : 0, r: lr ? Math.min(...lr) : r, ...(lr && lr[0] !== lr[1] && { lr }), ...(type !== 'work' && { t: type }), ...(type === 'fail' ? { rir: 0 } : rir !== null && type !== 'warmup' && { rir }), ...(kind === 'cardio' && d > 0 && { d: u === 'lb' ? d * 1.609344 : d }) });
  const bar = isBar(info.eq) ? loadBar(fromUnit(w, u), u, info.eq) : null, each = info.uni ? ' a side' : '';
  const ok = lr ? Math.max(...lr) > 0 && Math.min(...lr) >= 0 : r > 0;
  return (
    <form class="composer" onSubmit={(e) => { e.preventDefault(); if (!ok) return; document.activeElement?.blur?.(); if (editing) onSave(make()); else { onLog(make(), btn.current); setRir(null); if (lr) { setR(Math.min(...lr) || r); setLr(null); } if (type === 'warmup') { setType('work'); setW(toUnit(tip.w, u)); setR(tip.r); } } }}>
      {kind === 'assist' && !last && <p class="quiet small">Help is the weight the machine takes off you. Less help means you are getting stronger.</p>}
      {bar && <div class="barrow"><BarEnd plates={bar.plates} unit={u} /><span class="quiet">{bar.plates.length ? `${bar.plates.map(fmtNum).join(' + ')} per side` : 'Just the bar'}</span></div>}
      <div class="dials">
        {(kind === 'weight' || kind === 'assist' || (kind === 'body' && showAdded)) && <Stepper label={kind === 'body' ? `Added ${u}` : kind === 'assist' ? 'Help' : 'Weight'} suffix={kind === 'body' ? `${u} added` : kind === 'assist' ? `${u} help` : u} value={w} onChange={setW} step={u === 'lb' ? 5 : info.eq === 'dumbbell' ? 1 : info.eq === 'kettlebell' ? 2 : 2.5} decimal />}
        {(kind === 'weight' || kind === 'body' || kind === 'assist') && !lr && <Stepper label="Reps" suffix={`reps${each}`} value={r} onChange={setR} max={500} />}
        {kind === 'time' && !lr && <Stepper label="Seconds" suffix={`seconds${each}`} value={r} onChange={setR} step={r < 20 ? 1 : 5} max={7200} />}
        {lr && ['Left', 'Right'].map((side, i) => <Stepper key={side} label={side} suffix={kind === 'time' ? `seconds ${side.toLowerCase()}` : `reps ${side.toLowerCase()}`} value={lr[i]} onChange={(n) => setLr((x) => x.map((v, j) => (j === i ? n : v)))} step={kind === 'time' ? 5 : 1} max={7200} />)}
        {kind === 'cardio' && <><Stepper label="Minutes" value={r} onChange={setR} max={600} /><Stepper label={u === 'lb' ? 'Miles' : 'Kilometers'} value={d} onChange={setD} step={0.25} decimal max={500} /></>}
      </div>
      {info.uni && kind !== 'cardio' && <button type="button" class="textbtn" onClick={() => (lr ? (setR(Math.min(...lr) || r), setLr(null)) : setLr([r, r]))}>{lr ? 'Same on both sides' : 'Left and right were different'}</button>}
      {kind === 'body' && !showAdded && !info.plain && !['band', 'machine'].includes(info.eq) && <button type="button" class="textbtn" onClick={() => setAdded(true)}><Icon name="plus" size={18} />Add weight</button>}
      {kind !== 'cardio' && (
        <div class="extras">
          <Choice label="Set type" value={type} onChange={(t) => { setType(t); if (!editing && kind === 'weight' && t === 'warmup') { const half = toUnit(tip.w, u) / 2, step = u === 'lb' ? 5 : 2.5; setW(Math.max(isBar(info.eq) ? barWeight(info.eq, u) : step, Math.round(half / step) * step)); setR(10); } }} options={[['work', 'Working'], ['warmup', 'Warm-up'], ['drop', 'Drop'], ['fail', 'Failure']]} />
          {!mate && type !== 'warmup' && type !== 'fail' && kind !== 'time' && <div class="rir"><span id="rir">Reps left in the tank</span><Choice label="Reps left in the tank" value={rir} onChange={(v) => setRir(v === rir ? null : v)} options={[[0, '0'], [1, '1'], [2, '2'], [3, '3+']]} /></div>}
        </div>
      )}
      <div class="row">
        <button ref={btn} class="btn main" disabled={!ok}>{editing ? 'Save set' : type === 'warmup' ? 'Log warm-up' : kind === 'cardio' ? `Log ${info.name.toLowerCase()}` : `Log set ${index}`}{mate && !editing && ` for ${mate.name}`}</button>
        {editing && <button type="button" class="btn soft danger" onClick={onDelete}>Delete</button>}
      </div>
    </form>
  );
}

// When the open exercise gets its last set, from anyone, move on to the next one.
function useAdvance(ex, openId, setOpen, goalOf) {
  const e = ex.find((x) => x.id === openId), full = !!e && workSets(e).length >= goalOf(e), was = useRef([openId, full]);
  useEffect(() => {
    const [id, before] = was.current; was.current = [openId, full];
    if (id !== openId || before || !full) return;
    const next = ex.find((x) => x.id !== openId && workSets(x).length < goalOf(x));
    if (!next) return;
    const t = setTimeout(() => setOpen((o) => (o === openId ? next.id : o)), 500);
    return () => clearTimeout(t);
  }, [openId, full]);
}

/* ---------- training together ---------- */
function Together({ done }) {
  const [ask, setAsk] = useState(null), l = live.value, open = openSessions.value;
  const [crew, setCrew] = useState(() => crews.value.find((c) => c.id === crewTab.value)?.id || crews.value[0]?.id);
  const act = useAction(async () => { await startLive(ask.id, crew); setAsk(null); });
  if (l) return <People />;
  const friends = (crewData.value?.people?.length || 0) > 1;
  if (!session.value || !friends || (done && !open.length)) return null;
  const s = open[0], who = s && nameList(s.names);
  return (
    <>
      <button class="strip" onClick={() => setAsk(s || {})}>
        <Icon name="crew" /><span class="strip-text">{s ? `${who} ${s.names.length > 1 ? 'are' : 'is'} training. Join in?` : 'Training with someone? Start a shared workout.'}</span><Icon name="right" size={20} />
      </button>
      {ask && (
        <Sheet title={ask.id ? `Join ${nameList(ask.names)}` : 'Train together'} onClose={() => setAsk(null)}>
          <p>Everyone keeps their own workout, and anyone in the session can log sets for anyone else. {ask.id ? '' : 'Your crew sees that you started, and can join from their calendar.'}</p>
          {!ask.id && crews.value.length > 1 && <label class="field"><span>Who can join</span><select value={crew} onChange={(e) => setCrew(e.target.value)}>{crews.value.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
          <p class="note">People in the session see your exercises, sets and weights for today, whatever you normally share. Notes, bodyweight and how it felt stay private.</p>
          <Err>{act.error}</Err>
          <button class="btn main" disabled={act.busy} onClick={act.run}>{ask.id ? 'Join workout' : 'Start shared workout'}</button>
        </Sheet>
      )}
    </>
  );
}
function People() {
  const day = blankDay(today.value), others = mates.value;
  const tab = (id, person, name, sub) => <button key={id || 'me'} role="tab" aria-selected={liveTab.value === id} onClick={() => { liveTab.value = id; scrollTo(0, 0); }}><Avatar person={person} size={34} /><span><strong>{name}</strong><small>{sub}</small></span></button>;
  return (
    <div class="together">
      <div class="people" role="tablist" aria-label="Whose sets">
        {tab(null, me.value, 'You', day.done ? 'Finished' : `${setCount(day)} ${setCount(day) === 1 ? 'set' : 'sets'}`)}
        {others.map((p) => { const v = progressOf(p); return tab(p.id, p, p.name, p.day?.done ? 'Finished' : `${v.done} of ${v.goal} sets`); })}
      </div>
      <div class="row between"><p class="quiet small">{others.length ? 'Tap a name to log for them.' : 'Waiting for someone to join. They can tap Join in on their calendar.'}</p><button class="textbtn" onClick={leaveLive}>Leave</button></div>
    </div>
  );
}
function MateDay({ p, u }) {
  const v = viewOf(p), f = FOCUS[v.focus], goalOf = (e) => tipOf(p, e).sets, [adding, setAdding] = useState(false);
  const [openId, setOpen] = useState(() => (v.done ? null : v.ex.find((e) => workSets(e).length < goalOf(e))?.id ?? null));
  useAdvance(v.ex, openId, setOpen, goalOf);
  const entry = ({ id, name, kind }) => ({ id, ...(name && { name }), ...(kind && { kind }) });
  return (
    <div class={`day c-${f ? f.color : 'steel'}`}>
      <header class="day-head"><button class="iconbtn" aria-label="Back" onClick={() => { liveTab.value = null; }}><Icon name="left" /></button><div><h1>{p.name}</h1><p class="quiet">{f ? f.name : 'Workout'}{v.done && ', finished'}</p></div></header>
      <People />
      <ol class="exs">
        {v.ex.map((e) => (
          <Exercise key={e.id} e={e} mate={p} open={openId === e.id} locked={v.done} tip={tipOf(p, e)} rec={v.prs?.some((r) => r.id === e.id)} u={u}
            onToggle={() => setOpen(openId === e.id ? null : e.id)}
            onLog={(s) => { buzz(); sendOp(p, { k: 'add', ex: entry(e), set: newSet(s) }); }}
            onSave={(at, s) => sendOp(p, { k: 'edit', ex: entry(e), i: e.sets[at].i, set: s })}
            onDelete={(at) => sendOp(p, { k: 'del', ex: entry(e), i: e.sets[at].i })} />
        ))}
      </ol>
      {!v.done && <button class="btn soft add" onClick={() => setAdding(true)}><Icon name="plus" size={20} />Add exercise for {p.name}</button>}
      {rest.value && <div class="finish resting"><RestTimer /></div>}
      {adding && <ExercisePicker have={v.ex.map((e) => e.id)} focus={v.focus} onClose={() => setAdding(false)} onPick={(item) => { sendOp(p, { k: 'ex', ex: item }); setOpen(item.id); setAdding(false); }} />}
    </div>
  );
}

/* ---------- after the workout ---------- */
function Summary({ day, u, onReopen }) {
  const vol = volume(day), sets = setCount(day), mins = day.start && day.end ? Math.round((day.end - day.start) / 6e4) : 0;
  const facts = [sets > 0 && [sets, sets === 1 ? 'set' : 'sets'], vol > 0 && [fmtShort(toUnit(vol, u)), `${u} lifted`], mins >= 5 && [mins, 'minutes']].filter(Boolean);
  return (
    <section class="summary" aria-label="Workout summary">
      {facts.length > 0 && <dl class="facts">{facts.map(([v, l]) => <div key={l}><dd>{v}</dd><dt>{l}</dt></div>)}</dl>}
      {day.prs?.length > 0 && <ul class="wins">{day.prs.map((p) => <li key={p.id}><Star size={18} />New best on {p.name.toLowerCase()}, {gainText(p, u)}</li>)}</ul>}
      <DayExtras date={day.date} />
      <button class="textbtn" onClick={onReopen}>Reopen this workout</button>
    </section>
  );
}
export function DayExtras({ date }) {
  const day = blankDay(date), u = units.value;
  return (
    <div class="after">
      <div class="field"><span>How did it feel?</span><Choice label="How did it feel?" value={day.feel ?? null} onChange={(feel) => saveDay(date, { feel })} options={[[1, 'Rough'], [2, 'Okay'], [3, 'Good'], [4, 'Great']]} /></div>
      <label class="field"><span>Bodyweight ({u})</span><input type="text" inputMode="decimal" placeholder="Optional" defaultValue={day.bw ? toUnit(day.bw, u) : ''} onChange={(e) => { const v = parseFloat(e.target.value.replace(',', '.')); saveDay(date, { bw: v > 0 ? fromUnit(v, u) : undefined }); }} /></label>
      <label class="field"><span>Notes</span><textarea rows="2" maxLength="1000" placeholder="Sleep, food, anything to remember" defaultValue={day.note || ''} onChange={(e) => saveDay(date, { note: e.target.value })} /></label>
      <p class="quiet small">These three stay private, whatever you share with your crew.</p>
    </div>
  );
}

/* ---------- sheets ---------- */
function FocusSheet({ current, planned, onPick, onClose, onClear, logged }) {
  const [sure, setSure] = useState(false), keys = Object.keys(FOCUS);
  return (
    <Sheet title="Change this day" onClose={onClose}>
      <div class="picks">
        {keys.map((k) => <button key={k} class={`pick ${k === current ? 'on' : ''}`} aria-pressed={k === current} onClick={() => onPick(k)}><Plate color={FOCUS[k].color} size={36} state={k === current ? 'done' : 'todo'} /><span>{FOCUS[k].name}{k === planned && <small>planned</small>}</span></button>)}
      </div>
      {onClear && (logged
        ? <button class="textbtn danger" onClick={() => (sure ? onClear() : setSure(true))}>{sure ? 'Tap again to delete everything you logged this day' : 'Delete this workout'}</button>
        : <button class="textbtn" onClick={onClear}>Back to the plan</button>)}
    </Sheet>
  );
}
