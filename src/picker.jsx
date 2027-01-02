import { useMemo, useState } from 'preact/hooks';
import { EQUIPMENT, EX, EXERCISES, exInfo, FOCUS, GEAR, GRIPS, GROUPS, POSITIONS, readVariant, STYLES, variantId } from '../shared/catalog.js';
import { days } from './store.js';
import { Choice, Icon, Sheet } from './ui.jsx';

const Pick = ({ label, value, none, options, onChange }) => (
  <label class="field"><span>{label}</span><select value={value || ''} onChange={(e) => onChange(e.target.value || null)}><option value="">{none}</option>{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
);

// How you do an exercise: one side at a time, other equipment, grip, position, style, gear.
export function OptionsSheet({ entry, taken = [], logged, action, onSave, onClose }) {
  const start = readVariant(entry.id), listed = EX[start.base], usual = listed?.eq;
  const [v, setV] = useState({ ...start, uni: start.uni ?? !!listed?.uni }), [gear, setGear] = useState(entry.gear || []);
  const set = (k) => (x) => setV({ ...v, [k]: x }), id = variantId(start.base, v), info = exInfo({ ...entry, id }), clash = id !== entry.id && taken.includes(id);
  const others = Object.fromEntries(Object.entries(EQUIPMENT).filter(([k]) => k !== usual));
  return (
    <Sheet title="Options" onClose={onClose}>
      <form class="stack" onSubmit={(e) => { e.preventDefault(); if (!clash) onSave({ id, ...(entry.name && { name: entry.name }), ...(entry.kind && { kind: entry.kind }), gear: gear.length ? gear : undefined }); }}>
        <p class="variant"><strong>{info.title || info.name}</strong>{info.detail && <span class="quiet">{info.detail}</span>}</p>
        <div class="field"><span>Sides</span><Choice label="Sides" value={v.uni} onChange={set('uni')} options={[[false, 'Both together'], [true, 'One at a time']]} /></div>
        <div class="pair">
          <Pick label="Equipment" value={v.eq === usual ? null : v.eq} none={usual ? EQUIPMENT[usual] : 'Not set'} options={others} onChange={set('eq')} />
          <Pick label="Grip or handle" value={v.grip} none="Usual" options={GRIPS} onChange={set('grip')} />
          <Pick label="Position" value={v.pos} none="Usual" options={POSITIONS} onChange={set('pos')} />
          <Pick label="Style" value={v.style} none="Normal" options={STYLES} onChange={set('style')} />
        </div>
        <div class="field"><span>Gear</span><div class="chips" role="group" aria-label="Gear">{Object.entries(GEAR).map(([k, name]) => <button type="button" key={k} class="chip" aria-pressed={gear.includes(k)} onClick={() => setGear(gear.includes(k) ? gear.filter((g) => g !== k) : [...gear, k])}>{name}</button>)}</div></div>
        {clash ? <p class="error" role="alert">That version is already in this workout.</p>
          : id !== entry.id && <p class="note small">{info.name} keeps its own history, targets and bests.{logged ? ` The ${logged === 1 ? 'set' : `${logged} sets`} you logged today will move to it.` : ''}</p>}
        <button class="btn main" disabled={clash}>{action}</button>
      </form>
    </Sheet>
  );
}

export function ExercisePicker({ title = 'Add exercise', have, focus, onPick, onClose }) {
  const [q, setQ] = useState(''), [group, setGroup] = useState(''), [eq, setEq] = useState(''), [kind, setKind] = useState('weight'), [max, setMax] = useState(40), [opts, setOpts] = useState(null);
  const list = useMemo(() => {
    const used = {}, own = {};
    for (const d of Object.values(days.value)) for (const e of d.ex || []) if (e.sets?.length) {
      used[e.id] = (used[e.id] || 0) + 1;
      if (e.name || e.id.includes('~')) own[e.id] = { ...exInfo(e), id: e.id, entry: { id: e.id, ...(e.name && { name: e.name }), ...(e.kind && { kind: e.kind }) } };
    }
    const base = new Set(FOCUS[focus]?.ex || []), near = new Set([...base].map((id) => EX[id]?.group));
    if ([...near].some((g) => REGION_LEGS.includes(g))) REGION_LEGS.forEach((g) => near.add(g));
    const rank = (e) => (used[e.id] || 0) * 3 + (base.has(e.id) ? 6 : 0) + (near.has(e.group) ? 2 : 0);
    return [...Object.values(own), ...EXERCISES].filter((e) => !have.includes(e.id)).map((e) => [rank(e), e]).sort((a, b) => b[0] - a[0]).map(([, e]) => e);
  }, []);
  const words = q.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  // match from the start of words, so "lateral" does not find "unilateral"; name matches come first
  const starts = (text) => { const t = text.toLowerCase().split(/[^a-z0-9]+/); return words.every((x) => t.some((w) => w.startsWith(x))); };
  const found = list.filter((e) => (!group || e.group === group) && (!eq || e.eq === eq) && starts(`${e.name} ${e.muscles} ${EQUIPMENT[e.eq] || ''}${e.uni ? ' unilateral single one side' : ''}`));
  const hits = words.length ? [...found.filter((e) => starts(e.name)), ...found.filter((e) => !starts(e.name))] : found;
  const name = q.trim(), exact = list.some((e) => e.name.toLowerCase() === name.toLowerCase()), reset = (f) => (x) => { f(x); setMax(40); };
  return (
    <Sheet title={title} onClose={onClose}>
      <div class="filters">
        <input type="search" placeholder={`Search ${EXERCISES.length} exercises`} aria-label="Search exercises" value={q} onInput={(e) => reset(setQ)(e.target.value)} />
        <div class="chips scroll" role="group" aria-label="Muscle">{[['', 'All'], ...Object.entries(GROUPS)].map(([k, label]) => <button key={k} type="button" class="chip" aria-pressed={group === k} onClick={() => reset(setGroup)(k)}>{label}</button>)}</div>
        <select aria-label="Equipment" value={eq} onChange={(e) => reset(setEq)(e.target.value)}><option value="">Any equipment</option>{Object.entries(EQUIPMENT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      <ul class="list picks-list">
        {hits.slice(0, max).map((e) => (
          <li key={e.id}><button onClick={() => onPick(e.entry || { id: e.id })}><span>{e.title || e.name}</span><span class="quiet">{e.detail && `${e.detail}. `}{GROUPS[e.group] || 'Yours'}{EQUIPMENT[e.eq] && e.group !== 'cardio' && `, ${EQUIPMENT[e.eq].toLowerCase()}`}{e.uni && ', one side'}</span></button>
            {e.kind !== 'cardio' && <button class="iconbtn" aria-label={`Options for ${e.name}`} onClick={() => setOpts(e.entry || { id: e.id })}><Icon name="sliders" size={22} /></button>}</li>
        ))}
      </ul>
      {hits.length > max && <button class="btn soft" onClick={() => setMax(max + 80)}>Show more</button>}
      {!hits.length && <p class="quiet">Nothing matches. {name.length > 1 ? 'Add it as your own below, or clear a filter.' : 'Try clearing a filter.'}</p>}
      {name.length > 1 && !exact && (
        <div class="custom"><p>Not in the list? Add "{name}" as your own.</p>
          <Choice label="Measured in" value={kind} onChange={setKind} options={[['weight', 'Weight'], ['body', 'Bodyweight'], ['assist', 'Assisted'], ['time', 'Time'], ['cardio', 'Cardio']]} />
          <button class="btn main" onClick={() => onPick({ id: `my-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || Date.now()}`, name: name.slice(0, 50), kind })}>Add {name}</button></div>
      )}
      {opts && <OptionsSheet entry={opts} taken={have} action="Add to workout" onClose={() => setOpts(null)} onSave={(e) => onPick(e)} />}
    </Sheet>
  );
}
const REGION_LEGS = ['quads', 'hamstrings', 'glutes', 'calves'];
