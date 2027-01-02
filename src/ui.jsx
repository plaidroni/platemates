import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { FOCUS } from '../shared/catalog.js';

/* ---------- navigation ---------- */
const parseRoute = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
export const route = signal(parseRoute());
let depth = 0;
addEventListener('hashchange', () => {
  const next = parseRoute(), was = route.value[0];
  const apply = () => { route.value = next; };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && innerWidth < 960 && was !== next[0]) { const t = document.startViewTransition(() => { apply(); return new Promise((r) => setTimeout(r)); }); t.ready.catch(() => {}); t.finished.catch(() => {}); }
  else apply();
  if (!(was === 'skills' && next[0] === 'skills')) scrollTo(0, 0);
});
export const go = (path) => { depth++; location.hash = `/${path}`; };
export const back = (fallback = '') => { if (depth > 0) { depth--; history.back(); } else location.replace(`#/${fallback}`); };

/* ---------- icons ---------- */
const P = {
  calendar: <><rect x="3" y="4.5" width="18" height="16" rx="3" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /></>,
  crew: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.4-4 3-6 6.5-6s6.1 2 6.5 6" /><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.6c1.8.9 2.8 2.7 3 5.4" /></>,
  you: <path d="M3 17l5-6 4 3.5L20.5 5M15 5h5.5v5.5" />,
  left: <path d="M15 5l-7 7 7 7" />, right: <path d="M9 5l7 7-7 7" />,
  plus: <path d="M12 5v14M5 12h14" />, minus: <path d="M5 12h14" />, x: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M4.5 12.5l5 5L19.5 7" />, more: <path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" />,
  gear: <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" /></>,
  bell: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 21h4" />,
  share: <path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 13v6.5h14V13" />,
  skills: <><circle cx="12" cy="4.8" r="2.6" /><circle cx="5.5" cy="18.5" r="2.6" /><circle cx="18.5" cy="18.5" r="2.6" /><path d="M12 7.500v3.500M5.5 15.800c0-3 2.500-4.8 6.500-4.800s6.5 1.8 6.5 4.8" /></>,
  blocks: <><rect x="3" y="5" width="8" height="6" rx="1.8" /><rect x="13" y="5" width="8" height="6" rx="1.8" /><rect x="3" y="14" width="18" height="5" rx="1.8" /></>,
  up: <path d="M5 15l7-7 7 7" />, down: <path d="M5 9l7 7 7-7" />,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  sliders: <><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.6" /><circle cx="8" cy="17" r="2.6" /></>,
  swap: <path d="M4 8h14l-4-4M20 16H6l4 4" />, trash: <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" />,
};
export const Icon = ({ name, size = 24 }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{P[name]}</svg>
);
export const Star = ({ size = 14 }) => <svg class="star" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l3.2 6.9 7.3.9-5.4 5.1 1.4 7.4L12 18.1 5.5 21.8l1.4-7.4L1.5 9.3l7.3-.9z" /></svg>;

/* ---------- plates and bars ---------- */
export const Plate = ({ color = 'steel', size = 44, state = 'done', progress = 0, children, class: c = '' }) => (
  <span class={`plate ${state} c-${color} ${c}`} style={{ '--s': `${size}px`, '--p': progress }}><span class="hub">{children}</span></span>
);
const H = { 45: 46, 35: 38, 25: 31, 10: 24, 5: 18, 2.5: 14, 1.25: 11, 20: 46, 15: 38 };
const TINT = { lb: { 45: 'blue', 35: 'yellow', 25: 'green', 10: 'black', 5: 'red', 2.5: 'violet' }, kg: { 25: 'red', 20: 'blue', 15: 'yellow', 10: 'green', 5: 'black', 2.5: 'red', 1.25: 'steel' } };
// One end of a loaded barbell, seen from the side.
export const BarEnd = ({ plates, unit }) => {
  let x = 58;
  return (
    <svg class="barend" viewBox="0 0 190 52" role="img" aria-label={plates.length ? `Each side: ${plates.join(', ')} ${unit}` : 'Empty bar'}>
      <rect class="steel" x="0" y="24" width="50" height="4" rx="1" /><rect class="steel" x="50" y="17" width="6" height="18" rx="2" /><rect class="steel" x="56" y="22.5" width="130" height="7" rx="2" />
      {plates.map((p, i) => { const h = (unit === 'kg' && p === 25 ? 50 : H[p]) || 12, w = p >= 20 ? 11 : p >= 10 ? 9 : 6, at = x; x += w + 1.5; return <rect key={`${i}-${p}`} class={`slide c-${TINT[unit][p]}`} x={at} y={26 - h / 2} width={w} height={h} rx="2.5" />; })}
    </svg>
  );
};
// A whole barbell: one pair of plates per planned workout this week.
export const WeekBar = ({ slots, label, big }) => {
  const n = Math.max(slots.length, 1), w = 11, gap = 2.5, inner = 34;
  return (
    <svg class={`weekbar ${big ? 'big' : ''}`} viewBox="-110 -26 220 52" role="img" aria-label={label}>
      <rect class="steel" x="-108" y="-3" width="216" height="6" rx="2" /><rect class="steel" x={-inner} y="-9" width="5" height="18" rx="2" /><rect class="steel" x={inner - 5} y="-9" width="5" height="18" rx="2" />
      {slots.map((s, i) => {
        const pw = n > 5 ? 8 : w, h = 46 - i * (n > 5 ? 2.5 : 4), x = inner + 2 + i * (pw + gap);
        return [x, -x - pw].map((px) => <rect key={`${i}${px}`} class={s.done ? `slide c-${s.color}` : 'slot'} x={px} y={-h / 2} width={pw} height={h} rx="3" />);
      })}
    </svg>
  );
};
export const Avatar = ({ person, size = 40 }) => <span class={`avatar c-${person.color || 'steel'}`} style={{ '--s': `${size}px` }} aria-hidden="true">{[...(person.name || '?')][0].toUpperCase()}</span>;
export const colorOf = (f) => FOCUS[f]?.color || 'steel';

