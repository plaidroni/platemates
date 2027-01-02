import { useEffect, useState } from 'preact/hooks';
import { COLORS } from '../shared/catalog.js';
import { hasLog } from '../shared/logic.js';
import { api, deriveKey, hasServer } from './api.js';
import { begin, crews, crewTab, days, me, session, setMe, signedIn, toast, today, tz, loadCrew } from './store.js';
import { back, copy, Err, go, Icon, Plate, useAction, WeekBar } from './ui.jsx';

const LOADED = ['red', 'violet', 'yellow', 'green'].map((color) => ({ done: true, color }));
// An invite survives the trip through sign-up.
const pending = { get: () => { try { return sessionStorage.getItem('invite'); } catch { return null; } }, set: (v) => { try { v ? sessionStorage.setItem('invite', v) : sessionStorage.removeItem('invite'); } catch {} } };

export const Welcome = () => (
  <main class="welcome">
    <WeekBar big slots={LOADED} label="A loaded barbell" />
    <h1>Platemates</h1>
    <p>Every workout puts a plate on your bar. Your friends can see it fill up.</p>
    <div class="stack">
      <button class="btn main" onClick={() => go('signup')}>Create account</button>
      <button class="btn soft" onClick={() => go('signin')}>Sign in</button>
      <button class="textbtn" onClick={() => { begin(); go(''); }}>Look around first</button>
    </div>
  </main>
);

const Head = ({ title }) => <header class="day-head"><button class="iconbtn" aria-label="Back" onClick={() => back()}><Icon name="left" /></button><h1>{title}</h1><span /></header>;

