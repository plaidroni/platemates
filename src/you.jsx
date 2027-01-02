import { useMemo, useRef, useState } from 'preact/hooks';
import { COLORS, FOCUS, SHARE_LEVELS, exInfo } from '../shared/catalog.js';
import { badgeInfo, buildHistory, diffDays, e1rm, fmtGoal, fmtNum, fmtShort, fmtSet, nextGoals, setCount, toUnit, volume, weekFor, withPlanVersion, WEEKDAYS } from '../shared/logic.js';
import { API, api, deriveKey, hasServer } from './api.js';
import { blockAt, blockInfo } from '../shared/blocks.js';
import { basePlan, blocks, crewData, crews, days, me, plan, planCrew, session, setMe, setWidgetKey, signOut, signOutLocal, streak, syncState, today, toast, units, updateMe, widgetKey, loadCrew } from './store.js';
import { back, Choice, copy, Err, go, Icon, niceDate, Plate, Sheet, useAction } from './ui.jsx';
import { widgetScript } from './widget-script.js';
import { shareInvite } from './crew.jsx';
import { HabitSheet } from './habits.jsx';

/* ---------- progress ---------- */
export function YouPage() {
  const u = units.value, log = days.value, hist = useMemo(() => buildHistory(log), [log]);
  const done = Object.values(log).filter((d) => d.done && !d.deleted), vol = Object.values(log).reduce((n, d) => n + (d.deleted ? 0 : volume(d)), 0);
  const lifts = Object.entries(hist).filter(([id]) => ['weight', 'body', 'assist'].includes(info(id, log).kind)).sort((a, b) => b[1].length - a[1].length || (a[1].at(-1).date < b[1].at(-1).date ? 1 : -1));
  const goals = nextGoals(log, plan.value, me.value.since, today.value, u);
  const got = done.flatMap((d) => (d.badges || []).filter((b) => !b.startsWith('week')).map((b) => ({ ...badgeInfo(b, u), date: d.date, color: FOCUS[d.focus]?.color }))).sort((a, b) => (a.date < b.date ? 1 : -1));
  const [all, setAll] = useState(false);
  return (
    <div class="page you">
      <header class="page-head"><h1>{me.value.name || 'You'}</h1><button class="iconbtn" aria-label="Settings" onClick={() => go('settings')}><Icon name="gear" /></button></header>
      <dl class="facts">
        <div><dd>{done.length}</dd><dt>{done.length === 1 ? 'workout' : 'workouts'}</dt></div>
        <div><dd>{streak.value}</dd><dt>{streak.value === 1 ? 'week in a row' : 'weeks in a row'}</dt></div>
        <div><dd>{fmtShort(toUnit(vol, u))}</dd><dt>{u} lifted</dt></div>
      </dl>

      <section><h2>Your lifts</h2>
        {!lifts.length && <p class="note">Log a workout and each lift gets its own line here.</p>}
        <ul class="lifts">{lifts.slice(0, all ? 99 : 6).map(([id, h]) => <Lift key={id} info={info(id, log)} h={h} u={u} />)}</ul>
        {lifts.length > 6 && !all && <button class="textbtn" onClick={() => setAll(true)}>Show all {lifts.length} lifts</button>}
      </section>

      <section><h2>Next up</h2>
        <ul class="goals">{goals.map((g) => <li key={g.id}><Plate color="green" size={48} state="part" progress={g.at / g.of} /><div><strong>{g.title}</strong><span class="quiet">{g.label}</span></div></li>)}</ul>
      </section>
      {got.length > 0 && <section><h2>Milestones</h2>
        <ul class="shelf">{got.map((b) => <li key={b.id}><Plate color={b.color} size={76}><strong class={String(b.big).length > 3 ? 'long' : ''}>{b.big}</strong></Plate><span>{b.title}</span><span class="quiet small">{niceDate(b.date, { month: 'short', day: 'numeric' })}</span></li>)}</ul>
      </section>}
    </div>
  );
}
const info = (id, log) => { for (const d of Object.values(log)) for (const e of d.ex || []) if (e.id === id) return exInfo(e); return exInfo({ id }); };

