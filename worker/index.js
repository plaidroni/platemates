// Platemates server: a Cloudflare Worker with a D1 database. No dependencies.
import { COLORS, REACTIONS, SHARE_LEVELS } from '../shared/catalog.js';
import {
  addDays, applyHabit, cleanCard, cleanDay, cleanHabitAct, cleanHabits, cleanOp, cleanPlan, diffDays, GAL, habitList, isDate, limitPub, liveDay, monday,
  OZ, plannedFocus, pubDay, todayIn, widgetPayload,
} from '../shared/logic.js';

const SESSION_MS = 180 * 864e5;
const CREW_MAX = 20;
const LIVE_MAX = 8, LIVE_MS = 6 * 36e5; // a shared session lasts at most 6 hours
const CORS = {
  'Access-Control-Allow-Origin': '*', // auth is a bearer token, never a cookie, so any origin is safe
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

class Fail extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new Fail(status, message); };
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

/* ---------- small helpers ---------- */
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const ABC = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const code = (n) => { // unbiased pick from ABC
  let out = '';
  while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 240 && out.length < n) out += ABC[b % ABC.length];
  return out;
};
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const parse = (s, fallback = null) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
const text = (v, max, label) => {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim() : '';
  if (!s || s.length > max) fail(400, `${label} needs 1 to ${max} characters.`);
  return s;
};
const tzOf = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return String(tz).slice(0, 60); } catch { return 'UTC'; } };
const isKey = (k) => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);

async function limit(db, key, max, windowMs) {
  const k = await sha(key), now = Date.now();
  const row = await db.prepare('SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?').bind(k, now - windowMs).first();
  if (row.n >= max) fail(429, 'Too many tries. Wait a few minutes, then try again.');
  await db.prepare('INSERT INTO attempts (key, at) VALUES (?, ?)').bind(k, now).run();
}

/* ---------- shapes ---------- */
const publicMe = (u, crew) => ({
  id: u.id, username: u.username, name: u.name, color: u.color, units: u.units, share: u.share,
  plan: parse(u.plan), since: u.since, widget: !!u.widget, widgetWrites: !!u.widget_rw, habits: parse(u.habits),
  crew: crew ? { id: crew.id, name: crew.name, code: crew.code, owner: crew.owner_id === u.id, plan: parse(crew.plan) } : null,
});
const crewOf = (db, u) => (u.crew_id ? db.prepare('SELECT * FROM crews WHERE id = ?').bind(u.crew_id).first() : null);
const planOf = (u, crew) => parse(u.plan) || parse(crew?.plan);

async function startSession(db, userId) {
  const token = random(32);
  await db.prepare('INSERT INTO sessions (hash, user_id, expires) VALUES (?, ?, ?)').bind(await sha(token), userId, Date.now() + SESSION_MS).run();
  return token;
}
const passFields = async (key) => { const salt = random(16); return { salt, pass: await sha(salt + key) }; };
const prettyCode = (c) => c.match(/.{4}/g).join('-');
const plainCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function joinCrew(db, user, raw) {
  const crew = await db.prepare('SELECT * FROM crews WHERE code = ?').bind(plainCode(raw)).first();
  if (!crew) fail(404, 'That invite link no longer works. Ask your friend for a new one.');
  if (user.crew_id === crew.id) return crew;
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM users WHERE crew_id = ?').bind(crew.id).first();
  if (n >= CREW_MAX) fail(409, `This crew is full (${CREW_MAX} people).`);
  if (user.crew_id) await leaveCrew(db, user);
  await db.prepare('UPDATE users SET crew_id = ? WHERE id = ?').bind(crew.id, user.id).run();
  user.crew_id = crew.id;
  return crew;
}
async function leaveCrew(db, user) {
  const id = user.crew_id;
  if (!id) return;
  await db.batch([
    db.prepare('UPDATE users SET crew_id = NULL WHERE id = ?').bind(user.id),
    db.prepare('DELETE FROM reactions WHERE from_id = ?1 OR to_id = ?1').bind(user.id),
    db.prepare('DELETE FROM nudges WHERE from_id = ?1 OR to_id = ?1').bind(user.id),
    db.prepare('DELETE FROM live_members WHERE user_id = ?').bind(user.id),
    // hand the crew to whoever has been around longest, or remove it when empty
    db.prepare(`UPDATE crews SET owner_id = (SELECT id FROM users WHERE crew_id = ?1 ORDER BY created LIMIT 1)
                WHERE id = ?1 AND owner_id = ?2 AND EXISTS (SELECT 1 FROM users WHERE crew_id = ?1)`).bind(id, user.id),
    db.prepare('DELETE FROM crews WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM users WHERE crew_id = ?1)').bind(id),
  ]);
  user.crew_id = null;
}
const mateOf = async (db, user, id) => {
  const m = user.crew_id && id !== user.id && await db.prepare('SELECT * FROM users WHERE id = ? AND crew_id = ?').bind(String(id), user.crew_id).first();
  return m || fail(404, 'That person is not in your crew.');
};

