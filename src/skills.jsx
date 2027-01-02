import { useEffect, useRef, useState } from 'preact/hooks';
import { EX } from '../shared/catalog.js';
import { BRANCHES, isHold, midName, nextSkills, SKILLS, skillInfo, skillName, skillProgress, skillSession, skillStates, standardText } from '../shared/skills.js';
import { BLOCKS } from '../shared/blocks.js';
import { blankDay, days, saveDay, today, toast } from './store.js';
import { openNext } from './log.js';
import { go, Icon, niceDate, Plate, Sheet } from './ui.jsx';

const ROW = 142, list = Object.values(SKILLS);
const x = (s) => (s.col * 2 + 1) * 50; // in a 300-wide drawing, three columns
const bestText = (id, b) => b.sets.map((r) => (isHold(id) ? `${r}s` : r)).join(', ');

// Puts steps on top of whatever is planned today; on a rest day it starts a skills workout.
function addToday(ids) {
  const date = today.value, day = blankDay(date), extra = ids.filter((id) => !day.ex.some((e) => e.id === id)).map((id) => ({ id, sets: [] }));
  saveDay(date, { ...(!day.focus && { focus: 'calisthenics' }), ex: [...(day.focus ? day.ex : []), ...extra] });
  openNext.value = ids[0]; go(`day/${date}`);
  toast(extra.length ? `Added ${extra.length === 1 ? midName(extra[0].id) : `${extra.length} steps`} to today.` : 'Already in today\'s workout.');
}

