// End-to-end tests against the real Worker runtime with a throwaway local database.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { todayIn, addDays, plannedFocus, withPlanVersion, monday } from '../shared/logic.js';

const PORT = 8799, dir = mkdtempSync(join(tmpdir(), 'platemates-'));
const PUSH = 8798;
const args = ['-c', 'worker/wrangler.jsonc', '--persist-to', dir];
let proc;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
before(async () => {
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'platemates', '--local', ...args], { env, stdio: 'ignore' });
  proc = spawn('npx', ['wrangler', 'dev', '--test-scheduled', '--var', `PUSH_TEST_HOST:127.0.0.1:${PUSH}`, '--port', PORT, ...args], { env, stdio: 'ignore', detached: true });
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
test('training together: only people in the session can log for each other', async () => {
  const card = { focus: 'legs', ex: [{ id: 'back-squat', tip: { sets: 4, w: 100, r: 6 } }] }, op = { k: 'add', ex: { id: 'back-squat' }, set: { i: 'x1', w: 100, r: 6, at: Date.now() } };
  const started = await call('POST', '/live', { date: today, card }, a.token);
  assert.equal(started.people.length, 1);
  assert.equal((await call('POST', '/live/op', { to: a.me.id, op }, b.token)).status, 403); // same crew, not joined
  assert.equal((await call('POST', '/live', { join: started.id, date: today, card }, c.token)).status, 409); // no crew
  assert.deepEqual((await call('GET', '/crew', null, b.token)).live, []); // Ana already finished today
  const joined = await call('POST', '/live', { join: started.id, date: today, card }, b.token);
  assert.equal(joined.people.length, 2);
  assert.ok(!/secret|"bw"|"feel"/.test(JSON.stringify(joined)));
  assert.equal((await call('GET', '/crew', null, a.token)).live[0].u, b.me.id);
  const { seq } = await call('POST', '/live/op', { to: b.me.id, op }, a.token);
  assert.equal((await call('POST', '/live/op', { to: a.me.id, op }, a.token)).status, 403); // not for yourself
  const seen = await call('GET', '/live', null, b.token);
  assert.equal(seen.ops[0].seq, seq); assert.equal(seen.ops[0].from, a.me.id);
  assert.equal((await call('GET', `/live?tag=${seen.tag}`, null, b.token)).same, true);
  assert.equal((await call('GET', '/live', null, a.token)).ops.length, 1); // still on its way, so Ana sees it too
  await call('POST', '/days', { days: [{ date: today, focus: 'legs', ex: [{ id: 'back-squat', sets: [{ ...op.set, by: a.me.id }] }], opSeq: seq, updated: Date.now() }] }, b.token);
  const after = await call('GET', '/live', null, a.token);
  assert.equal(after.ops.length, 0); assert.equal(after.people.find((p) => p.id === b.me.id).day.ex[0].sets.length, 1);
  await call('POST', '/live/leave', {}, b.token);
  assert.equal((await call('POST', '/live/op', { to: b.me.id, op }, a.token)).status, 403);
  assert.equal((await call('GET', '/live', null, b.token)).id, null);
});
test('habits from the app and the widget', async () => {
  const { key } = await call('POST', '/widget-key', {}, b.token), W = `/widget?key=${key}`;
  assert.equal((await call('POST', W, { habit: 'creatine' })).status, 409); // not turned on
  await call('PATCH', '/me', { habits: { creatine: true, water: true, goal: 3407 } }, b.token);
  const act = { id: 'w1', date: today, k: 'water', add: 500 };
  await call('POST', '/habits', { acts: [act] }, b.token);
  assert.equal((await call('POST', '/habits', { acts: [act] }, b.token)).rows[0].water, 500); // a retry counts once
  let w = await call('POST', W, { habit: 'creatine' });
  assert.equal(w.habits[0].done, true);
  assert.equal((await call('POST', `${W}&habit=creatine&done=false`)).habits[0].done, false);
  w = await call('POST', W, { habit: 'water', add: 16 }); assert.equal(w.habits[1].amount, 33);
  w = await call('POST', W, { habit: 'water', done: true }); assert.equal(w.habits[1].done, true);
  assert.equal((await call('GET', W)).habits[1].progress, 1);
  assert.equal((await call('POST', W, { habit: 'water', add: 'lots' })).status, 400);
  assert.equal((await call('GET', '/sync', null, b.token)).habits[0].water, 3407);
  assert.ok(!JSON.stringify(await call('GET', '/crew', null, a.token)).includes('creatine')); // private
  await call('DELETE', '/widget-key', {}, b.token);
});
test('blocks are saved, cleaned and change what the widget and crew see', async () => {
  const start = monday(today), blocks = [{ id: 'x1', key: 'first-pull-up', mode: 'swap', weeks: 6, start, from: start, evil: 1 }, { key: 'nope', start }];
  const r = await call('PATCH', '/me', { blocks }, b.token);
  assert.deepEqual(r.me.blocks, [{ id: 'x1', key: 'first-pull-up', start, from: start, weeks: 6, mode: 'swap' }]);
  const ben = (await call('GET', '/crew', null, a.token)).people.find((p) => p.id === b.me.id);
  assert.equal(plannedFocus(ben.plan, start), 'calisthenics'); assert.equal(plannedFocus(ben.plan, addDays(start, 1)), null);
  const { key } = await call('POST', '/widget-key', {}, b.token), w = await call('GET', `/widget?key=${key}`);
  assert.equal(w.block.name, 'First pull-up'); assert.equal(w.block.week, 1);
  await call('PATCH', '/me', { blocks: [] }, b.token); await call('DELETE', '/widget-key', {}, b.token);
});
test('evening reminder: signed, once a day, only when creatine is open', async () => {
  const got = [], server = createServer((q, s) => { got.push({ url: q.url, auth: q.headers.authorization, ttl: q.headers.ttl }); s.statusCode = q.url === '/gone' ? 410 : 201; s.end(); }).listen(PUSH, '127.0.0.1');
  const at = (h) => Date.parse(`${today}T${String(h).padStart(2, '0')}:03:00Z`), run = (h) => fetch(`http://127.0.0.1:${PORT}/__scheduled?cron=3+*+*+*+*&time=${at(h)}`);
  const P = `http://127.0.0.1:${PUSH}`;
  const { key } = await call('GET', '/push', null, c.token); assert.match(key, /^[\w-]{87}$/); assert.equal((await call('GET', '/push', null, c.token)).key, key);
  assert.equal((await call('POST', '/push', { endpoint: 'https://example.com/x' }, c.token)).status, 400); // not a push service
  await call('PATCH', '/me', { habits: { creatine: true, water: false, remind: 0 } }, c.token);
  await call('POST', '/push', { endpoint: `${P}/phone` }, c.token); await call('POST', '/push', { endpoint: `${P}/gone` }, c.token);
  const hour = new Date().getUTCHours();
  await run(hour); assert.equal(got.length, 0); // reminders off
  // the local runtime ignores the time above, so set the hour around now instead
  await call('PATCH', '/me', { habits: { creatine: true, water: false, remind: Math.max(1, hour) } }, c.token);
  if (hour >= 1) {
    await run(hour); assert.deepEqual(got.map((x) => x.url).sort(), ['/gone', '/phone']);
    const jwt = got[0].auth.match(/^vapid t=([^,]+), k=(.+)$/), [h, p, sig] = jwt[1].split('.'), raw = (x) => Buffer.from(x, 'base64url'); assert.equal(jwt[2], key);
    const pub = await crypto.subtle.importKey('raw', raw(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, raw(sig), Buffer.from(`${h}.${p}`))); assert.equal(JSON.parse(raw(p)).aud, P);
    await run(hour); assert.equal(got.length, 2); // only once
  }
  server.close();
});
test('crew ownership, plan, new code, removal', async () => {
  assert.equal((await call('PATCH', '/crew', { name: 'x' }, b.token)).status, 403);
  const p = await call('PATCH', '/crew', { plan: withPlanVersion(null, ['push', null, null, null, null, null, null], '2026-01-05'), newCode: true }, a.token);
  assert.notEqual(p.me.crew.code, crewCode); assert.equal(plannedFocus(p.me.crew.plan, '2026-01-05'), 'push');
  assert.equal((await call('POST', '/crew/join', { code: crewCode }, c.token)).status, 404);
  assert.equal((await call('POST', '/crew/remove', { id: b.me.id }, a.token)).status, 200);
  assert.equal((await call('GET', '/crew', null, b.token)).crew, null);
});
test('several crews at once, each with its own sharing', async () => {
  const mk = async (n, k) => call('POST', '/auth/signup', { username: n, name: n, key: K(k), tz });
  const [p, q, z] = [await mk('pat', '1'), await mk('quinn', '2'), await mk('zed', '3')];
  const gym = (await call('POST', '/crew', { name: 'Gym' }, p.token)).me.crews[0], fam = (await call('POST', '/crew', { name: 'Family' }, p.token)).me.crews[1];
  assert.equal((await call('POST', '/crew/join', { code: gym.code }, q.token)).id, gym.id);
  assert.equal((await call('POST', '/crew/join', { code: fam.code }, z.token)).id, fam.id);
  await call('POST', '/days', { days: [log] }, p.token);
  await call('POST', '/crew/share', { id: gym.id, share: 'everything' }, p.token);
  await call('POST', '/crew/share', { id: fam.id, share: 'checkins' }, p.token);
  assert.equal((await call('POST', '/crew/share', { id: fam.id, share: 'everything' }, q.token)).status, 404);
  const see = async (t) => (await call('GET', '/crew', null, t));
  const all = await see(p.token);
  assert.deepEqual(all.people.map((x) => x.name).sort(), ['pat', 'quinn', 'zed']); assert.equal(all.crews.length, 2);
  assert.ok((await see(q.token)).days[0].top); assert.equal((await see(z.token)).days[0].top, undefined);
  assert.deepEqual((await see(z.token)).people.map((x) => x.name).sort(), ['pat', 'zed']); // never sees the other crew
  assert.equal((await call('POST', '/react', { to: q.me.id, date: today, emoji: '🔥' }, z.token)).status, 404);
  await call('POST', '/react', { to: p.me.id, date: today, emoji: '🔥' }, q.token);
  assert.equal((await see(p.token)).reactions.length, 1); assert.equal((await see(z.token)).reactions.length, 0);
  // a session stays inside its crew
  const card = { focus: 'legs', ex: [] }, live = await call('POST', '/live', { date: today, card, crew: gym.id }, p.token);
  assert.equal((await call('POST', '/live', { join: live.id, date: today, card }, z.token)).status, 404);
  assert.equal((await call('POST', '/live', { join: live.id, date: today, card }, q.token)).people.length, 2);
  // joining the second crew too: the more open setting counts, and people appear once
  await call('POST', '/crew/join', { code: gym.code }, z.token);
  const both = await see(z.token);
  assert.ok(both.days[0].top); assert.equal(both.people.filter((x) => x.name === 'pat').length, 1); assert.equal(both.people.find((x) => x.name === 'pat').crews.length, 2);
  // plans: follow a chosen crew, and keep the plan after leaving
  const pushDay = withPlanVersion(null, ['push', null, null, null, null, null, null], '2026-01-05');
  await call('PATCH', '/crew', { id: gym.id, plan: pushDay }, p.token);
  assert.equal(plannedFocus((await see(p.token)).people.find((x) => x.name === 'zed').plan, '2026-01-05'), 'legs'); // Family came first
  assert.equal((await call('PATCH', '/me', { follow: gym.id }, z.token)).me.follow, gym.id);
  assert.equal(plannedFocus((await see(p.token)).people.find((x) => x.name === 'zed').plan, '2026-01-05'), 'push');
  const left = await call('POST', '/crew/leave', { id: gym.id }, z.token);
  assert.equal(left.me.crews.length, 1); assert.equal(plannedFocus(left.me.plan, '2026-01-05'), 'push');
  // removing someone from one crew leaves the other alone; leaving hands it over
  assert.equal((await call('POST', '/crew/remove', { crew: gym.id, id: z.me.id }, p.token)).status, 404);
  await call('POST', '/crew/leave', { id: gym.id }, p.token);
  const after = (await call('GET', '/sync', null, q.token)).me;
  assert.equal(after.crews[0].owner, true); assert.equal((await see(p.token)).crews.length, 1);
  assert.equal((await call('GET', '/live', null, p.token)).id, null);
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
