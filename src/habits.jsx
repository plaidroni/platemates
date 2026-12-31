import { useState } from 'preact/hooks';
import { creatineStreak, DEFAULT_HABITS, fmtGoal, fmtWater, GAL, OZ, waterDone } from '../shared/logic.js';
import { habitAct, habits, me, today, toast, units, updateMe } from './store.js';
import { Choice, Err, Icon, Plate, Sheet, useAction } from './ui.jsx';
import { burst, buzz } from './confetti.js';

const RUNS = [7, 14, 30, 60, 100, 150, 200, 250, 300, 365];

export function Daily() {
  const cfg = me.value.habits, date = today.value, u = units.value, [edit, setEdit] = useState(false);
  if (cfg && !cfg.creatine && !cfg.water) return null;
  if (!cfg) return (
    <section class="daily"><div class="daily-head"><h2>Daily</h2></div>
      <p class="quiet">Track creatine and water each day. Only you can see it.</p>
      <button class="btn soft" onClick={() => setEdit(true)}>Set up</button>
      {edit && <HabitSheet onClose={() => setEdit(false)} />}
    </section>
  );
  const row = habits.value[date] || {}, ml = row.water || 0, full = waterDone(ml, cfg.goal), run = creatineStreak(habits.value, date);
  const cups = u === 'lb' ? [8, 16, 24].map((n) => [n * OZ, `${n} oz`]) : [250, 500, 750].map((n) => [n, `${n} ml`]);
  const creatine = (e) => {
    const on = !row.creatine; habitAct({ k: 'creatine', on }); buzz();
    if (!on) return;
    const n = creatineStreak(habits.value, date);
    if (RUNS.includes(n)) { burst(e.currentTarget, 46); toast(`Creatine ${n} days in a row.`, { star: true }); }
  };
  const water = (act, el) => { habitAct({ k: 'water', ...act }); buzz(); if (!full && waterDone(habits.value[date]?.water || 0, cfg.goal)) { burst(el, 34, ['#1F5BD8', '#6F9BFF', '#FFFFFF']); toast(`${fmtGoal(cfg.goal, u)} of water, done.`); } };
  return (
    <section class="daily" aria-label="Daily">
      <div class="daily-head"><h2>Daily</h2><button class="textbtn" onClick={() => setEdit(true)}>Edit</button></div>
      {cfg.creatine && (
        <button class="habit" role="checkbox" aria-checked={!!row.creatine} onClick={creatine}>
          <Plate color="violet" size={46} state={row.creatine ? 'done' : 'todo'}>{row.creatine ? <Icon name="check" size={17} /> : ''}</Plate>
          <span class="habit-text"><strong>Creatine</strong><span class="quiet">{[cfg.grams && `${cfg.grams} g`, run > 1 && `${run} days in a row`].filter(Boolean).join(', ') || (row.creatine ? 'Taken' : 'Tap when you have taken it')}</span></span>
        </button>
      )}
      {cfg.water && (
        <div class="water">
          <button class="habit" role="checkbox" aria-checked={full} aria-label={`Water, ${fmtWater(ml, u)} of ${fmtGoal(cfg.goal, u)}. Mark ${full ? 'not done' : 'done'}`} onClick={(e) => water({ set: full ? 0 : cfg.goal }, e.currentTarget)}>
            <Plate color="blue" size={46} state={full ? 'done' : ml ? 'part' : 'todo'} progress={Math.min(1, ml / cfg.goal)}>{full ? <Icon name="check" size={17} /> : ''}</Plate>
            <span class="habit-text"><strong>Water</strong><span class="quiet">{fmtWater(ml, u)} of {fmtGoal(cfg.goal, u)}{u === 'lb' && ` (${Math.round(cfg.goal / OZ)} oz)`}</span></span>
          </button>
          <div class="cups">
            <button class="cup" aria-label={`Take back ${cups[0][1]}`} disabled={!ml} onClick={() => water({ add: -Math.round(cups[0][0]) })}><Icon name="minus" size={18} /></button>
            {cups.map(([n, label]) => <button key={label} class="cup" onClick={(e) => water({ add: Math.round(n) }, e.currentTarget)}>+{label}</button>)}
          </div>
        </div>
      )}
      {edit && <HabitSheet onClose={() => setEdit(false)} />}
    </section>
  );
}

export function HabitSheet({ onClose }) {
  const u = units.value, now = me.value.habits || DEFAULT_HABITS, per = u === 'lb' ? GAL : 1000;
  const [f, setF] = useState({ creatine: now.creatine, water: now.water, grams: now.grams ? String(now.grams) : '', goal: String(Math.round((now.goal / per) * 100) / 100) });
  const save = useAction(async () => {
    const goal = parseFloat(f.goal.replace(',', '.')) * per, grams = parseFloat(f.grams.replace(',', '.'));
    if (f.water && !(goal >= 250 && goal <= 15000)) throw new Error(u === 'lb' ? 'Set a water goal between 0.07 and 3.9 gallons.' : 'Set a water goal between 0.25 and 15 liters.');
    await updateMe({ habits: { creatine: f.creatine, water: f.water, goal: Math.round(goal) || now.goal, ...(grams > 0 && { grams: Math.min(50, grams) }) } });
    onClose();
  });
  const onOff = [[true, 'Track'], [false, 'Off']];
  return (
    <Sheet title="Daily habits" onClose={onClose}>
      <form class="stack" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
        <div class="field"><span>Creatine</span><Choice label="Creatine" value={f.creatine} onChange={(creatine) => setF({ ...f, creatine })} options={onOff} /></div>
        {f.creatine && <label class="field"><span>Your amount in grams</span><input inputMode="decimal" placeholder="Optional" value={f.grams} onInput={(e) => setF({ ...f, grams: e.target.value })} /></label>}
        <div class="field"><span>Water</span><Choice label="Water" value={f.water} onChange={(water) => setF({ ...f, water })} options={onOff} /></div>
        {f.water && <label class="field"><span>Daily goal in {u === 'lb' ? 'gallons' : 'liters'}</span><input inputMode="decimal" required value={f.goal} onInput={(e) => setF({ ...f, goal: e.target.value })} /></label>}
        <Err>{save.error}</Err>
        <button class="btn main" disabled={save.busy}>Save</button>
        <p class="quiet small">Only you can see these. Your crew never does.</p>
      </form>
    </Sheet>
  );
}
