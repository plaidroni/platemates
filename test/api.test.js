// End-to-end tests against the real Worker runtime with a throwaway local database.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { todayIn, addDays, plannedFocus, withPlanVersion, monday } from '../shared/logic.js';

const PORT = 8799, dir = mkdtempSync(join(tmpdir(), 'platemates-'));
const args = ['-c', 'worker/wrangler.jsonc', '--persist-to', dir];
let proc;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
before(async () => {
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'platemates', '--local', ...args], { env, stdio: 'ignore' });
  proc = spawn('npx', ['wrangler', 'dev', '--port', PORT, ...args], { env, stdio: 'ignore', detached: true });
  for (let i = 0; i < 120; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 250)); }
  throw new Error('worker did not start');
});
after(() => { try { process.kill(-proc.pid); } catch {} });

const call = async (method, path, body, token) => {
  const r = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const K = (c) => c.repeat(64), tz = 'UTC', today = todayIn(tz);
const every = withPlanVersion(null, Array(7).fill('legs'), monday(today)); // so today is never a rest day
const log = { date: today, focus: 'legs', done: true, updated: Date.now(), note: 'my secret', bw: 81, feel: 2,
  ex: [{ id: 'bench-press', sets: [{ w: 102.058, r: 5 }] }], prs: [{ id: 'bench-press', name: 'Bench press', kind: 'weight', w: 102.058, r: 5, gain: 4 }], badges: ['count:1', 'club:bench-press:225:lb'] };
let a, b, c, crewCode;

test('sign up, sign in, wrong password, duplicate name', async () => {
  a = await call('POST', '/auth/signup', { username: 'Ana', name: 'Ana', key: K('a'), tz });
  assert.equal(a.status, 200); assert.match(a.recovery, /^\w{4}-\w{4}-\w{4}-\w{4}$/);
  assert.equal((await call('POST', '/auth/signup', { username: 'ana', key: K('a'), tz })).status, 409);
  assert.equal((await call('POST', '/auth/login', { username: 'ana', key: K('b') })).status, 401);
  assert.equal((await call('POST', '/auth/login', { username: 'ANA', key: K('a') })).status, 200);
  assert.equal((await call('GET', '/sync', null, K('0'))).status, 401);
  assert.ok(!JSON.stringify(a.me).includes('pass'));
});
test('days sync and the newest edit wins', async () => {
  await call('POST', '/days', { days: [log], stats: { total: 1, streak: 0, streakWeek: monday(today) } }, a.token);
  await call('POST', '/days', { days: [{ ...log, note: 'older', updated: log.updated - 1000 }] }, a.token);
  const s = await call('GET', '/sync', null, a.token);
  assert.equal(s.days.length, 1); assert.equal(s.days[0].note, 'my secret');
  assert.equal((await call('GET', `/sync?since=${Date.now() + 60000}`, null, a.token)).days.length, 0);
});
test('crew by invite, sharing levels enforced on the server', async () => {
  const made = await call('POST', '/crew', { name: 'Garage' }, a.token);
  crewCode = made.me.crew.code;
  assert.deepEqual([(await call('GET', `/invite?code=${crewCode}`)).name, (await call('GET', '/invite?code=NOPE')).status], ['Garage', 404]);
  b = await call('POST', '/auth/signup', { username: 'ben', name: 'Ben', key: K('b'), tz, invite: crewCode });
  assert.equal(b.me.crew.name, 'Garage');
  c = await call('POST', '/auth/signup', { username: 'outsider', name: 'Cy', key: K('c'), tz });
  assert.equal((await call('GET', '/crew', null, c.token)).crew, null);

  const see = async () => (await call('GET', '/crew', null, b.token)).days.find((d) => d.u === a.me.id);
  let d = await see(), raw = JSON.stringify(d);
  assert.equal(d.prs[0].gain, 4); assert.equal(d.prs[0].w, undefined); assert.equal(d.top, undefined); assert.deepEqual(d.badges, ['count:1']);
  await call('PATCH', '/me', { share: 'checkins' }, a.token); d = await see();
  assert.equal(d.prs, undefined); assert.equal(d.done, true);
  await call('PATCH', '/me', { share: 'everything' }, a.token); d = await see();
  assert.equal(d.top[0].w, 102.058); raw += JSON.stringify(d);
  assert.ok(!/secret|"bw"|"feel"/.test(raw));
});
test('reactions and nudges only inside the crew', async () => {
  assert.equal((await call('POST', '/react', { to: a.me.id, date: today, emoji: '🔥' }, c.token)).status, 404);
  assert.equal((await call('POST', '/react', { to: a.me.id, date: today, emoji: '🔥' }, b.token)).status, 200);
  assert.equal((await call('POST', '/react', { to: a.me.id, date: today, emoji: '💩' }, b.token)).status, 400);
  assert.equal((await call('GET', '/crew', null, a.token)).reactions[0].emoji, '🔥');
  assert.equal((await call('POST', '/nudge', { to: a.me.id }, b.token)).status, 409); // already trained
  await call('PATCH', '/me', { plan: every }, b.token);
  assert.equal((await call('POST', '/nudge', { to: b.me.id }, a.token)).status, 200);
  assert.equal((await call('GET', '/crew', null, b.token)).nudges.length, 1);
});
test('widget endpoint', async () => {
  const { key } = await call('POST', '/widget-key', {}, b.token);
  const w = await call('GET', `/widget?key=${key}`);
  assert.equal(w.status, 'todo'); assert.equal(w.tasks.length, 5); assert.match(w.message, /Ana is waiting/); assert.deepEqual(w.crew.map((x) => [x.name, x.done]), [['Ana', true]]);
  assert.equal((await call('GET', '/sync', null, key)).status, 401); // read-only key cannot sign in
  await call('DELETE', '/widget-key', {}, b.token);
  assert.ok((await call('GET', `/widget?key=${key}`)).error);
});
test('crew ownership, plan, new code, removal', async () => {
  assert.equal((await call('PATCH', '/crew', { name: 'x' }, b.token)).status, 403);
  const p = await call('PATCH', '/crew', { plan: withPlanVersion(null, ['push', null, null, null, null, null, null], '2026-01-05'), newCode: true }, a.token);
  assert.notEqual(p.me.crew.code, crewCode); assert.equal(plannedFocus(p.me.crew.plan, '2026-01-05'), 'push');
  assert.equal((await call('POST', '/crew/join', { code: crewCode }, c.token)).status, 404);
  assert.equal((await call('POST', '/crew/remove', { id: b.me.id }, a.token)).status, 200);
  assert.equal((await call('GET', '/crew', null, b.token)).crew, null);
});
test('recovery code resets the password and signs out other devices', async () => {
  assert.equal((await call('POST', '/auth/reset', { username: 'ana', code: 'WRONG', key: K('d') })).status, 401);
  const r = await call('POST', '/auth/reset', { username: 'ana', code: a.recovery.toLowerCase(), key: K('d') });
  assert.equal(r.status, 200); assert.equal((await call('GET', '/sync', null, a.token)).status, 401); a.token = r.token;
});
test('delete account removes everything', async () => {
  assert.equal((await call('DELETE', '/me', { key: K('a') }, a.token)).status, 401);
  assert.equal((await call('DELETE', '/me', { key: K('d') }, a.token)).status, 200);
  assert.equal((await call('POST', '/auth/login', { username: 'ana', key: K('d') })).status, 401);
});
test('sign-in attempts are limited', async () => {
  let last; for (let i = 0; i < 11; i++) last = await call('POST', '/auth/login', { username: 'ben', key: K('0') });
  assert.equal(last.status, 429);
});
