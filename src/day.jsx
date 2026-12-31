import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { EXERCISES, FOCUS, exInfo } from '../shared/catalog.js';
import {
  buildHistory, exerciseList, fmtNum, fmtSet, fmtShort, fromUnit, isDate, loadBar, newBadges,
  plannedFocus, recordFor, recordsFor, setCount, suggest, targetText, toUnit, volume, weekStats, workSets,
} from '../shared/logic.js';
import { blankDay, celebration, clearDay, days, me, plan, saveDay, today, toast, units } from './store.js';
import { back, BarEnd, Choice, colorOf, go, Icon, niceDate, Plate, Sheet, Star, Stepper } from './ui.jsx';
import { burst, buzz } from './confetti.js';

/* ---------- rest timer ---------- */
const rest = signal(null); // { end, total }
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
let lock = null;
const keepAwake = async () => { try { lock ||= await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch {} };

/* ---------- page ---------- */
export function DayPage({ date }) {
  if (!isDate(date)) { go(''); return null; }
  return <Day key={date} date={date} />;
}
function Day({ date }) {
  const day = blankDay(date), u = units.value, f = FOCUS[day.focus], now = today.value, future = date > now;
  const history = useMemo(() => buildHistory(days.value, date), [days.value, date]);
  const firstOpen = () => day.ex.find((e) => workSets(e).length < suggest(e, history, date, u).sets)?.id ?? null;
  const [openId, setOpen] = useState(() => (day.done || future ? null : firstOpen()));
  const [sheet, setSheet] = useState(null);
  useEffect(() => { if (future || date !== now) rest.value = null; return () => { lock?.release?.(); lock = null; }; }, []);

  const save = (ex, extra = {}) => {
    const at = Date.now(), next = { ...day, ex, ...extra }, sets = setCount(next);
    return saveDay(date, { ex, prs: recordsFor(next, history), ...(date === today.value && sets > 0 && { at, start: day.start || at, ...(!day.done && { end: at }) }), ...extra });
  };
  const change = (id, patch) => day.ex.map((e) => (e.id === id ? { ...e, ...patch } : e));
  const pick = (focus) => {
    setSheet(null);
    const kept = day.ex.filter((e) => e.sets?.length);
    const ex = focus ? [...kept, ...exerciseList(focus, days.value, date).filter((e) => !kept.some((k) => k.id === e.id))] : kept;
    saveDay(date, { focus, ex }); setOpen(ex.find((e) => !e.sets.length)?.id ?? null);
  };

  const logSet = (e, set, el) => {
    const sets = [...e.sets, set], ex = change(e.id, { sets });
    const before = recordFor(e, history), rec = set.t === 'warmup' ? null : recordFor({ ...e, sets }, history);
    // big numbers on the big lifts get their moment straight away
    const trial = { ...days.value, [date]: { ...day, ex, done: day.done } };
    const club = newBadges(trial, date, plan.value, me.value.since, now, u).filter((b) => b.startsWith('club'));
    const known = day.badges || [], fresh = club.filter((b) => !known.includes(b) && Number(b.split(':')[2]) > Math.max(0, ...known.filter((k) => k.startsWith(b.split(':').slice(0, 2).join(':'))).map((k) => Number(k.split(':')[2]))));
    const isBest = fresh.length > 0 && (history[e.id]?.length > 0);
    save(ex, club.length ? { badges: [...known.filter((k) => !fresh.length || k.split(':')[1] !== e.id), ...fresh] } : {});
    buzz(); if (date === now) keepAwake();
    if (isBest) celebration.value = { kind: 'badge', badge: fresh[0] };
    else if (rec && !before) { burst(el, 46); toast(`New best on ${exInfo(e).name.toLowerCase()}, up ${rec.gain}%`, { star: true }); }
    const goal = suggest(e, history, date, u).sets, n = sets.filter((s) => s.t !== 'warmup').length;
    if (ex.every((x) => workSets(x).length >= suggest(x, history, date, u).sets)) rest.value = null;
    else if (date === now && !day.done && set.t !== 'warmup') { const total = exInfo(e).eq === 'barbell' ? 150 : 90; rest.value = { end: Date.now() + total * 1000, total }; }
    if (n === goal) { const nxt = ex.find((x) => x.id !== e.id && workSets(x).length < suggest(x, history, date, u).sets); if (nxt) setTimeout(() => setOpen((o) => (o === e.id ? nxt.id : o)), 500); }
  };

  const finish = (quick) => {
    rest.value = null;
    const base = { ...day, done: true, ...(quick === true && { quick: true }) };
    const all = { ...days.value, [date]: base };
    const extra = newBadges(all, date, plan.value, me.value.since, now, u);
    const badges = [...new Set([...(day.badges || []), ...extra])].slice(0, 10);
    const saved = save(day.ex, { done: true, badges, ...(quick === true && { quick: true }), ...(day.start && !day.done && { end: day.at || Date.now() }) });
    celebration.value = { kind: 'finish', date, badges: extra.filter((b) => !(day.badges || []).includes(b)), prs: saved.prs };
  };

  const sets = setCount(day), goalSets = day.ex.reduce((n, e) => n + suggest(e, history, date, u).sets, 0);
  const title = f ? f.name : 'Rest day';
  return (
    <div class={`day c-${f ? f.color : 'steel'}`}>
      <header class="day-head">
        <button class="iconbtn" aria-label="Back" onClick={() => back()}><Icon name="left" /></button>
        <div><h1>{title}</h1><p class="quiet">{date === now ? 'Today' : niceDate(date)}</p></div>
        <button class="textbtn" onClick={() => setSheet('swap')}>Change</button>
      </header>

      {!f && <RestDay date={date} future={future} onPick={pick} more={() => setSheet('swap')} />}
      {f && future && <p class="note">Coming up on {niceDate(date)}. These are the targets if you trained today.</p>}
      {day.done && <Summary day={day} u={u} onReopen={() => { saveDay(date, { done: false, badges: [] }); setOpen(day.ex[0]?.id ?? null); }} />}

      {f && (
        <ol class="exs">
          {day.ex.map((e) => (
            <Exercise key={e.id} e={e} open={openId === e.id} locked={future} history={history} date={date} u={u}
              onToggle={() => setOpen(openId === e.id ? null : e.id)} onLog={(s, el) => logSet(e, s, el)}
              onSets={(s) => save(change(e.id, { sets: s }))} onNote={(note) => save(change(e.id, { note }))}
              onRemove={() => { save(day.ex.filter((x) => x.id !== e.id)); setOpen(null); }} onSwap={() => setSheet({ swap: e.id })} />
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
        <ExercisePicker have={day.ex.map((e) => e.id)} focus={day.focus} onClose={() => setSheet(null)} onPick={(item) => {
          const entry = { ...item, sets: [] };
          save(sheet.swap ? day.ex.map((e) => (e.id === sheet.swap ? entry : e)) : [...day.ex, entry]); setOpen(item.id); setSheet(null);
        }} />
      )}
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
function Exercise({ e, open, locked, history, date, u, onToggle, onLog, onSets, onNote, onRemove, onSwap }) {
  const info = exInfo(e), tip = useMemo(() => suggest(e, history, date, u), [e.id, history, date, u]);
  const n = workSets(e).length, complete = n >= tip.sets, rec = recordFor(e, history);
  const [editing, setEditing] = useState(null), [menu, setMenu] = useState(false);
  const ref = useRef(), was = useRef(open);
  useEffect(() => { if (open && !was.current) { const r = ref.current.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 90) ref.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } was.current = open; if (!open) { setEditing(null); setMenu(false); } }, [open]);
  let w = 0;
  return (
    <li class={`ex ${open ? 'open' : ''} ${complete ? 'complete' : ''}`} ref={ref}>
      <button class="ex-head" aria-expanded={open} onClick={onToggle}>
        <Plate color="focus" size={34} state={complete ? 'done' : n ? 'part' : 'todo'} progress={n / tip.sets}>{complete ? <Icon name="check" size={13} /> : ''}</Plate>
        <span class="ex-name">{info.name}{rec && <Star />}</span>
        <span class="ex-sum">{n ? <>{n}<span class="quiet"> of {Math.max(tip.sets, n)}</span></> : <span class="quiet">{targetText(info, tip, u)}</span>}</span>
      </button>
      {(open || e.sets.length > 0) && e.sets.length > 0 && (
        <ul class="sets">
          {e.sets.map((s, i) => {
            const warm = s.t === 'warmup'; if (!warm) w++;
            return <li key={i}><button class={`set ${warm ? 'warm' : ''} ${editing === i ? 'on' : ''}`} disabled={locked} aria-label={`${warm ? 'Warm-up' : `Set ${w}`}: ${fmtSet(info.kind, s, u)}. Edit`} onClick={() => { if (!open) onToggle(); setEditing(editing === i ? null : i); }}>{fmtSet(info.kind, s, u)}{s.t === 'drop' && <small> drop</small>}{warm && <small> warm-up</small>}</button></li>;
          })}
        </ul>
      )}
      {open && !locked && (
        <div class="ex-body">
          {editing === null && <p class={`tip ${tip.move}`}>{complete ? `That is all ${n} sets. Add another if you have more in you.` : tip.why}</p>}
          <Composer key={editing ?? 'new'} info={info} u={u} tip={tip} last={e.sets.at(-1)} editing={editing === null ? null : e.sets[editing]} index={n + 1}
            onLog={onLog}
            onSave={(s) => { onSets(e.sets.map((x, i) => (i === editing ? s : x))); setEditing(null); }}
            onDelete={() => { onSets(e.sets.filter((_, i) => i !== editing)); setEditing(null); }} />
          <div class="ex-more">
            {!menu && <button class="textbtn" onClick={() => setMenu(true)}>{e.note ? 'Edit note, swap or remove' : 'Note, swap or remove'}</button>}
            {menu && <><textarea rows="2" maxLength="280" placeholder="Seat height, grip, how it felt. Only you see this." aria-label={`Note for ${info.name}`} defaultValue={e.note || ''} onChange={(x) => onNote(x.target.value)} />
              <div class="row"><button class="textbtn" onClick={onSwap}><Icon name="swap" size={18} />Swap exercise</button><button class="textbtn danger" onClick={onRemove}><Icon name="trash" size={18} />Remove</button></div></>}
            {!menu && e.note && <p class="quiet">{e.note}</p>}
          </div>
        </div>
      )}
    </li>
  );
}

function Composer({ info, u, tip, last, editing, index, onLog, onSave, onDelete }) {
  const seed = editing || (last && last.t !== 'warmup' ? last : { w: last && info.kind !== 'weight' ? last.w : tip.w, r: tip.r });
  const [w, setW] = useState(toUnit(seed.w || 0, u)), [r, setR] = useState(seed.r || 0), [d, setD] = useState(seed.d ? Math.round((u === 'lb' ? seed.d / 1.609344 : seed.d) * 100) / 100 : 0);
  const [type, setType] = useState(editing?.t || 'work'), [rir, setRir] = useState(editing?.rir ?? null), [showAdded, setAdded] = useState((seed.w || 0) > 0);
  const btn = useRef(), kind = info.kind;
  const make = () => ({ w: kind === 'weight' || (kind === 'body' && showAdded) ? fromUnit(w, u) : 0, r, ...(type !== 'work' && { t: type }), ...(rir !== null && { rir }), ...(kind === 'cardio' && d > 0 && { d: u === 'lb' ? d * 1.609344 : d }) });
  const bar = info.eq === 'barbell' ? loadBar(fromUnit(w, u), u) : null;
  const ok = r > 0;
  return (
    <form class="composer" onSubmit={(e) => { e.preventDefault(); if (!ok) return; document.activeElement?.blur?.(); if (editing) onSave(make()); else { onLog(make(), btn.current); setRir(null); if (type === 'warmup') { setType('work'); setW(toUnit(tip.w, u)); setR(tip.r); } } }}>
      {bar && <div class="barrow"><BarEnd plates={bar.plates} unit={u} /><span class="quiet">{bar.plates.length ? `${bar.plates.map(fmtNum).join(' + ')} per side` : 'Just the bar'}</span></div>}
      <div class="dials">
        {(kind === 'weight' || (kind === 'body' && showAdded)) && <Stepper label={kind === 'body' ? `Added ${u}` : 'Weight'} suffix={kind === 'body' ? `${u} added` : u} value={w} onChange={setW} step={u === 'lb' ? 5 : info.eq === 'dumbbell' ? 1 : 2.5} decimal />}
        {(kind === 'weight' || kind === 'body') && <Stepper label="Reps" value={r} onChange={setR} max={500} />}
        {kind === 'time' && <Stepper label="Seconds" value={r} onChange={setR} step={5} max={7200} />}
        {kind === 'cardio' && <><Stepper label="Minutes" value={r} onChange={setR} max={600} /><Stepper label={u === 'lb' ? 'Miles' : 'Kilometers'} value={d} onChange={setD} step={0.25} decimal max={500} /></>}
      </div>
      {kind === 'body' && !showAdded && <button type="button" class="textbtn" onClick={() => setAdded(true)}><Icon name="plus" size={18} />Add weight</button>}
      {kind !== 'cardio' && (
        <div class="extras">
          <Choice label="Set type" value={type} onChange={(t) => { setType(t); if (!editing && kind === 'weight' && t === 'warmup') { const half = toUnit(tip.w, u) / 2, step = u === 'lb' ? 5 : 2.5; setW(Math.max(info.eq === 'barbell' ? (u === 'lb' ? 45 : 20) : step, Math.round(half / step) * step)); setR(10); } }} options={[['work', 'Working'], ['warmup', 'Warm-up'], ['drop', 'Drop set']]} />
          {type !== 'warmup' && kind !== 'time' && <div class="rir"><span id="rir">Reps left in the tank</span><Choice label="Reps left in the tank" value={rir} onChange={(v) => setRir(v === rir ? null : v)} options={[[0, '0'], [1, '1'], [2, '2'], [3, '3+']]} /></div>}
        </div>
      )}
      <div class="row">
        <button ref={btn} class="btn main" disabled={!ok}>{editing ? 'Save set' : type === 'warmup' ? 'Log warm-up' : kind === 'cardio' ? `Log ${info.name.toLowerCase()}` : `Log set ${index}`}</button>
        {editing && <button type="button" class="btn soft danger" onClick={onDelete}>Delete</button>}
      </div>
    </form>
  );
}

/* ---------- after the workout ---------- */
function Summary({ day, u, onReopen }) {
  const vol = volume(day), sets = setCount(day), mins = day.start && day.end ? Math.round((day.end - day.start) / 6e4) : 0;
  const facts = [sets > 0 && [sets, sets === 1 ? 'set' : 'sets'], vol > 0 && [fmtShort(toUnit(vol, u)), `${u} lifted`], mins >= 5 && [mins, 'minutes']].filter(Boolean);
  return (
    <section class="summary" aria-label="Workout summary">
      {facts.length > 0 && <dl class="facts">{facts.map(([v, l]) => <div key={l}><dd>{v}</dd><dt>{l}</dt></div>)}</dl>}
      {day.prs?.length > 0 && <ul class="wins">{day.prs.map((p) => <li key={p.id}><Star size={18} />New best on {p.name.toLowerCase()}, up {p.gain}%</li>)}</ul>}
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

function ExercisePicker({ have, focus, onPick, onClose }) {
  const [q, setQ] = useState(''), [kind, setKind] = useState('weight');
  const list = useMemo(() => {
    const used = {}, custom = {};
    for (const d of Object.values(days.value)) for (const e of d.ex || []) if (e.sets?.length) { used[e.id] = (used[e.id] || 0) + 1; if (e.name) custom[e.id] = { id: e.id, name: e.name, kind: e.kind, muscles: 'custom', custom: true }; }
    const base = new Set(FOCUS[focus]?.ex || []), near = new Set([...base].flatMap((id) => exInfo({ id }).muscles.split(' ')).filter((m) => m !== 'legs' || focus?.includes('leg')));
    const rank = (e) => (used[e.id] || 0) * 2 + (base.has(e.id) ? 5 : 0) + (e.muscles.split(' ').some((m) => near.has(m)) ? 2 : 0);
    return [...EXERCISES, ...Object.values(custom)].filter((e) => !have.includes(e.id)).sort((a, b) => rank(b) - rank(a));
  }, []);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = list.filter((e) => words.every((x) => `${e.name} ${e.muscles} ${e.eq || ''}`.toLowerCase().includes(x)));
  const name = q.trim(), exact = hits.some((e) => e.name.toLowerCase() === name.toLowerCase());
  return (
    <Sheet title="Add exercise" onClose={onClose}>
      <input class="search" type="search" placeholder="Search by name or muscle" aria-label="Search exercises" value={q} onInput={(e) => setQ(e.target.value)} />
      <ul class="list">
        {hits.slice(0, 40).map((e) => <li key={e.id}><button onClick={() => onPick(e.custom ? { id: e.id, name: e.name, kind: e.kind } : { id: e.id })}><span>{e.name}</span><span class="quiet">{e.custom ? 'yours' : e.muscles.split(' ')[0]}</span></button></li>)}
      </ul>
      {name.length > 1 && !exact && (
        <div class="custom"><p>Not in the list? Add "{name}" as your own.</p>
          <Choice label="Measured in" value={kind} onChange={setKind} options={[['weight', 'Weight'], ['body', 'Bodyweight'], ['time', 'Time'], ['cardio', 'Cardio']]} />
          <button class="btn main" onClick={() => onPick({ id: `my-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || Date.now()}`, name: name.slice(0, 50), kind })}>Add {name}</button></div>
      )}
    </Sheet>
  );
}

