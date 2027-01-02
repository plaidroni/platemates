import { useEffect, useState } from 'preact/hooks';
import { FOCUS } from '../shared/catalog.js';
import { addBlocks, blockAt, blockDays, blockEnd, blockInfo, BLOCKS, blockStats, blockWeekNo, composePlan, editBlock, moveBlock, newBlock, PHASE_TEXT, phaseOf, PROGRAMS, removeBlock, stepToward } from '../shared/blocks.js';
import { addDays, dow, monday, plannedFocus, weekFor, WEEKDAYS } from '../shared/logic.js';
import { BRANCHES, midName, SKILLS, skillName, skillProgress, skillStates, standardText } from '../shared/skills.js';
import { basePlan, blocks, days, plan, saveBlocks, today, toast } from './store.js';
import { back, Choice, Err, go, Icon, niceDate, Plate, Sheet, Stepper, useAction } from './ui.jsx';

const short = (d) => niceDate(d, { month: 'short', day: 'numeric' });
const span = (b) => `${short(b.from > b.start ? b.from : b.start)} to ${short(blockEnd(b))}`;
const weeksText = (n) => `${n} ${n === 1 ? 'week' : 'weeks'}`;
const modeText = (b) => (b.mode === 'swap' ? 'Instead of your week' : b.mode === 'add' ? 'On top of your week' : b.key === 'normal' ? 'Your usual plan' : 'Your week, new targets');

const WeekDots = ({ b, now }) => (
  <ol class="weekdots" aria-label={`Week ${now} of ${b.weeks}`}>{Array.from({ length: b.weeks }, (_, i) => { const n = i + 1; return <li key={n} class={n < now ? 'past' : n === now ? 'here' : ''}><i /><span>{b.weeks <= 7 ? phaseOf(b, n) : n}</span></li>; })}</ol>
);

/* ---------- on the calendar page ---------- */
export function BlockStrip() {
  const b = blockAt(blocks.value, today.value), next = blocks.value.find((x) => x.start > today.value);
  if (!b || b.key === 'normal') return (
    <button class="strip" onClick={() => go('program')}><Icon name="blocks" /><span class="strip-text">{next ? `${blockInfo(next).name} starts ${WEEKDAYS[dow(next.start)]}, ${short(next.start)}.` : 'Work towards something for a few weeks. Add a training block.'}</span><Icon name="right" size={20} /></button>
  );
  const info = blockInfo(b), n = blockWeekNo(b, today.value), phase = phaseOf(b, n);
  return (
    <button class={`blockcard c-${info.color}`} onClick={() => go('program')}>
      <span class="blockcard-top"><strong>{info.name}</strong><span>Week {n} of {b.weeks}</span></span>
      <WeekDots b={b} now={n} /><span class="quiet">{PHASE_TEXT[phase]}</span>
    </button>
  );
}