function Lift({ info: i, h, u }) {
  const [open, setOpen] = useState(false);
  const val = (s) => (i.kind === 'weight' ? toUnit(e1rm(s.w, s.r), u) : s.w ? toUnit(s.w, u) : s.r);
  const help = i.kind === 'assist', noted = help ? h.filter((x) => x.best.w > 0) : h; // assisted: only days where the help was written down
  const pts = (noted.length ? noted : h).map((x) => ({ date: x.date, v: i.kind === 'weight' ? val(x.best) : help ? toUnit(x.best.w || 0, u) : x.best.score, best: x.best, sets: x.sets }));
  const top = pts.reduce((a, p) => (p.best.score > a.best.score ? p : a), pts[0]), less = help ? Math.round((pts[0].v - top.v) * 10) / 10 : 0, gain = pts.length > 1 ? Math.round((top.v / pts[0].v - 1) * 100) : 0;
  return (
    <li class="lift">
      <button class="lift-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="lift-name"><strong>{i.name}</strong><span class="quiet">Best {fmtSet(i.kind, top.best, u)}{i.kind === 'weight' ? ` ${u}` : i.kind === 'body' ? ' reps' : ''}</span></span>
        <Chart pts={pts.slice(-16)} spark flip={help} />
        <span class="lift-gain">{help ? (less > 0 ? `−${fmtNum(less)} ${u}` : pts.length > 1 ? '' : 'New') : gain > 0 ? `+${gain}%` : pts.length > 1 ? '' : 'New'}</span>
      </button>
      {open && <div class="lift-more">
        {pts.length > 1 && <><p class="quiet small">{i.kind === 'weight' ? `Estimated one-rep max, ${u}` : help ? `Help needed, ${u}. Higher on the chart means less help.` : 'Best set'}</p><Chart pts={pts.slice(-40)} kind={i.kind} u={u} flip={help} /></>}
        <table><thead><tr><th>Date</th><th>Sets</th></tr></thead><tbody>{[...pts].reverse().slice(0, 6).map((p) => <tr key={p.date}><td>{niceDate(p.date, { month: 'short', day: 'numeric' })}</td><td>{help ? setsText(p.sets, u) : p.sets.map((s) => fmtSet(i.kind, s, u)).join(', ')}</td></tr>)}</tbody></table>
      </div>}
    </li>
  );
}