/* ---------- training together ---------- */
const liveOf = (db, user) => db.prepare('SELECT * FROM live_members WHERE user_id = ? AND crew_id = ? AND joined > ?').bind(user.id, user.crew_id || '', Date.now() - LIVE_MS).first();
const opRow = (r) => ({ seq: r.seq, to: r.to_id, from: r.from_id, date: r.date, op: parse(r.op) });
const myOps = (db, user, cur) => db.prepare('SELECT * FROM live_ops WHERE to_id = ? AND seq > ? ORDER BY seq LIMIT 200').bind(user.id, Number(cur) || 0);
async function liveView(db, user, cur) {
  const mine = await liveOf(db, user);
  if (!mine) return { id: null, people: [], ops: (await myOps(db, user, cur).all()).results.map(opRow) };
  const [people, ops, own] = (await db.batch([
    db.prepare(`SELECT m.user_id AS id, m.date, m.card, u.name, u.color, d.data FROM live_members m JOIN users u ON u.id = m.user_id
                LEFT JOIN days d ON d.user_id = m.user_id AND d.date = m.date WHERE m.session_id = ? AND m.crew_id = ? AND m.joined > ? ORDER BY m.joined`).bind(mine.session_id, mine.crew_id, Date.now() - LIVE_MS),
    // only sets that have not reached their owner's phone yet
    db.prepare(`SELECT o.* FROM live_members m LEFT JOIN days d ON d.user_id = m.user_id AND d.date = m.date
                JOIN live_ops o ON o.to_id = m.user_id AND o.date = m.date AND o.seq > COALESCE(json_extract(d.data, '$.opSeq'), 0)
                WHERE m.session_id = ? AND m.user_id != ? ORDER BY o.seq LIMIT 400`).bind(mine.session_id, user.id),
    myOps(db, user, cur),
  ])).map((r) => r.results);
  return {
    id: mine.session_id, ops: [...ops, ...own].map(opRow),
    people: people.map((p) => { const d = parse(p.data); return { id: p.id, name: p.name, color: p.color, date: p.date, card: parse(p.card), day: d && !d.deleted ? liveDay(d) : null, opSeq: d?.opSeq || 0 }; }),
  };
}

/* ---------- habits ---------- */
// Applies check-offs in order. Each has an id, so a retry after a lost reply is not counted twice.
async function habitActs(db, userId, acts) {
  if (!acts.length) return [];
  const dates = [...new Set(acts.map((a) => a.date))], now = Date.now();
  const { results } = await db.prepare('SELECT * FROM habits WHERE user_id = ? AND date IN (SELECT value FROM json_each(?))').bind(userId, JSON.stringify(dates)).all();
  const rows = Object.fromEntries(dates.map((d) => { const r = results.find((x) => x.date === d); return [d, { date: d, creatine: !!r?.creatine, water: r?.water || 0, ids: parse(r?.ids, []) }]; }));
  for (const a of acts) { const r = rows[a.date]; if (!r.ids.includes(a.id)) rows[a.date] = { ...applyHabit(r, a), ids: [...r.ids, a.id].slice(-60) }; }
  await db.prepare(`INSERT INTO habits (user_id, date, creatine, water, ids, synced)
    SELECT ?1, value ->> 'date', value ->> 'creatine', value ->> 'water', value ->> 'ids', ?2 FROM json_each(?3) WHERE true
    ON CONFLICT (user_id, date) DO UPDATE SET creatine = excluded.creatine, water = excluded.water, ids = excluded.ids, synced = excluded.synced`)
    .bind(userId, now, JSON.stringify(Object.values(rows).map((r) => ({ ...r, creatine: r.creatine ? 1 : 0, ids: JSON.stringify(r.ids) })))).run();
  return Object.values(rows).map(habitRow);
}
const habitRow = ({ date, creatine, water }) => ({ date, creatine: !!creatine, water });