export function SignUp() {
  const [f, setF] = useState({ name: me.value.name, username: '', password: '', color: me.value.color }), [code, setCode] = useState(null), [invite, setInvite] = useState(null);
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  useEffect(() => { const c = pending.get(); if (c && hasServer) api('GET', `/invite?code=${encodeURIComponent(c)}`).then(setInvite).catch(() => {}); }, []);
  const act = useAction(async () => {
    const username = f.username.trim();
    if (!/^[a-zA-Z0-9_.]{3,20}$/.test(username)) throw new Error('Usernames are 3 to 20 letters, numbers, dots or underscores.');
    const first = Object.keys(days.value).filter((d) => hasLog(days.value[d])).sort()[0] || today.value;
    const r = await api('POST', '/auth/signup', { username, name: f.name.trim(), color: f.color, units: me.value.units, tz, since: first, plan: me.value.plan || undefined, habits: me.value.habits || undefined, blocks: me.value.blocks || undefined, invite: pending.get() || undefined, key: await deriveKey(username, f.password) });
    pending.set(null);
    if (r.inviteFailed) toast('That invite link no longer works. Ask your friend for a new one.', { ms: 7000 });
    setCode(r); // sign in after the code has been shown
  });
  if (code) return <Recovery code={code.recovery} onDone={() => { signedIn(code); go(code.me.crew ? 'crew' : ''); }} />;
  return (
    <div class="page auth"><Head title="Create account" />
      {invite && <p class="note">You are joining {invite.name}, with {invite.people} {invite.people === 1 ? 'person' : 'people'} already in.</p>}
      <form class="stack" onSubmit={(e) => { e.preventDefault(); act.run(); }}>
        <label class="field"><span>Your name</span><input value={f.name} onInput={on('name')} required maxLength="24" autocomplete="given-name" /></label>
        <label class="field"><span>Username</span><input value={f.username} onInput={on('username')} required minLength="3" maxLength="20" autocapitalize="none" autocorrect="off" spellcheck={false} autocomplete="username" /></label>
        <label class="field"><span>Password</span><input type="password" value={f.password} onInput={on('password')} required minLength="8" autocomplete="new-password" /><small class="quiet">At least 8 characters</small></label>
        <div class="field"><span>Pick your plate</span><div class="swatches" role="radiogroup" aria-label="Your plate color">{COLORS.map((c) => <button type="button" key={c} role="radio" aria-checked={f.color === c} aria-label={c} onClick={() => setF({ ...f, color: c })}><Plate color={c} size={40} state={f.color === c ? 'done' : 'todo'} /></button>)}</div></div>
        <Err>{act.error}</Err>
        <button class="btn main" disabled={act.busy}>{act.busy ? 'Creating account' : 'Create account'}</button>
        <button type="button" class="textbtn" onClick={() => go('signin')}>I already have an account</button>
      </form>
    </div>
  );
}
function Recovery({ code, onDone }) {
  return (
    <div class="page auth"><h1>Save your recovery code</h1>
      <p>There is no email on your account, so this code is the only way back in if you forget your password. Put it in your notes or password manager.</p>
      <p class="recovery">{code}</p>
      <div class="stack"><button class="btn soft" onClick={async () => toast((await copy(code)) ? 'Recovery code copied.' : 'Copying was blocked. Write the code down instead.')}>Copy code</button><button class="btn main" onClick={onDone}>I saved it</button></div>
    </div>
  );
}
export function SignIn({ reset }) {
  const [f, setF] = useState({ username: '', password: '', code: '' }), [done, setDone] = useState(null);
  const on = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const act = useAction(async () => {
    const key = await deriveKey(f.username, f.password), username = f.username.trim();
    if (reset) { setDone(await api('POST', '/auth/reset', { username, code: f.code, key })); return; }
    signedIn(await api('POST', '/auth/login', { username, key }));
    const inv = pending.get(); go(inv ? `join/${inv}` : '');
  });
  if (done) return <Recovery code={done.recovery} onDone={() => { signedIn(done); go(''); }} />;
  return (
    <div class="page auth"><Head title={reset ? 'Reset password' : 'Sign in'} />
      <form class="stack" onSubmit={(e) => { e.preventDefault(); act.run(); }}>
        <label class="field"><span>Username</span><input value={f.username} onInput={on('username')} required autocapitalize="none" autocorrect="off" spellcheck={false} autocomplete="username" /></label>
        {reset && <label class="field"><span>Recovery code</span><input value={f.code} onInput={on('code')} required autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX" /></label>}
        <label class="field"><span>{reset ? 'New password' : 'Password'}</span><input type="password" value={f.password} onInput={on('password')} required minLength={reset ? 8 : 1} autocomplete={reset ? 'new-password' : 'current-password'} /></label>
        <Err>{act.error}</Err>
        <button class="btn main" disabled={act.busy}>{act.busy ? 'One moment' : reset ? 'Reset password' : 'Sign in'}</button>
        {!reset && <button type="button" class="textbtn" onClick={() => go('reset')}>Forgot your password?</button>}
        {!reset && <button type="button" class="textbtn" onClick={() => go('signup')}>Create an account instead</button>}
      </form>
    </div>
  );
}
export function Join({ code }) {
  const [crew, setCrew] = useState(null), [error, setError] = useState('');
  useEffect(() => { api('GET', `/invite?code=${encodeURIComponent(code)}`).then(setCrew).catch((e) => setError(e.message)); }, [code]);
  const act = useAction(async () => { const r = await api('POST', '/crew/join', { code }); pending.set(null); setMe(r.me); crewTab.value = r.id; await loadCrew(); go('crew'); });
  const already = !!session.value && crew && crews.value.some((c) => c.id === crew.id || c.code === code);
  return (
    <main class="welcome"><WeekBar big slots={LOADED} label="A loaded barbell" />
      {error ? <><h1>Invite not found</h1><p>{error}</p><button class="btn soft" onClick={() => go('')}>Go to the calendar</button></> : !crew ? <p class="quiet">Opening your invite</p> : <>
        <h1>Join {crew.name}</h1><p>{crew.people === 1 ? '1 person is' : `${crew.people} people are`} already training. They will see when you work out, and you choose if they see more.</p>
        {session.value && !already && crews.value.length > 0 && <p class="note">You stay in {crews.value.length === 1 ? crews.value[0].name : `your other ${crews.value.length} crews`} too.</p>}
        <Err>{act.error}</Err>
        <div class="stack">{already ? <button class="btn main" onClick={() => { crewTab.value = crew.id; go('crew'); }}>You are already in, open it</button> : session.value ? <button class="btn main" disabled={act.busy} onClick={act.run}>Join crew</button>
          : <><button class="btn main" onClick={() => { pending.set(code); go('signup'); }}>Create account and join</button><button class="btn soft" onClick={() => { pending.set(code); go('signin'); }}>I have an account</button></>}</div></>}
    </main>
  );
}