// Single-series trend line. Sparkline in the list, readable chart with a scrubber when opened.
// 8, 8, 7 with 60 lb help, grouped when the help stayed the same
const setsText = (sets, u) => { const out = []; for (const s of sets) { const g = out.at(-1); if (g && Math.abs((g.w || 0) - (s.w || 0)) < 0.1) g.r.push(s.r); else out.push({ w: s.w, r: [s.r] }); } return out.map((g) => g.r.join(', ') + (g.w ? ` with ${fmtNum(Math.round(toUnit(g.w, u) * 10) / 10)} ${u} help` : '')).join(', then '); };
// flip puts low numbers at the top, for assisted moves where less is better.
function Chart({ pts, spark, kind, u, flip }) {
  const [at, setAt] = useState(null), ref = useRef();
  if (pts.length < 2) return spark ? <span class="spark" /> : null;
  const W = spark ? 72 : 340, H = spark ? 28 : 150, L = spark ? 3 : 34, R = spark ? 5 : 12, T = spark ? 5 : 14, B = spark ? 5 : 22;
  const vs = pts.map((p) => p.v), lo0 = Math.min(...vs), hi0 = Math.max(...vs), pad = Math.max((hi0 - lo0) * 0.15, hi0 * 0.02, 1), raw = (hi0 - lo0 + pad * 2) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * mag).find((k) => k >= raw) || 1;
  const lo = spark ? lo0 - pad : Math.max(0, Math.floor((lo0 - pad) / step) * step), hi = spark ? hi0 + pad : Math.ceil((hi0 + pad) / step) * step;
  const span = diffDays(pts.at(-1).date, pts[0].date) || 1, x = (p) => L + (diffDays(p.date, pts[0].date) / span) * (W - L - R), y = (v) => T + (flip ? (v - lo) / (hi - lo) : 1 - (v - lo) / (hi - lo)) * (H - T - B);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  if (spark) return <svg class="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><path class="line" d={d} /><circle class="dot" cx={x(pts.at(-1))} cy={y(vs.at(-1))} r="3.5" /></svg>;
  const ticks = []; for (let v = lo; v <= hi + 1e-6; v += step) ticks.push(Math.round(v * 100) / 100);
  const cur = pts[at ?? pts.length - 1];
  const scrub = (e) => { const r = ref.current.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W; let b = 0; pts.forEach((p, i) => { if (Math.abs(x(p) - px) < Math.abs(x(pts[b]) - px)) b = i; }); setAt(b); };
  return (
    <figure class="chart">
      <figcaption><strong>{fmtNum(cur.v)}</strong> <span class="quiet">{niceDate(cur.date, { month: 'long', day: 'numeric' })}, from {fmtSet(kind, cur.best, u)}</span></figcaption>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} tabIndex="0" role="img" aria-label={`From ${fmtNum(vs[0])} to ${fmtNum(vs.at(-1))} over ${pts.length} sessions`} onPointerDown={scrub} onPointerMove={scrub} onPointerLeave={() => setAt(null)}
        onKeyDown={(e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); setAt(Math.min(pts.length - 1, Math.max(0, (at ?? pts.length - 1) + k))); } }}>
        {ticks.map((v) => <g key={v}><line class="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 6} y={y(v) + 4} text-anchor="end">{fmtNum(v)}</text></g>)}
        <text x={L} y={H - 4}>{niceDate(pts[0].date, { month: 'short', day: 'numeric' })}</text><text x={W - R} y={H - 4} text-anchor="end">{niceDate(pts.at(-1).date, { month: 'short', day: 'numeric' })}</text>
        {at !== null && <line class="cross" x1={x(cur)} x2={x(cur)} y1={T} y2={H - B} />}
        <path class="line" d={d} /><circle class="dot" cx={x(cur)} cy={y(cur.v)} r="5" />
      </svg>
    </figure>
  );
}

