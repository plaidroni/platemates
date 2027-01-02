import { render } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import './style.css';
import { hasServer } from './api.js';
import { begin, session, started, toasts } from './store.js';
import { Icon, route, Star } from './ui.jsx';
import { Home, MyCalendar } from './calendar.jsx';
import { DayPage } from './day.jsx';
import { CrewPage } from './crew.jsx';
import { CheckIn, openQuestion } from './habits.jsx';
import { ProgramPage } from './program.jsx';
import { SkillsPage } from './skills.jsx';
import { SettingsPage, YouPage } from './you.jsx';
import { Join, SignIn, SignUp, Welcome } from './auth.jsx';
import { Celebration } from './celebrate.jsx';
import './live.js';

const TABS = [['', 'Calendar', 'calendar'], ['skills', 'Skills', 'skills'], ['crew', 'Crew', 'crew'], ['you', 'You', 'you']];
function App() {
  const [page = '', arg, arg2] = route.value;
  let body = null;
  if (page === 'join' && hasServer) body = <Join code={arg} />;
  else if (!session.value && page === 'signup') body = <SignUp />;
  else if (!session.value && page === 'signin') body = <SignIn key="in" />;
  else if (!session.value && page === 'reset') body = <SignIn key="reset" reset />;
  else if (!started.value) { if (hasServer) body = <Welcome />; else begin(); }
  if (body) return <><div class="solo">{body}</div><Toasts /></>;

  const tab = page === 'crew' || page === 'skills' ? page : ['you', 'settings'].includes(page) ? 'you' : '';
  const due = openQuestion() === 'today';
  const side = page === 'day' ? <DayPage date={arg} /> : page === 'crew' ? <CrewPage id={arg} /> : page === 'skills' ? <SkillsPage branch={arg} focus={arg2} /> : page === 'program' ? <ProgramPage add={arg === 'add' ? arg2 : null} /> : page === 'you' ? <YouPage /> : page === 'settings' ? <SettingsPage /> : <Home />;
  const home = side.type === Home;
  return (
    <div class={`shell ${home ? 'is-home' : ''} ${page === 'day' ? 'is-day' : ''}`}>
      <nav class="tabs" aria-label="Main">{TABS.map(([to, label, icon]) => <a key={to} href={`#/${to}`} aria-current={tab === to ? 'page' : undefined}><Icon name={icon} /><span>{label}</span>{due && !to && <b class="dot" aria-label="Creatine not checked off" />}</a>)}</nav>
      <div class="left"><CheckIn /><MyCalendar selected={page === 'day' ? arg : null} /></div>
      <main class="right">{side}</main>
      <Celebration /><Toasts />
    </div>
  );
}
// A popover, re-shown for each message, so it also appears above open sheets.
function Toasts() {
  const ref = useRef(), list = toasts.value;
  useLayoutEffect(() => { const el = ref.current; if (!el.showPopover) return; if (el.matches(':popover-open')) el.hidePopover(); if (list.length) el.showPopover(); }, [list]);
  return <div ref={ref} class="toasts" popover="manual" role="status">{list.map((t) => <p key={t.id} class="toast">{t.star && <Star size={18} />}{t.text}</p>)}</div>;
}

render(<App />, document.getElementById('app'));
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data === 'home') { location.hash = '/'; scrollTo(0, 0); } });