/* ---------- program page ---------- */
export function ProgramPage({ add }) {
  const list = blocks.value, now = today.value, cur = blockAt(list, now), soon = list.filter((b) => b.start > now), past = list.filter((b) => blockEnd(b) < now).reverse();
  const [sheet, setSheet] = useState(add ? { add } : null);
  useEffect(() => { if (add) { setSheet({ add }); history.replaceState(null, '', '#/program'); } }, [add]);
  const move = async (id, by) => { try { await saveBlocks(moveBlock(list, id, by, now)); } catch (e) { toast(e.message); } };
  const end = soon.at(-1) || cur;
  return (
    <div class="page program">
      <header class="day-head"><button class="iconbtn" aria-label="Back" onClick={() => back('')}><Icon name="left" /></button><h1>Program</h1><button class="btn soft slim" onClick={() => setSheet({ add: true })}><Icon name="plus" size={18} />Add</button></header>
      {cur ? <Current b={cur} onEdit={() => setSheet({ edit: cur.id })} /> : (
        <div class="card stack"><h2>{soon.length ? 'Normal weeks for now' : 'No block right now'}</h2><p>{soon.length ? `${blockInfo(soon[0]).name} starts on ${niceDate(soon[0].start)}.` : 'A block is a few weeks with one aim, like your first pull-up or a muscle-up. It can sit on top of your normal week or take its place, and your week comes back when it ends.'}</p>{!soon.length && <button class="btn main" onClick={() => setSheet({ add: true })}>Add a block</button>}</div>
      )}
      {soon.length > 0 && <section><h2>Coming up</h2>
        <ol class="timeline">{soon.map((b, i) => { const t = blockInfo(b); return (
          <li key={b.id} class={`c-${t.color}`}>
            <button class="tl-main" onClick={() => setSheet({ edit: b.id })} aria-label={`${t.name}, ${weeksText(b.weeks)}, ${span(b)}. Edit`}><Plate color={t.color} size={46}>{b.weeks}</Plate><span><strong>{t.name}</strong><small>{weeksText(b.weeks)}, {span(b)}</small><small>{modeText(b)}</small></span></button>
            <span class="tl-move"><button class="iconbtn" aria-label={`Move ${t.name} earlier`} disabled={i === 0} onClick={() => move(b.id, -1)}><Icon name="up" size={20} /></button><button class="iconbtn" aria-label={`Move ${t.name} later`} disabled={i === soon.length - 1} onClick={() => move(b.id, 1)}><Icon name="down" size={20} /></button></span>
          </li>); })}</ol></section>}
      {end && <p class="quiet">From {short(addDays(blockEnd(end), 1))} you are back to your normal week. <button class="inline" onClick={() => setSheet({ add: true })}>Add another block</button></p>}
      {past.length > 0 && <section><h2>Finished</h2><ul class="timeline done">{past.map((b) => { const t = blockInfo(b), s = blockStats(b, days.value, plan.value, now); return <li key={b.id}><span class="tl-main"><Plate color={t.color} size={46}><Icon name="check" size={17} /></Plate><span><strong>{t.name}</strong><small>{span(b)}</small><small>{s.done} {s.done === 1 ? 'workout' : 'workouts'} done</small></span></span></li>; })}</ul></section>}
      {sheet?.add && <AddSheet start={sheet.add === true ? null : sheet.add} onClose={() => setSheet(null)} />}
      {sheet?.edit && list.some((b) => b.id === sheet.edit) && <EditSheet b={list.find((b) => b.id === sheet.edit)} onClose={() => setSheet(null)} />}
    </div>
  );
}