/* ---------- settings ---------- */
const SHARE_TEXT = {
  checkins: ['Check-ins', 'Which days you trained, and what kind of workout. Nothing else.'],
  highlights: ['Highlights', 'Which days you trained, plus new bests as a percentage, sets, time and milestones. Never weights.'],
  everything: ['Everything', 'All of that, plus the weights and reps of your best sets.'],
};
export function SettingsPage() {
  const m = me.value, signed = !!session.value, [sheet, setSheet] = useState(null);
  const save = async (p) => { try { await updateMe(p); } catch (e) { toast(e.message); } };
  return (
    <div class="page settings">
      <header class="day-head"><button class="iconbtn" aria-label="Back" onClick={() => back('you')}><Icon name="left" /></button><h1>Settings</h1><span /></header>

      {!signed && <div class="card stack"><p>Your workouts are only on this device. {hasServer ? 'Create an account to back them up and train with friends.' : ''}</p>{hasServer && <div class="row"><button class="btn main" onClick={() => go('signup')}>Create account</button><button class="btn soft" onClick={() => go('signin')}>Sign in</button></div>}</div>}

      <section><h2>Your plan</h2>
        <PlanRow week={weekFor(basePlan.value, today.value)} />
        <div class="row wrap"><button class="btn soft" onClick={() => setSheet('plan')}>Change plan</button><button class="btn soft" onClick={() => go('program')}>Training blocks</button></div>
        {blockAt(blocks.value, today.value) && <p class="quiet small">This is your normal week. Right now you are in a block: {blockInfo(blockAt(blocks.value, today.value)).name}.</p>}
      </section>

      <section><h2>You</h2>
        <label class="field"><span>Name</span><input defaultValue={m.name} maxLength="24" placeholder="Your name" onChange={(e) => e.target.value.trim() && save({ name: e.target.value.trim() })} /></label>
        <div class="field"><span>Your plate</span><div class="swatches" role="radiogroup" aria-label="Your plate color">{COLORS.map((c) => <button key={c} role="radio" aria-checked={m.color === c} aria-label={c} onClick={() => save({ color: c })}><Plate color={c} size={40} state={m.color === c ? 'done' : 'todo'} /></button>)}</div></div>
        <div class="field"><span>Units</span><Choice label="Units" value={m.units} onChange={(units) => save({ units })} options={[['lb', 'Pounds'], ['kg', 'Kilograms']]} /></div>
      </section>

      <section><h2>Daily habits</h2><p>{m.habits && (m.habits.creatine || m.habits.water) ? `Tracking ${[m.habits.creatine && 'creatine', m.habits.water && `${fmtGoal(m.habits.goal, m.units)} of water`].filter(Boolean).join(' and ')}.` : 'Creatine and water, checked off each day.'}</p><button class="btn soft" onClick={() => setSheet('habits')}>{m.habits ? 'Change habits' : 'Set up habits'}</button></section>

      {signed && <section><h2>iPhone widget</h2><p>See today's exercises on your Home Screen, and check off creatine and water.</p><button class="btn soft" onClick={() => setSheet('widget')}>Set up widget</button></section>}
      {signed && crews.value.length > 0 && <section><h2>{crews.value.length > 1 ? 'Your crews' : 'Your crew'}</h2>
        {crews.value.map((c) => <CrewSettings key={c.id} c={c} />)}
        <p class="quiet small">Notes, bodyweight, creatine, water and how a workout felt are never shared. People you train with in a shared workout see that workout's sets and weights. Someone who is in two crews with you sees what you share with the more open one. There is no search or public profile.</p>
      </section>}

      <section><h2>Your data</h2>
        {signed && <p class="quiet">{syncState.value === 'offline' ? 'Offline. New workouts are saved here and sync later.' : syncState.value === 'saving' ? 'Saving' : 'Everything is saved to your account.'}</p>}
        <div class="row wrap"><button class="btn soft" onClick={exportData}>Download my data</button>
          {signed && <button class="btn soft" onClick={() => signOut().catch((e) => toast(e.message))}>Sign out</button>}
          {signed && <button class="btn soft danger" onClick={() => setSheet('delete')}>Delete account</button>}</div>
        {signed && <p class="quiet small">Signed in as {m.username}.</p>}
      </section>
      {sheet === 'plan' && <PlanSheet onClose={() => setSheet(null)} />}
      {sheet === 'habits' && <HabitSheet onClose={() => setSheet(null)} />}
      {sheet === 'widget' && <WidgetSheet onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <DeleteSheet onClose={() => setSheet(null)} />}
    </div>
  );
}
const PlanRow = ({ week }) => <div class="planrow">{week.map((f, i) => <span key={i}><small>{WEEKDAYS[i].slice(0, 3)}</small><Plate color={f ? FOCUS[f].color : 'steel'} size={36} state={f ? 'done' : 'rest'} /><small>{f ? FOCUS[f].short : 'Rest'}</small></span>)}</div>;

function exportData() {
  const u = units.value, rows = [['date', 'workout', 'finished', 'exercise', 'set', 'type', `weight_${u}`, 'reps_or_seconds_or_minutes', 'reps_left', 'gear', 'exercise_note', 'day_note', `bodyweight_${u}`]];
  for (const d of Object.keys(days.value).sort()) {
    const x = days.value[d]; if (x.deleted || !(x.done || setCount(x))) continue;
    const base = [d, FOCUS[x.focus]?.name || '', x.done ? 'yes' : 'no'], tail = [x.note || '', x.bw ? toUnit(x.bw, u) : ''];
    const sets = (x.ex || []).flatMap((e) => e.sets.map((s, i) => [...base, exInfo(e).name, i + 1, s.t || 'working', (exInfo(e).kind === 'assist' ? -1 : 1) * toUnit(s.w || 0, u), s.lr ? `${s.lr[0]} left ${s.lr[1]} right` : s.r, s.rir ?? '', (e.gear || []).join(' '), e.note || '', ...tail]));
    rows.push(...(sets.length ? sets : [[...base, '', '', '', '', '', '', '', '', ...tail]]));
  }
  const cell = (v) => { let s = String(v); if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = `platemates-${today.value}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function PlanSheet({ onClose }) {
  const m = me.value, list = crews.value, own = m.plan, [scope, setScope] = useState(own || !planCrew.value ? 'me' : planCrew.value.id);
  const crew = list.find((c) => c.id === scope), planFor = (id) => weekFor(id === 'me' ? basePlan.value : list.find((c) => c.id === id).plan, today.value);
  const [week, setWeek] = useState(() => [...planFor(scope)]);
  const locked = !!crew && !crew.owner;
  const pickScope = (id) => { setScope(id); setWeek([...planFor(id)]); };
  const save = useAction(async () => {
    if (crew) {
      if (crew.owner) { const r = await api('PATCH', '/crew', { id: crew.id, plan: withPlanVersion(crew.plan, week, today.value) }); setMe(r.me); }
      if (own || planCrew.value?.id !== crew.id) await updateMe({ plan: null, follow: crew.id });
      loadCrew();
    } else await updateMe({ plan: withPlanVersion(basePlan.value, week, today.value) });
    toast('Plan saved.'); onClose();
  });
  return (
    <Sheet title="Your week" onClose={onClose}>
      {list.length > 0 && <label class="field"><span>Train by</span><select value={scope} onChange={(e) => pickScope(e.target.value)}><option value="me">My own plan</option>{list.map((c) => <option key={c.id} value={c.id}>{c.name}'s plan{c.owner ? ' (you set it)' : ''}</option>)}</select></label>}
      {crew?.owner && <p class="quiet">Changes apply to everyone who trains by {crew.name}'s plan.</p>}
      {locked && <p class="quiet">This one is set by whoever runs {crew.name}.</p>}
      <div class="plan">{week.map((f, i) => (
        <label key={i}><Plate color={f ? FOCUS[f].color : 'steel'} size={34} state={f ? 'done' : 'rest'} /><span>{WEEKDAYS[i]}</span>
          <select disabled={locked} value={f || ''} onChange={(e) => setWeek(week.map((x, j) => (j === i ? e.target.value || null : x)))}><option value="">Rest</option>{Object.entries(FOCUS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>
      ))}</div>
      <Err>{save.error}</Err>
      <button class="btn main" disabled={save.busy} onClick={save.run}>Save plan</button>
      <p class="quiet small">Applies from today. Earlier days keep the plan they had.</p>
    </Sheet>
  );
}

function WidgetSheet({ onClose }) {
  const make = useAction(async () => { const r = await api('POST', '/widget-key', {}); setWidgetKey(r.key); setMe({ ...me.value, widget: true, widgetWrites: true }); });
  const off = useAction(async () => { await api('DELETE', '/widget-key', {}); setWidgetKey(null); setMe({ ...me.value, widget: false, widgetWrites: false }); toast('Widget turned off.'); });
  const old = me.value.widget && !me.value.widgetWrites, key = old ? null : widgetKey.value, app = `${location.origin}${location.pathname}`;
  const cp = async (t, said) => toast((await copy(t)) ? said : 'Copying was blocked. Select the text and copy it by hand.');
  return (
    <Sheet title="iPhone widget" onClose={onClose}>
      {!key ? <><p>{old ? 'The widget can now check off creatine and water. Your current key can only read, so make a new one and paste the new script into Scriptable.' : me.value.widget ? 'A widget key already exists on another device. Making a new one stops the old widget.' : 'The widget uses its own key. It can show your day and check off creatine and water, and nothing else.'}</p><Err>{make.error}</Err><button class="btn main" disabled={make.busy} onClick={make.run}>Make widget key</button></>
        : <>
          <ol class="steps">
            <li><span>Install the free app <a href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener">Scriptable</a>.</span></li>
            <li>Copy the script, then paste it into a new script in Scriptable.<button class="btn main" onClick={() => cp(widgetScript(API, key, app), 'Widget script copied.')}>Copy widget script</button></li>
            <li>Add a Scriptable widget to your Home Screen, hold it, tap Edit Widget, and pick your script.</li>
          </ol>
          <p class="quiet">On the medium and large widget, tap Creatine or Water to check it off. On the small one, tap anywhere. Scriptable opens for a moment to save it, and iPhone may take a few minutes to redraw the widget.</p>
          <details><summary>Building your own widget or Shortcut?</summary><p>GET this address for today's tasks and habits as JSON. To check something off, POST to it with <code>&habit=creatine</code>, <code>&habit=water&add=16</code> or <code>&habit=water&done=true</code> at the end.</p><textarea class="code" readOnly rows="4" aria-label="Widget address" onFocus={(e) => e.target.select()} value={`${API}/widget?key=${key}`} /><button class="btn soft" onClick={() => cp(`${API}/widget?key=${key}`, 'Address copied.')}>Copy address</button></details>
          <Err>{off.error || make.error}</Err>
          <div class="row"><button class="textbtn" onClick={make.run}>Make a new key</button><button class="textbtn danger" onClick={off.run}>Turn off widget</button></div>
        </>}
    </Sheet>
  );
}

function CrewSettings({ c }) {
  const [sure, setSure] = useState(false), [open, setOpen] = useState(false);
  const act = useAction(async (fn) => { await fn(); });
  const go1 = async (method, path, body, said) => { const r = await api(method, path, body); if (r.me) setMe(r.me); await loadCrew(); if (said) toast(said); };
  return (
    <div class="card stack">
      <h3>{c.name}</h3>
      <div class="field"><span>What {c.name} sees of you</span><Choice label={`What ${c.name} sees of you`} value={c.share} onChange={(share) => act.run(() => go1('POST', '/crew/share', { id: c.id, share }))} options={SHARE_LEVELS.map((l) => [l, SHARE_TEXT[l][0]])} /><p class="quiet small">{SHARE_TEXT[c.share]?.[1]}</p></div>
      <div class="row wrap"><button class="btn soft slim" onClick={() => shareInvite(c)}><Icon name="share" size={18} />Invite</button><button class="btn soft slim" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'Manage'}</button></div>
      {open && <>
        {c.owner && <label class="field"><span>Crew name</span><input defaultValue={c.name} maxLength="30" onChange={(e) => act.run(() => go1('PATCH', '/crew', { id: c.id, name: e.target.value }, 'Crew renamed.'))} /></label>}
        <div class="row wrap">
          {c.owner && <button class="btn soft slim" onClick={() => act.run(() => go1('PATCH', '/crew', { id: c.id, newCode: true }, 'New invite link made. The old one no longer works.'))}>New invite link</button>}
          {c.owner && <People crew={c} run={act.run} call={go1} />}
          <button class="btn soft slim danger" onClick={() => (sure ? act.run(() => go1('POST', '/crew/leave', { id: c.id }, `You left ${c.name}.`)) : setSure(true))}>{sure ? 'Tap again to leave' : 'Leave crew'}</button></div>
      </>}
      <Err>{act.error}</Err>
    </div>
  );
}

function People({ crew, run, call }) {
  const [open, setOpen] = useState(false), [sure, setSure] = useState(null), mates = (crewData.value?.people || []).filter((p) => p.id !== me.value.id && p.crews.includes(crew.id));
  if (!mates.length) return null;
  return <><button class="btn soft slim" onClick={() => setOpen(true)}>Remove people</button>{open && <Sheet title="People" onClose={() => setOpen(false)}><ul class="list">{mates.map((p) => <li key={p.id} class="row between"><span>{p.name}</span><button class="textbtn danger" onClick={() => (sure === p.id ? run(() => call('POST', '/crew/remove', { crew: crew.id, id: p.id }, `${p.name} was removed.`)) : setSure(p.id))}>{sure === p.id ? 'Tap again to remove' : 'Remove'}</button></li>)}</ul></Sheet>}</>;
}

function DeleteSheet({ onClose }) {
  const [pw, setPw] = useState('');
  const del = useAction(async () => { await api('DELETE', '/me', { key: await deriveKey(me.value.username, pw) }); signOutLocal(); go(''); });
  return (
    <Sheet title="Delete account" onClose={onClose}>
      <form class="stack" onSubmit={(e) => { e.preventDefault(); del.run(); }}><p>This removes your account and every workout, right away and for good. Download your data first if you want to keep it.</p>
        <label class="field"><span>Your password</span><input type="password" autocomplete="current-password" required value={pw} onInput={(e) => setPw(e.target.value)} /></label><Err>{del.error}</Err><button class="btn main danger" disabled={del.busy}>Delete account</button></form>
    </Sheet>
  );
}