/* ---------- controls ---------- */
export function Sheet({ title, onClose, children, wide }) {
  const ref = useRef(), gone = useRef(false);
  // closing on the way out must not also close whichever sheet replaced this one
  useEffect(() => { const d = ref.current; d.showModal(); return () => { gone.current = true; if (d.open) d.close(); }; }, []);
  return (
    <dialog ref={ref} class={`sheet ${wide ? 'wide' : ''}`} aria-label={title} onClose={() => gone.current || onClose()} onClick={(e) => e.target === ref.current && onClose()}>
      <div class="sheet-in">
        <header class="sheet-head"><h2>{title}</h2><button class="iconbtn" aria-label="Close" onClick={onClose}><Icon name="x" /></button></header>
        {children}
      </div>
    </dialog>
  );
}
// Number with big plus and minus buttons. Hold to repeat.
export function Stepper({ label, value, onChange, step = 1, min = 0, max = 2000, decimal, suffix }) {
  const [draft, setDraft] = useState(null);
  const live = useRef(value); live.current = value;
  const hold = useRef();
  const stop = () => { clearTimeout(hold.current); hold.current = null; };
  useEffect(() => stop, []);
  const bump = (dir) => {
    const v = live.current ?? 0;
    // land on neat multiples when starting from an odd number
    let n = dir > 0 ? Math.floor(v / step + 1e-6) * step + step : Math.ceil(v / step - 1e-6) * step - step;
    n = Math.round(Math.min(max, Math.max(min, n)) * 100) / 100; live.current = n; setDraft(null); onChange(n);
  };
  const press = (dir) => (e) => {
    if (e.button) return;
    bump(dir); let wait = 420;
    const again = () => { bump(dir); wait = Math.max(60, wait * 0.75); hold.current = setTimeout(again, wait); };
    stop(); hold.current = setTimeout(again, wait);
  };
  const key = (dir) => (e) => { if (e.detail === 0) bump(dir); }; // keyboard and screen reader clicks
  const btn = (dir, name) => (
    <button type="button" class="step" aria-label={`${dir > 0 ? 'More' : 'Less'} ${label.toLowerCase()}`} onPointerDown={press(dir)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onClick={key(dir)} onContextMenu={(e) => e.preventDefault()}><Icon name={name} size={22} /></button>
  );
  return (
    <div class="stepper">
      {btn(-1, 'minus')}
      <label><input inputMode={decimal ? 'decimal' : 'numeric'} autocomplete="off" value={draft ?? value ?? ''} aria-label={label} style={{ width: `${String(draft ?? value ?? '').length + 0.5}ch` }}
        onFocus={(e) => e.target.select()}
        onInput={(e) => { const t = e.target.value.replace(',', '.').replace(decimal ? /[^\d.]/g : /\D/g, ''); setDraft(t); const n = parseFloat(t); if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))); }}
        onBlur={() => setDraft(null)} /><span>{suffix || label.toLowerCase()}</span></label>
      {btn(1, 'plus')}
    </div>
  );
}
export const Choice = ({ label, value, options, onChange }) => (
  <div class="choice" role="radiogroup" aria-label={label}>
    {options.map(([v, text]) => <button type="button" role="radio" aria-checked={value === v} key={String(v)} onClick={() => onChange(v)}>{text}</button>)}
  </div>
);
// Runs an async action with a busy state and shows its error in place.
export function useAction(fn) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = async (...a) => { if (busy) return; setBusy(true); setError(''); try { return await fn(...a); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  return { run, busy, error, setError };
}
export const Err = ({ children }) => (children ? <p class="error" role="alert">{children}</p> : null);
export const copy = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };
export const niceDate = (d, o = { weekday: 'long', month: 'long', day: 'numeric' }) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', o);