export function SkillsPage({ branch, focus }) {
  const st = skillStates(days.value), keys = Object.keys(BRANCHES), [open, setOpen] = useState(null);
  const count = (b) => list.filter((s) => s.branch === b && st[s.id].state === 'done').length, size = (b) => list.filter((s) => s.branch === b).length;
  const cur = keys.includes(branch) ? branch : keys[0], done = list.filter((s) => st[s.id].state === 'done').length;
  const near = nextSkills(st).filter((id) => skillProgress(id, st[id]) > 0).sort((a, b) => skillProgress(b, st[b]) - skillProgress(a, st[a])).slice(0, 3);
  const tabs = useRef();
  useEffect(() => { const el = tabs.current?.querySelector('[aria-selected="true"]'); if (el) tabs.current.scrollLeft = el.offsetLeft - tabs.current.offsetLeft - (tabs.current.clientWidth - el.offsetWidth) / 2; }, [cur]);
  const goTo = (id) => { setOpen(null); location.replace(`#/skills/${SKILLS[id].branch}/${id}`); };
  return (
    <div class="page skills">
      <header class="page-head"><h1>Skills</h1><p class="quiet"><strong>{done}</strong> of {list.length} unlocked</p></header>
      {done === 0 && <p class="note">Start at the top of a branch. Meet a step's standard in a workout and the next one opens. Already strong? Log a harder step and everything below it is marked as done.</p>}
      {near.length > 0 && <ul class="near">{near.map((id) => <li key={id}><button onClick={() => { goTo(id); setOpen(id); }}><Plate color={BRANCHES[SKILLS[id].branch].color} size={42} state="part" progress={skillProgress(id, st[id])} /><span><strong>{skillName(id)}</strong><small>{nearText(id, st[id])}</small></span></button></li>)}</ul>}
      <button class="btn main" onClick={() => addToday(skillSession(days.value))}><Icon name="plus" size={20} />Add a skills session to today</button>
      <div ref={tabs} class="chips scroll crewtabs" role="tablist" aria-label="Branches">{keys.map((b) => <button key={b} role="tab" class="chip" aria-selected={b === cur} onClick={() => location.replace(`#/skills/${b}`)}>{BRANCHES[b].name}<small>{count(b)}/{size(b)}</small></button>)}</div>
      <Tree key={cur} branch={cur} st={st} focus={focus} onOpen={setOpen} />
      {open && <StepSheet key={open} id={open} st={st} onClose={() => setOpen(null)} onGo={(id) => { goTo(id); setOpen(id); }} />}
    </div>
  );
}
export const keep = (t) => t.replaceAll('-', '-\u2060'); // no line break after a hyphen
const nearText = (id, s) => (s.near < 1 && s.best ? `Best ${bestText(id, s.best)}. Standard ${standardText(SKILLS[id])}.` : `Standard met once. Do it again on another day.`);

// The training block that fits where you are in a branch
const blockFor = (branch, st) => ({ push: 'foundations', dips: 'pull-dip', pull: st['pull-up'].state !== 'done' ? 'first-pull-up' : st['chest-to-bar-pull-up'].state === 'done' || st['straight-bar-dip'].state === 'done' ? 'muscle-up' : 'pull-dip', legs: 'pistol', core: 'foundations', handstand: st['freestanding-handstand'].state === 'done' ? 'handstand-push-up' : 'handstand' })[branch] || (st['tuck-front-lever'].state === 'done' ? 'levers-planche' : 'straight-arm');

function Tree({ branch, st, focus, onOpen }) {
  const b = BRANCHES[branch], steps = list.filter((s) => s.branch === branch), rows = [...new Set(steps.map((s) => s.row))].sort((p, q) => p - q);
  const y = (s) => rows.indexOf(s.row) * ROW, H = rows.length * ROW, ref = useRef();
  useEffect(() => { if (focus) ref.current?.querySelector(`[data-id="${focus}"]`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [focus]);
  const edges = steps.flatMap((s) => s.from.filter((f) => SKILLS[f].branch === branch).map((f) => ({ from: SKILLS[f], to: s, on: st[f].state === 'done' }))).sort((p, q) => p.on - q.on);
  return (
    <section class={`tree c-${b.color}`} aria-label={`${b.name} branch`}>
      <p class="quiet">Leads to: {b.goal.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}</p>
      {b.note && <p class="note small">{b.note}</p>}
      <button class="textbtn" onClick={() => go(`program/add/${blockFor(branch, st)}`)}><Icon name="calendar" size={18} />Plan a {BLOCKS[blockFor(branch, st)].name.toLowerCase()} block</button>
      <div class="tree-body" ref={ref} style={{ height: `${H}px` }}>
        <svg viewBox={`0 0 300 ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {edges.map(({ from, to, on }) => {
            const y1 = y(from) + 34, y2 = y(to) + 6, x1 = x(from), x2 = x(to);
            // cross over early when another step sits below this one, so the line is never read as coming from it
            const early = steps.some((q) => q.col === from.col && q.row > from.row && q.row < to.row), m = early ? y(from) + ROW - 20 : y2 - 26;
            return <path key={`${from.id}${to.id}`} class={on ? 'on' : ''} d={x1 === x2 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}V${m - 14}C${x1} ${m + 8} ${x2} ${m - 10} ${x2} ${m + 26}V${y2}`} />;
          })}
        </svg>
        {steps.map((s) => {
          const v = st[s.id], away = s.from.filter((f) => SKILLS[f].branch !== branch && st[f].state !== 'done');
          return (
            <button key={s.id} data-id={s.id} class={`step-node ${v.state} ${focus === s.id ? 'focus' : ''}`} style={{ left: `${x(s) / 3}%`, top: `${y(s)}px` }} onClick={() => onOpen(s.id)}
              aria-label={`${skillName(s.id)}, ${{ done: 'unlocked', open: 'ready to train', locked: 'locked' }[v.state]}, standard ${standardText(s)}`}>
              <Plate color={b.color} size={58} state={v.state === 'done' ? 'done' : v.state === 'open' ? (skillProgress(s.id, v) > 0 ? 'part' : 'todo') : 'missed'} progress={skillProgress(s.id, v)}>{v.state === 'done' ? <Icon name="check" size={20} /> : v.state === 'locked' ? <Icon name="lock" size={18} /> : ''}</Plate>
              <strong>{keep(skillName(s.id))}</strong><small>{v.state !== 'done' && away.length > 0 ? `Needs ${midName(away[0])}` : standardText(s)}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function StepSheet({ id, st, onClose, onGo }) {
  const s = skillInfo(id), v = st[id], b = BRANCHES[s.branch], missing = s.from.filter((f) => st[f].state !== 'done'), later = s.days > 1;
  // the first unfinished step on the way here
  const first = (n) => { const m = SKILLS[n].from.find((f) => st[f].state !== 'done'); return m ? first(m) : n; }, start = first(id);
  return (
    <Sheet title={s.name} onClose={onClose}>
      <div class={`stack c-${b.color}`}>
        <p>{s.cue}</p>
        <div class="standard"><Plate color={b.color} size={54} state={v.state === 'done' ? 'done' : skillProgress(id, v) > 0 ? 'part' : 'todo'} progress={skillProgress(id, v)}>{v.state === 'done' ? <Icon name="check" size={18} /> : ''}</Plate>
          <div><strong>{standardText(s)}{isHold(id) ? ' holds' : ''}</strong><span class="quiet">{v.state === 'done' ? (v.own ? 'You met the standard.' : 'Covered by a harder step you can do.') : later ? (v.hits ? 'Met once. Do it again on another day to unlock.' : 'In clean form, on two different days.') : 'In clean form, in one workout.'}</span>{v.best && <span class="quiet">Best so far: {bestText(id, v.best)} on {niceDate(v.best.date, { month: 'short', day: 'numeric' })}</span>}</div></div>
        {s.from.length > 0 && <div class="links"><h3>Comes after</h3>{s.from.map((f) => <Link key={f} id={f} st={st} onGo={onGo} />)}</div>}
        {s.to.length > 0 && <div class="links"><h3>Leads to</h3>{s.to.map((f) => <Link key={f} id={f} st={st} onGo={onGo} />)}</div>}
        {v.state === 'locked' ? <>
          <button class="btn main" onClick={() => addToday([start])}>Train {midName(start)} first</button>
          <button class="textbtn" onClick={() => addToday([id])}>I can already do this, let me test it</button>
          <p class="quiet small">{missing.length > 1 ? 'Both steps before this one need to be finished.' : 'Skipping steps can load your joints more than they are ready for, so only test it if you have trained it before.'}</p>
        </> : <button class="btn main" onClick={() => addToday([id])}>{v.state === 'done' ? 'Add to today anyway' : 'Add to today'}</button>}
        {EX[id].uni && <p class="quiet small">Your weaker side is the one that counts.</p>}
      </div>
    </Sheet>
  );
}
const Link = ({ id, st, onGo }) => <button class="link" onClick={() => onGo(id)}><Plate color={BRANCHES[SKILLS[id].branch].color} size={30} state={st[id].state === 'done' ? 'done' : 'todo'} /><span>{skillName(id)}</span><span class="quiet">{st[id].state === 'done' ? 'Done' : standardText(SKILLS[id])}</span></button>;