/* ---------- widget ---------- */
async function widgetUser({ db, req, url }) {
  const key = url.searchParams.get('key') || (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const u = /^[0-9a-f]{32}$/.test(key) && await db.prepare('SELECT * FROM users WHERE widget = ?').bind(await sha(key)).first();
  return u || fail(401, 'Unknown widget key. Make a new one in Platemates under You.');
}

/* ---------- open routes ---------- */
const open = {
  'GET /': async () => ({ ok: true, app: 'platemates' }),

  'POST /auth/signup': async ({ db, body, ip }) => {
    const username = text(body.username, 20, 'Username').toLowerCase();
    if (!/^[a-z0-9_.]{3,20}$/.test(username)) fail(400, 'Usernames are 3 to 20 letters, numbers, dots or underscores.');
    if (!isKey(body.key)) fail(400, 'Choose a password with at least 8 characters.');
    await limit(db, `signup:${ip}`, 10, 36e5);
    if (await db.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first()) fail(409, 'That username is taken. Try another.');
    const tz = tzOf(body.tz), today = todayIn(tz);
    // logs made on this device before signing up may start a little earlier
    const since = isDate(body.since) && body.since <= today && diffDays(today, body.since) < 3660 ? body.since : today;
    const recovery = code(16), { salt, pass } = await passFields(body.key);
    const u = {
      id: random(8), username, name: text(body.name || username, 24, 'Name'), color: COLORS.includes(body.color) ? body.color : 'red',
      units: body.units === 'kg' ? 'kg' : 'lb', share: 'highlights', plan: null, since, crew_id: null, widget: null,
    };
    u.habits = body.habits ? JSON.stringify(cleanHabits(body.habits)) : null;
    if (body.plan) { const p = cleanPlan(body.plan); u.plan = p && JSON.stringify(p); }
    try {
      await db.prepare('INSERT INTO users (id, username, name, color, salt, pass, recovery, units, tz, plan, since, created, habits) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(u.id, username, u.name, u.color, salt, pass, await sha(recovery), u.units, tz, u.plan, since, Date.now(), u.habits).run();
    } catch (e) { if (/UNIQUE/.test(e.message)) fail(409, 'That username is taken. Try another.'); throw e; }
    const crew = body.invite ? await joinCrew(db, u, body.invite).catch((e) => { if (e instanceof Fail) return null; throw e; }) : null;
    return { token: await startSession(db, u.id), recovery: prettyCode(recovery), me: publicMe(u, crew), inviteFailed: !!body.invite && !crew };
  },

  'POST /auth/login': async ({ db, body, ip }) => {
    const username = String(body.username || '').trim().toLowerCase().slice(0, 40);
    await limit(db, `login:${ip}:${username}`, 10, 9e5);
    await limit(db, `login:${ip}`, 40, 9e5);
    const u = await db.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
    const hash = await sha((u?.salt || 'none') + body.key);
    if (!u || !isKey(body.key) || !same(hash, u.pass)) fail(401, 'That username and password do not match.');
    return { token: await startSession(db, u.id), me: publicMe(u, await crewOf(db, u)) };
  },

  'POST /auth/reset': async ({ db, body, ip }) => {
    const username = String(body.username || '').trim().toLowerCase().slice(0, 40);
    await limit(db, `reset:${ip}`, 10, 36e5);
    const u = await db.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
    if (!u || !same(await sha(plainCode(body.code)), u.recovery)) fail(401, 'That username and recovery code do not match.');
    if (!isKey(body.key)) fail(400, 'Choose a password with at least 8 characters.');
    const recovery = code(16), { salt, pass } = await passFields(body.key);
    await db.batch([
      db.prepare('UPDATE users SET salt = ?, pass = ?, recovery = ? WHERE id = ?').bind(salt, pass, await sha(recovery), u.id),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
    ]);
    return { token: await startSession(db, u.id), recovery: prettyCode(recovery), me: publicMe(u, await crewOf(db, u)) };
  },

  'GET /invite': async ({ db, url, ip }) => {
    await limit(db, `invite:${ip}`, 60, 36e5);
    const c = await db.prepare('SELECT name, (SELECT COUNT(*) FROM users WHERE crew_id = crews.id) AS n FROM crews WHERE code = ?').bind(plainCode(url.searchParams.get('code'))).first();
    return c ? { name: c.name, people: c.n } : fail(404, 'That invite link no longer works. Ask your friend for a new one.');
  },

  // Daily tasks for Home Screen widgets. Uses its own key, not a login.
  'GET /widget': async (ctx) => {
    const { db } = ctx, u = ctx.widgetUser || await widgetUser(ctx);
    const today = todayIn(u.tz), crew = await crewOf(db, u);
    const [mine, mates, nudges, habit] = await db.batch([
      db.prepare('SELECT date, data FROM days WHERE user_id = ? AND date BETWEEN ? AND ?').bind(u.id, addDays(today, -120), addDays(today, 7)),
      db.prepare(`SELECT u.name, u.color, u.tz, d.date, d.pub FROM users u LEFT JOIN days d ON d.user_id = u.id AND d.date BETWEEN ? AND ?
                  WHERE u.crew_id = ? AND u.id != ? ORDER BY u.name`).bind(addDays(today, -1), addDays(today, 1), u.crew_id || '', u.id),
      db.prepare('SELECT u.name FROM nudges n JOIN users u ON u.id = n.from_id WHERE n.to_id = ? AND n.date = ?').bind(u.id, today),
      db.prepare('SELECT * FROM habits WHERE user_id = ? AND date = ?').bind(u.id, today),
    ]);
    const days = Object.fromEntries(mine.results.map((r) => [r.date, parse(r.data, {})]));
    const seen = new Map();
    for (const r of mates.results) {
      const k = `${r.name}|${r.color}`, done = r.date === todayIn(r.tz) && !!parse(r.pub)?.done;
      seen.set(k, { name: r.name, color: r.color, done: done || !!seen.get(k)?.done });
    }
    return widgetPayload({ days, plan: planOf(u, crew), since: u.since, today, units: u.units, stats: parse(u.stats, {}), name: u.name, crew: [...seen.values()], nudges: nudges.results.map((n) => n.name), habits: habitList(parse(u.habits), habit.results[0], u.units) });
  },

  // Check off a habit. This is the only thing a widget key can change.
  // { habit: 'creatine', done?: bool } or { habit: 'water', add: 16, unit?: 'oz'|'ml'|'l'|'gal' } or { habit: 'water', done: bool }
  'POST /widget': async (ctx) => {
    const { db, url } = ctx, u = await widgetUser(ctx);
    if (!u.widget_rw) fail(403, 'This widget key can only read. Make a new key in Platemates under You to check things off.');
    const q = (k) => ctx.body[k] ?? url.searchParams.get(k) ?? undefined, yes = (v) => (v === undefined ? undefined : ![false, 'false', '0', 0, 'no'].includes(v));
    const cfg = parse(u.habits), habit = q('habit'), done = yes(q('done')), date = todayIn(u.tz), id = random(6);
    if (!['creatine', 'water'].includes(habit)) fail(400, 'Say which habit: creatine or water.');
    if (!cfg?.[habit]) fail(409, `Turn on ${habit} in Platemates first.`);
    const now = await db.prepare('SELECT * FROM habits WHERE user_id = ? AND date = ?').bind(u.id, date).first();
    let act;
    if (habit === 'creatine') act = { id, date, k: 'creatine', on: done ?? !now?.creatine };
    else if (q('add') !== undefined) {
      const n = Number(q('add')), per = { oz: OZ, ml: 1, l: 1000, gal: GAL }[String(q('unit') ?? (u.units === 'lb' ? 'oz' : 'ml')).toLowerCase()];
      if (!Number.isFinite(n) || !per) fail(400, 'Water needs a number to add, in oz, ml, l or gal.');
      act = cleanHabitAct({ id, date, k: 'water', add: n * per });
    } else act = { id, date, k: 'water', set: done === false ? 0 : Math.max(cfg.goal, now?.water || 0) };
    await habitActs(db, u.id, [act]);
    return open['GET /widget']({ ...ctx, widgetUser: u });
  },
};

/* ---------- signed-in routes ---------- */
const authed = {
  'POST /auth/logout': async ({ db, session }) => { await db.prepare('DELETE FROM sessions WHERE hash = ?').bind(session).run(); return { ok: true }; },

  'GET /sync': async ({ db, user, url }) => {
    const since = Number(url.searchParams.get('since')) || 0, now = Date.now();
    const from = since ? since - 5000 : 0;
    const [[days, habits, ops], crew] = await Promise.all([
      db.batch([
        db.prepare('SELECT data FROM days WHERE user_id = ? AND synced > ?').bind(user.id, from),
        db.prepare('SELECT * FROM habits WHERE user_id = ? AND synced > ?').bind(user.id, from),
        myOps(db, user, url.searchParams.get('cur')),
      ]), crewOf(db, user),
    ]);
    return { now, me: publicMe(user, crew), days: days.results.map((r) => parse(r.data)).filter(Boolean), habits: habits.results.map(habitRow), ops: ops.results.map(opRow) };
  },

  'POST /days': async ({ db, user, body }) => {
    const now = Date.now(), list = (Array.isArray(body.days) ? body.days : []).slice(0, 60);
    const rows = list.filter((d) => isDate(d?.date)).map((d) => {
      const day = cleanDay(d, d.date);
      day.updated = Math.min(day.updated || now, now + 3e5);
      return { date: d.date, data: JSON.stringify(day), pub: day.deleted ? '{}' : JSON.stringify(pubDay(day)), updated: day.updated };
    });
    const q = [];
    // newest edit wins, whichever device it came from
    if (rows.length) q.push(db.prepare(`INSERT INTO days (user_id, date, data, pub, updated, synced)
      SELECT ?1, value ->> 'date', value ->> 'data', value ->> 'pub', value ->> 'updated', ?2 FROM json_each(?3) WHERE true
      ON CONFLICT (user_id, date) DO UPDATE SET data = excluded.data, pub = excluded.pub, updated = excluded.updated, synced = excluded.synced
      WHERE excluded.updated >= days.updated`).bind(user.id, now, JSON.stringify(rows)));
    const s = body.stats;
    if (s && isDate(s.streakWeek)) {
      const n = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));
      q.push(db.prepare('UPDATE users SET stats = ? WHERE id = ?').bind(JSON.stringify({ total: n(s.total, 20000), streak: n(s.streak, 1000), streakWeek: s.streakWeek }), user.id));
    }
    if (q.length) await db.batch(q);
    return { saved: rows.length, now };
  },

  'POST /habits': async ({ db, user, body }) => ({
    rows: await habitActs(db, user.id, (Array.isArray(body.acts) ? body.acts : []).slice(0, 100).map(cleanHabitAct).filter(Boolean)),
  }),

  'GET /live': async ({ db, user, url }) => {
    const view = await liveView(db, user, url.searchParams.get('cur')), tag = (await sha(JSON.stringify(view))).slice(0, 16);
    return url.searchParams.get('tag') === tag ? { same: true } : { ...view, tag };
  },
  // Start a session, or join one that somebody in your crew is in.
  'POST /live': async ({ db, user, body }) => {
    if (!user.crew_id) fail(409, 'Start or join a crew first.');
    if (!isDate(body.date) || Math.abs(diffDays(body.date, todayIn(user.tz))) > 1) fail(400, 'You can only train together today.');
    let id = random(8);
    if (body.join) {
      const { results } = await db.prepare('SELECT user_id FROM live_members WHERE session_id = ? AND crew_id = ? AND joined > ?').bind(String(body.join), user.crew_id, Date.now() - LIVE_MS).all();
      const others = results.filter((r) => r.user_id !== user.id);
      if (!others.length) fail(404, 'That session has ended.');
      if (others.length >= LIVE_MAX) fail(409, `That session is full (${LIVE_MAX} people).`);
      id = String(body.join);
    }
    await db.prepare(`INSERT INTO live_members (user_id, session_id, crew_id, date, card, joined) VALUES (?,?,?,?,?,?)
      ON CONFLICT (user_id) DO UPDATE SET session_id = excluded.session_id, crew_id = excluded.crew_id, date = excluded.date, card = excluded.card, joined = excluded.joined`)
      .bind(user.id, id, user.crew_id, body.date, JSON.stringify(cleanCard(body.card)), Date.now()).run();
    return liveView(db, user, body.cur);
  },
  'POST /live/card': async ({ db, user, body }) => { await db.prepare('UPDATE live_members SET card = ? WHERE user_id = ?').bind(JSON.stringify(cleanCard(body.card)), user.id).run(); return { ok: true }; },
  'POST /live/leave': async ({ db, user }) => { await db.prepare('DELETE FROM live_members WHERE user_id = ?').bind(user.id).run(); return { ok: true }; },
  // Log, fix or remove a set for somebody. Only works while you are both in the same session.
  'POST /live/op': async ({ db, user, body }) => {
    const mine = await liveOf(db, user), op = cleanOp(body.op) || fail(400, 'That set could not be read.');
    const them = mine && body.to !== user.id && await db.prepare('SELECT * FROM live_members WHERE user_id = ? AND session_id = ? AND crew_id = ? AND joined > ?').bind(String(body.to), mine.session_id, mine.crew_id, Date.now() - LIVE_MS).first();
    if (!them) fail(403, 'You are not in a session with that person any more.');
    const { meta } = await db.prepare('INSERT INTO live_ops (to_id, from_id, date, op, at) VALUES (?,?,?,?,?)').bind(them.user_id, user.id, them.date, JSON.stringify(op), Date.now()).run();
    return { seq: meta.last_row_id, date: them.date };
  },

  'PATCH /me': async ({ db, user, body }) => {
    const set = {};
    if (body.name !== undefined) set.name = text(body.name, 24, 'Name');
    if (COLORS.includes(body.color)) set.color = body.color;
    if (['lb', 'kg'].includes(body.units)) set.units = body.units;
    if (SHARE_LEVELS.includes(body.share)) set.share = body.share;
    if (typeof body.tz === 'string') set.tz = tzOf(body.tz);
    if (body.habits !== undefined) set.habits = JSON.stringify(cleanHabits(body.habits) || fail(400, 'Those habits could not be read.'));
    if (body.plan === null) set.plan = null;
    else if (body.plan !== undefined) set.plan = JSON.stringify(cleanPlan(body.plan) || fail(400, 'That plan could not be read.'));
    const keys = Object.keys(set);
    if (keys.length) await db.prepare(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map((k) => set[k]), user.id).run();
    Object.assign(user, set);
    return { me: publicMe(user, await crewOf(db, user)) };
  },

  'DELETE /me': async ({ db, user, body, ip }) => {
    await limit(db, `delete:${ip}:${user.id}`, 10, 9e5);
    if (!isKey(body.key) || !same(await sha(user.salt + body.key), user.pass)) fail(401, 'That password is not right.');
    await leaveCrew(db, user);
    await db.batch(['live_members WHERE user_id', 'live_ops WHERE to_id', 'live_ops WHERE from_id', 'habits WHERE user_id', 'days WHERE user_id', 'sessions WHERE user_id', 'users WHERE id'].map((t) => db.prepare(`DELETE FROM ${t} = ?`).bind(user.id)));
    return { ok: true };
  },

  'POST /widget-key': async ({ db, user }) => {
    const key = random(16);
    await db.prepare('UPDATE users SET widget = ?, widget_rw = 1 WHERE id = ?').bind(await sha(key), user.id).run();
    return { key };
  },
  'DELETE /widget-key': async ({ db, user }) => { await db.prepare('UPDATE users SET widget = NULL WHERE id = ?').bind(user.id).run(); return { ok: true }; },

  'POST /crew': async ({ db, user, body }) => {
    const c = { id: random(8), name: text(body.name, 30, 'Crew name'), code: code(10) };
    if (user.crew_id) await leaveCrew(db, user);
    await db.batch([
      db.prepare('INSERT INTO crews (id, name, code, owner_id, created) VALUES (?,?,?,?,?)').bind(c.id, c.name, c.code, user.id, Date.now()),
      db.prepare('UPDATE users SET crew_id = ? WHERE id = ?').bind(c.id, user.id),
    ]);
    user.crew_id = c.id;
    return { me: publicMe(user, await crewOf(db, user)) };
  },
  'PATCH /crew': async ({ db, user, body }) => {
    const crew = await crewOf(db, user);
    if (crew?.owner_id !== user.id) fail(403, 'Only the person who runs the crew can change that.');
    if (body.name !== undefined) crew.name = text(body.name, 30, 'Crew name');
    if (body.plan !== undefined) crew.plan = JSON.stringify(cleanPlan(body.plan) || fail(400, 'That plan could not be read.'));
    if (body.newCode) crew.code = code(10);
    await db.prepare('UPDATE crews SET name = ?, plan = ?, code = ? WHERE id = ?').bind(crew.name, crew.plan, crew.code, crew.id).run();
    return { me: publicMe(user, crew) };
  },
  'POST /crew/join': async ({ db, user, body, ip }) => {
    await limit(db, `join:${ip}`, 20, 36e5);
    return { me: publicMe(user, await joinCrew(db, user, body.code)) };
  },
  'POST /crew/leave': async ({ db, user }) => { await leaveCrew(db, user); return { me: publicMe(user, null) }; },
  'POST /crew/remove': async ({ db, user, body }) => {
    const crew = await crewOf(db, user), mate = await mateOf(db, user, body.id);
    if (crew.owner_id !== user.id) fail(403, 'Only the person who runs the crew can remove people.');
    await leaveCrew(db, mate);
    return { ok: true };
  },

  'GET /crew': async ({ db, user }) => {
    if (!user.crew_id) return { crew: null };
    const today = todayIn(user.tz), from = addDays(monday(today), -35);
    const [crew, people, days, reactions, nudges, live] = (await db.batch([
      db.prepare('SELECT * FROM crews WHERE id = ?').bind(user.crew_id),
      db.prepare('SELECT id, name, color, share, plan, since, stats, tz FROM users WHERE crew_id = ? ORDER BY created').bind(user.crew_id),
      db.prepare(`SELECT d.user_id, d.date, d.pub, d.updated FROM users u JOIN days d ON d.user_id = u.id WHERE u.crew_id = ? AND d.date >= ?`).bind(user.crew_id, from),
      db.prepare(`SELECT r.to_id, r.from_id, r.date, r.emoji, r.at FROM users u JOIN reactions r ON r.to_id = u.id WHERE u.crew_id = ? AND r.date >= ?`).bind(user.crew_id, addDays(today, -14)),
      db.prepare(`SELECT n.to_id, n.from_id, n.date FROM users u JOIN nudges n ON n.to_id = u.id WHERE u.crew_id = ?1 AND n.date >= ?2 AND (n.to_id = ?3 OR n.from_id = ?3)`).bind(user.crew_id, addDays(today, -1), user.id),
      db.prepare('SELECT user_id, session_id, date FROM live_members WHERE crew_id = ? AND joined > ?').bind(user.crew_id, Date.now() - LIVE_MS),
    ])).map((r) => r.results);
    if (!crew[0]) return { crew: null };
    const share = Object.fromEntries(people.map((p) => [p.id, p.share]));
    return {
      now: Date.now(),
      crew: { id: crew[0].id, name: crew[0].name, code: crew[0].code, owner: crew[0].owner_id, plan: parse(crew[0].plan) },
      people: people.map((p) => ({
        id: p.id, name: p.name, color: p.color, share: p.share, plan: parse(p.plan) || parse(crew[0].plan), since: p.since, today: todayIn(p.tz),
        stats: p.share === 'checkins' ? { ...parse(p.stats, {}), total: undefined } : parse(p.stats, {}),
      })),
      days: days.flatMap((d) => {
        const p = parse(d.pub);
        return p?.date && (p.done || p.sets) ? [{ u: d.user_id, updated: d.updated, ...limitPub(p, d.user_id === user.id ? 'everything' : share[d.user_id]) }] : [];
      }),
      reactions, nudges,
      // sessions that still have somebody training
      live: live.filter((m) => !days.some((d) => d.user_id === m.user_id && d.date === m.date && parse(d.pub)?.done)).map((m) => ({ id: m.session_id, u: m.user_id })),
    };
  },

  'POST /react': async ({ db, user, body }) => {
    const mate = await mateOf(db, user, body.to);
    if (!isDate(body.date) || !REACTIONS.includes(body.emoji)) fail(400, 'That reaction could not be read.');
    if (body.on === false) await db.prepare('DELETE FROM reactions WHERE to_id = ? AND date = ? AND from_id = ? AND emoji = ?').bind(mate.id, body.date, user.id, body.emoji).run();
    else {
      const day = await db.prepare('SELECT pub FROM days WHERE user_id = ? AND date = ?').bind(mate.id, body.date).first();
      if (!parse(day?.pub)?.done) fail(404, 'That workout is not there any more.');
      await db.prepare('INSERT OR IGNORE INTO reactions (to_id, date, from_id, emoji, at) VALUES (?,?,?,?,?)').bind(mate.id, body.date, user.id, body.emoji, Date.now()).run();
    }
    return { ok: true };
  },

  'POST /nudge': async ({ db, user, body }) => {
    const mate = await mateOf(db, user, body.to), today = todayIn(mate.tz);
    const crew = await crewOf(db, user);
    const day = parse((await db.prepare('SELECT pub FROM days WHERE user_id = ? AND date = ?').bind(mate.id, today).first())?.pub);
    if (day?.done) fail(409, `${mate.name} already trained today.`);
    if (!plannedFocus(planOf(mate, crew), today)) fail(409, `${mate.name} has a rest day.`);
    await db.prepare('INSERT OR IGNORE INTO nudges (to_id, date, from_id, at) VALUES (?,?,?,?)').bind(mate.id, today, user.id, Date.now()).run();
    return { ok: true, date: today };
  },
};

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url), db = env.DB;
    const route = `${req.method} ${url.pathname.replace(/(.)\/+$/, '$1')}`;
    try {
      const ctx = { req, url, db, ip: req.headers.get('CF-Connecting-IP') || 'local', body: {} };
      if (req.method !== 'GET') {
        const raw = await req.text();
        if (raw.length > 600_000) fail(413, 'That is too much to save at once.');
        const b = raw ? parse(raw) : {};
        if (!b || typeof b !== 'object' || Array.isArray(b)) fail(400, 'That request could not be read.');
        ctx.body = b;
      }
      if (Object.hasOwn(open, route)) return json(await open[route](ctx));
      if (!Object.hasOwn(authed, route)) fail(404, 'Nothing here.');
      const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
      ctx.session = await sha(token);
      ctx.user = /^[0-9a-f]{64}$/.test(token) && await db.prepare('SELECT u.*, s.expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires > ?').bind(ctx.session, Date.now()).first();
      if (!ctx.user) fail(401, 'Please sign in again.');
      // keep people who use the app signed in
      if (ctx.user.expires < Date.now() + SESSION_MS - 7 * 864e5) await db.prepare('UPDATE sessions SET expires = ? WHERE hash = ?').bind(Date.now() + SESSION_MS, ctx.session).run();
      return json(await authed[route](ctx));
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, e.status);
      console.error(route, e);
      return json({ error: 'The server had a problem. Your workout is safe on this device.' }, 500);
    }
  },

  async scheduled(_event, env) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM attempts WHERE at < ?').bind(now - 864e5),
      env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(now),
      env.DB.prepare('DELETE FROM live_members WHERE joined < ?').bind(now - 864e5),
      env.DB.prepare('DELETE FROM live_ops WHERE at < ?').bind(now - 14 * 864e5),
      env.DB.prepare('DELETE FROM nudges WHERE at < ?').bind(now - 7 * 864e5),
      env.DB.prepare('DELETE FROM reactions WHERE at < ?').bind(now - 60 * 864e5),
    ]);
  },
};
