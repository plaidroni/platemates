import { useEffect, useRef } from 'preact/hooks';
import { FOCUS } from '../shared/catalog.js';
import { badgeInfo, fmtShort, gainText, setCount, toUnit, volume, weekStats } from '../shared/logic.js';
import { celebration, days, me, plan, units } from './store.js';
import { back, colorOf, Icon, Plate, Star, WeekBar } from './ui.jsx';
import { barSlots } from './calendar.jsx';
import { DayExtras } from './day.jsx';
import { CreatineAsk } from './habits.jsx';
import { BRANCHES, SKILLS, skillName, standardText } from '../shared/skills.js';
import { burst, buzz, rain } from './confetti.js';

const CHEERS = ['Nice work.', 'That one counts.', 'Showed up and did it.', 'Another plate on the bar.', 'Future you says thanks.'];

export function Celebration() {
  const c = celebration.value;
  return c ? <Stage key={c.badge || c.date} c={c} /> : null;
}
function Stage({ c }) {
  const ref = useRef(), u = units.value;
  const close = () => { if (!celebration.value) return; celebration.value = null; if (c.kind === 'finish' && location.hash.startsWith('#/day')) back(); };
  const badges = c.kind === 'badge' ? [c.badge] : c.badges, top = [...badges].sort((a, b) => weight(b) - weight(a))[0];
  const big = badges.length > 0 || c.prs?.length > 0;
  useEffect(() => {
    const d = ref.current; d.showModal(); buzz(big ? [30, 50, 30, 50, 80] : 30);
    const t = setTimeout(() => (big ? rain() : burst(d.querySelector('.drop'), 40)), 380);
    return () => { clearTimeout(t); if (d.open) d.close(); };
  }, []);

  const day = c.date && days.value[c.date], f = day && FOCUS[day.focus], info = top && badgeInfo(top, u);
  const skill = c.badge?.startsWith('skill:') && SKILLS[c.badge.slice(6)], color = skill ? BRANCHES[skill.branch].color : day ? colorOf(day.focus) : 'red';
  const vol = day ? volume(day) : 0, sets = day ? setCount(day) : 0, w = c.date && weekStats(days.value, plan.value, me.value.since, c.date);
  const mins = day?.start && day?.end ? Math.round((day.end - day.start) / 6e4) : 0;
  const facts = [sets > 0 && [sets, sets === 1 ? 'set' : 'sets'], vol > 0 && [fmtShort(toUnit(vol, u)), `${u} lifted`], mins >= 5 && [mins, 'minutes']].filter(Boolean);
  const headline = info ? info.title : c.prs?.length ? (c.prs.length > 1 ? `${c.prs.length} new bests` : 'New best') : `${f?.name || 'Workout'}, done`;
  return (
    <dialog ref={ref} class={`party c-${color}`} aria-label={headline} onClose={close}>
      <div class="party-in">
        <div class="drop"><Plate color={color} size={168}><strong class={String(info?.big || '').length > 3 ? 'long' : ''}>{info ? info.big : c.prs?.length ? <Star size={44} /> : <Icon name="check" size={48} />}</strong></Plate></div>
        <h1>{headline.replaceAll('-', '-\u2060')}</h1>
        <p class="lead">{info ? info.text : c.prs?.length ? `${c.prs[0].name}, ${gainText(c.prs[0], u)}.` : CHEERS[Number(c.date.slice(8)) % CHEERS.length]}</p>
        {skill && c.opened?.length > 0 && <div class="opened"><h2>Now open</h2><ul>{c.opened.map((id) => <li key={id}><Plate color={BRANCHES[SKILLS[id].branch].color} size={44} state="todo" /><span><strong>{skillName(id)}</strong><small>{standardText(SKILLS[id])}</small></span></li>)}</ul></div>}
        {c.kind === 'finish' && (
          <>
            {(badges.length > 1 || (info && c.prs?.length > 0) || c.prs?.length > 1) && <ul class="wins">
              {badges.filter((b) => b !== top).map((b) => <li key={b}><Star size={18} />{badgeInfo(b, u).title}</li>)}
              {(info ? c.prs : c.prs.slice(1)).map((p) => <li key={p.id}><Star size={18} />{p.name}, {gainText(p, u)}</li>)}
            </ul>}
            <div class="party-week"><WeekBar big slots={barSlots(days.value, plan.value, me.value.since, c.date)} label={`${w.done} of ${w.goal} this week`} /><p>{w.goal === 0 ? 'A bonus workout this week.' : w.done >= w.goal ? 'Your bar is full for the week.' : `${w.done} of ${w.goal} on the bar this week.`}</p></div>
            {facts.length > 0 && <dl class="facts">{facts.map(([v, l]) => <div key={l}><dd>{v}</dd><dt>{l}</dt></div>)}</dl>}
            <CreatineAsk />
            <DayExtras date={c.date} />
          </>
        )}
        <button class="btn main" autofocus onClick={close}>{c.kind === 'finish' ? 'Done' : 'Keep going'}</button>
      </div>
    </dialog>
  );
}
// Rarer moments win the big plate.
const weight = (b) => { const [k, a, n] = b.split(':'); return k === 'skill' ? 700 : k === 'club' ? 500 + Number(n) : k === 'streak' ? 300 + Number(a) * 10 : k === 'count' ? (a === '1' ? 2000 : 100 + Number(a)) : k === 'load' ? 200 + Number(a) / 1e4 : 50; };