function Current({ b, onEdit }) {
  const t = blockInfo(b), now = today.value, n = blockWeekNo(b, now), phase = phaseOf(b, n), s = blockStats(b, days.value, plan.value, now);
  return (
    <>
      <section class={`blocknow c-${t.color}`} aria-label="Current block">
        <div class="row between"><h2>{t.name}</h2><button class="textbtn" onClick={onEdit}>Edit</button></div>
        <p>Week {n} of {b.weeks}, until {short(blockEnd(b))}. {PHASE_TEXT[phase]}</p>
        <WeekDots b={b} now={n} />
        <p><strong>{s.done} of {s.goal}</strong> workouts done in this block.</p>
      </section>
      <section class={`c-${t.color}`}><h2>This week</h2><div class="card"><Week week={Array.from({ length: 7 }, (_, i) => plannedFocus(plan.value, addDays(monday(now), i)) || null)} marks={blockDays(b, basePlan.value, now)} /></div>{blockDays(b, basePlan.value, now).length > 0 && <p class="quiet small">Underlined days carry the block's own exercises.</p>}</section>
      {t.goals.length > 0 && <Goals ids={t.goals} />}
    </>
  );
}
// Where each goal stands on the skill tree
function Goals({ ids, title = 'Working towards' }) {
  const st = skillStates(days.value);
  return (
    <section><h2>{title}</h2><ul class="goals">{ids.map((id) => {
      const s = SKILLS[id], done = st[id].state === 'done', next = done ? id : stepToward(st, id);
      return <li key={id}><button class="goal" onClick={() => go(`skills/${s.branch}/${next}`)}><Plate color={BRANCHES[s.branch].color} size={48} state={done ? 'done' : 'part'} progress={next === id ? skillProgress(id, st[id]) : 0.04}>{done ? <Icon name="check" size={17} /> : ''}</Plate><span><strong>{skillName(id)}</strong><small>{done ? 'You can do this' : next === id ? `Standard: ${standardText(s)}` : `Next step: ${midName(next)}, ${standardText(SKILLS[next])}`}</small></span></button></li>;
    })}</ul></section>
  );
}

const Week = ({ week, marks = [] }) => <div class="planrow">{week.map((f, i) => <span key={i} class={marks.includes(i) ? 'marked' : ''}><small>{WEEKDAYS[i].slice(0, 3)}</small><Plate color={f ? FOCUS[f].color : 'steel'} size={32} state={f ? 'done' : 'rest'} /><small>{f ? FOCUS[f].short : 'Rest'}</small></span>)}</div>;
const MODES = [['add', 'On top of my week'], ['swap', 'Instead of my week']];
function ModePicker({ b, onChange }) {
  const base = weekFor(basePlan.value, today.value), probe = { ...b, start: monday(today.value), from: monday(today.value), weeks: 1 };
  return (
    <div class="field"><span>How it fits</span><Choice label="How it fits" value={b.mode} onChange={onChange} options={MODES} />
      <p class="quiet small">{b.mode === 'add' ? 'Your own exercises stay. The block puts its two main exercises first on two or three training days, never two days in a row.' : 'The block has its own workouts. Your normal week comes back when it ends.'}</p>
      <Week week={b.mode === 'add' ? base : weekFor(composePlan(basePlan.value, [probe]), today.value)} marks={blockDays(probe, basePlan.value, today.value)} />
      <p class="quiet small">Underlined days carry the block.</p></div>
  );
}

function EditSheet({ b, onClose }) {
  const [f, setF] = useState({ weeks: b.weeks, mode: b.mode }), [sure, setSure] = useState(false), t = blockInfo(b), now = today.value, running = b.start <= now, least = running ? blockWeekNo(b, now) : 1;
  const save = useAction(async () => { await saveBlocks(editBlock(blocks.value, b.id, { weeks: Math.max(least, f.weeks), mode: f.mode }, now)); toast('Block saved.'); onClose(); });
  const remove = useAction(async () => { await saveBlocks(removeBlock(blocks.value, b.id, now)); toast(running ? 'Block ended. Your normal week is back.' : 'Block removed.'); onClose(); });
  return (
    <Sheet title={t.name} onClose={onClose}>
      <div class={`stack c-${t.color}`}>
        <p>{t.about || 'Your own block.'}</p>
        <Stepper label="Weeks" value={f.weeks} onChange={(weeks) => setF({ ...f, weeks })} min={least} max={16} />
        {(t.sessions || (b.goal && !b.week)) && <ModePicker b={{ ...b, mode: f.mode }} onChange={(mode) => setF({ ...f, mode })} />}
        <Err>{save.error || remove.error}</Err>
        <button class="btn main" disabled={save.busy} onClick={save.run}>Save</button>
        <button class="textbtn danger" onClick={() => (sure ? remove.run() : setSure(true))}>{sure ? `Tap again to ${running ? 'end it today' : 'remove it'}` : running ? 'End this block' : 'Remove this block'}</button>
      </div>
    </Sheet>
  );
}

/* ---------- adding ---------- */
function AddSheet({ start, onClose }) {
  const [tab, setTab] = useState(start ? 'blocks' : 'programs'), [pick, setPick] = useState(start && BLOCKS[start] ? { name: BLOCKS[start].name, keys: [start], ...BLOCKS[start] } : null);
  const st = skillStates(days.value), can = (id) => st[id].state === 'done';
  if (pick) return <PlaceSheet pick={pick} onBack={() => setPick(null)} onClose={onClose} />;
  const Row = ({ x, sub, onClick }) => <li><button onClick={onClick}><Plate color={x.color} size={42}>{x.weeks}</Plate><span><strong>{x.name}</strong><small>{x.about}</small>{sub && <small class="hint">{sub}</small>}</span><Icon name="right" size={20} /></button></li>;
  return (
    <Sheet title="Add to your program" onClose={onClose}>
      <Choice label="What to add" value={tab} onChange={setTab} options={[['programs', 'Programs'], ['blocks', 'Single blocks'], ['own', 'My own']]} />
      {tab === 'programs' && <ul class="blocklist">{Object.values(PROGRAMS).map((p) => { const weeks = p.blocks.reduce((n, k) => n + BLOCKS[k].weeks, 0); return <Row key={p.name} x={{ ...p, weeks }} sub={`${weeksText(weeks)}: ${p.blocks.map((k) => BLOCKS[k].name.toLowerCase()).join(', then ')}`} onClick={() => setPick({ ...p, weeks, keys: p.blocks })} />; })}</ul>}
      {tab === 'blocks' && <ul class="blocklist">{Object.entries(BLOCKS).map(([k, b]) => <Row key={k} x={b} sub={b.after && !can(b.after) ? `Best once you can do: ${midName(b.after)}, ${standardText(SKILLS[b.after])}` : b.goals?.every(can) ? 'You can already do everything this builds to.' : null} onClick={() => setPick({ ...b, keys: [k] })} />)}</ul>}
      {tab === 'own' && <OwnForm onNext={(b) => setPick({ name: b.name, color: blockInfo(b).color, weeks: b.weeks, about: '', keys: ['custom'], custom: b })} />}
    </Sheet>
  );
}

function OwnForm({ onNext }) {
  const [f, setF] = useState({ name: '', weeks: 4, goal: '', tune: '', own: false, week: [...weekFor(basePlan.value, today.value)] }), set = (k) => (v) => setF({ ...f, [k]: v });
  return (
    <form class="stack" onSubmit={(e) => { e.preventDefault(); onNext(newBlock('custom', { name: f.name.trim() || 'My block', weeks: f.weeks, mode: f.own ? 'swap' : 'add', ...(f.goal && { goal: f.goal }), ...(f.own && { week: f.week }), ...(f.tune && { tune: f.tune === 'easy' ? 'easy' : f.tune === 'strength' ? [3, 6] : [8, 12] }) })); }}>
      <label class="field"><span>Name</span><input value={f.name} maxLength="30" placeholder="My block" onInput={(e) => set('name')(e.target.value)} /></label>
      <Stepper label="Weeks" value={f.weeks} onChange={set('weeks')} min={1} max={16} />
      <label class="field"><span>Skill to work towards</span><select value={f.goal} onChange={(e) => set('goal')(e.target.value)}><option value="">None</option>{Object.entries(BRANCHES).map(([k, b]) => <optgroup key={k} label={b.name}>{Object.values(SKILLS).filter((s) => s.branch === k).map((s) => <option key={s.id} value={s.id}>{skillName(s.id)}</option>)}</optgroup>)}</select></label>
      <label class="field"><span>Sets and reps on your lifts</span><select value={f.tune} onChange={(e) => set('tune')(e.target.value)}><option value="">As usual</option><option value="strength">Strength, 3 to 6 reps</option><option value="muscle">Muscle, 8 to 12 reps</option><option value="easy">Easy, lighter and fewer sets</option></select></label>
      <div class="field"><span>Week</span><Choice label="Week" value={f.own} onChange={set('own')} options={[[false, 'Keep my week'], [true, 'Different days']]} /></div>
      {f.own && <div class="plan">{f.week.map((x, i) => <label key={i}><Plate color={x ? FOCUS[x].color : 'steel'} size={34} state={x ? 'done' : 'rest'} /><span>{WEEKDAYS[i]}</span><select value={x || ''} onChange={(e) => set('week')(f.week.map((y, j) => (j === i ? e.target.value || null : y)))}><option value="">Rest</option>{Object.entries(FOCUS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>)}</div>}
      <button class="btn main">Next</button>
    </form>
  );
}

function PlaceSheet({ pick, onBack, onClose }) {
  const now = today.value, list = blocks.value, tail = list.filter((b) => blockEnd(b) >= now).at(-1), skill = pick.keys.some((k) => BLOCKS[k]?.sessions);
  const [mode, setMode] = useState('add'), [when, setWhen] = useState(tail ? 'last' : dow(now) < 2 ? 'now' : 'next');
  const [items] = useState(() => pick.keys.map((k) => pick.custom || newBlock(k))), ready = items.map((b) => (BLOCKS[b.key]?.sessions ? { ...b, mode } : b));
  const next = addBlocks(list, ready, when, now), mine = next.filter((b) => items.some((i) => i.id === b.id)), cut = when !== 'last' && blockAt(list, now);
  const save = useAction(async () => { await saveBlocks(next); toast(`${pick.name} added.`); onClose(); });
  const options = [['now', 'Today'], ['next', 'Next Monday'], ...(tail ? [['last', `After ${blockInfo(tail).name.toLowerCase()}`]] : [])], first = items.find((b) => BLOCKS[b.key]?.sessions);
  return (
    <Sheet title={pick.name} onClose={onClose}>
      <div class={`stack c-${pick.color}`}>
        {pick.about && <p>{pick.about}</p>}
        {pick.keys.length === 1 && pick.goals?.length > 0 && <Goals ids={pick.goals} title="Builds to" />}
        {skill && <ModePicker b={{ ...first, mode }} onChange={setMode} />}
        <div class="field"><span>Start</span><Choice label="Start" value={when} onChange={setWhen} options={options} /></div>
        <ol class="timeline plain">{mine.map((b) => { const t = blockInfo(b); return <li key={b.id}><span class="tl-main"><Plate color={t.color} size={38}>{b.weeks}</Plate><span><strong>{t.name}</strong><small>{weeksText(b.weeks)}, {span(b)}</small></span></span></li>; })}</ol>
        {cut && <p class="note small">{blockInfo(cut).name} ends early to make room. Anything planned after it moves back.</p>}
        <Err>{save.error}</Err>
        <button class="btn main" disabled={save.busy} onClick={save.run}>Add to my program</button>
        <button class="textbtn" onClick={onBack}>Choose something else</button>
      </div>
    </Sheet>
  );
}
