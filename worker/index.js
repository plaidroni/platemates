// Platemates server: a Cloudflare Worker with a D1 database. No dependencies.
import { COLORS, REACTIONS, SHARE_LEVELS } from '../shared/catalog.js';
import { cleanBlocks, composePlan } from '../shared/blocks.js';
import { pushKeys, pushUrl, sendPush } from './push.js';
import {
  addDays, applyHabit, cleanCard, cleanDay, cleanHabitAct, cleanHabits, cleanOp, cleanPlan, diffDays, GAL, creatineDue, habitList, hourIn, isDate, limitPub, liveDay, monday,
  OZ, plannedFocus, pubDay, todayIn, widgetPayload,
} from '../shared/logic.js';

const SESSION_MS = 180 * 864e5;
const CREW_MAX = 20, CREWS_MAX = 10;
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
// `crew` and `share` repeat the first crew for app versions from before there could be several.
const publicMe = (u, crews) => {
  const list = crews.map((c) => ({ id: c.id, name: c.name, code: c.code, owner: c.owner_id === u.id, plan: parse(c.plan), share: c.share }));
  return {
    id: u.id, username: u.username, name: u.name, color: u.color, units: u.units, plan: parse(u.plan), follow: u.follow || null, since: u.since,
    widget: !!u.widget, widgetWrites: !!u.widget_rw, habits: parse(u.habits), blocks: parse(u.blocks), crews: list, crew: list[0] || null, share: list[0]?.share || 'highlights',
  };
};
const crewsOf = async (db, u) => (await db.prepare('SELECT c.*, m.share, m.joined FROM memberships m JOIN crews c ON c.id = m.crew_id WHERE m.user_id = ? ORDER BY m.joined, c.id').bind(u.id).all()).results;
const basePlan = (u, crews) => parse(u.plan) || parse((crews.find((c) => c.id === u.follow) || crews[0])?.plan);
const planOf = (u, crews) => composePlan(basePlan(u, crews), parse(u.blocks));
// The crew a request is about. Without an id it is the first one, as older app versions expect.
const crewFor = async (db, u, id) => { const list = await crewsOf(db, u); return (id ? list.find((c) => c.id === id) : list[0]) || fail(404, 'You are not in that crew.'); };
// Everyone who shares a crew with ?1, including ?1
const MATES = 'SELECT b.user_id FROM memberships a JOIN memberships b ON b.crew_id = a.crew_id WHERE a.user_id = ?1';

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
  const mine = await crewsOf(db, user);
  if (mine.some((c) => c.id === crew.id)) return crew;
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM memberships WHERE crew_id = ?').bind(crew.id).first();
  if (n >= CREW_MAX) fail(409, `This crew is full (${CREW_MAX} people).`);
  await addMember(db, user, crew.id, mine);
  return crew;
}
async function addMember(db, user, crewId, mine) {
  if (mine.length >= CREWS_MAX) fail(409, `You can be in up to ${CREWS_MAX} crews. Leave one first.`);
  // someone who shares very little elsewhere starts out that way here too
  const share = mine.some((c) => c.share === 'checkins') ? 'checkins' : 'highlights';
  await db.prepare('INSERT OR IGNORE INTO memberships (user_id, crew_id, share, joined) VALUES (?,?,?,?)').bind(user.id, crewId, share, Date.now()).run();
}
async function leaveCrew(db, user, crew) {
  const all = await crewsOf(db, user), followed = !user.plan && (all.find((c) => c.id === user.follow) || all[0])?.id === crew.id;
  if (followed && crew.plan) user.plan = crew.plan; // keep training by the same plan
  if (user.follow === crew.id) user.follow = null;
  await db.batch([
    db.prepare('UPDATE users SET plan = ?, follow = ? WHERE id = ?').bind(user.plan, user.follow, user.id),
    db.prepare('DELETE FROM memberships WHERE user_id = ? AND crew_id = ?').bind(user.id, crew.id),
    db.prepare('DELETE FROM live_members WHERE user_id = ? AND crew_id = ?').bind(user.id, crew.id),
    // cheers and nudges go too, unless you still share another crew
    ...['reactions', 'nudges'].map((t) => db.prepare(`DELETE FROM ${t} WHERE (from_id = ?1 AND to_id NOT IN (${MATES})) OR (to_id = ?1 AND from_id NOT IN (${MATES}))`).bind(user.id)),
    // hand the crew to whoever has been in it longest, or remove it when empty
    db.prepare(`UPDATE crews SET owner_id = (SELECT user_id FROM memberships WHERE crew_id = ?1 ORDER BY joined LIMIT 1)
                WHERE id = ?1 AND owner_id = ?2 AND EXISTS (SELECT 1 FROM memberships WHERE crew_id = ?1)`).bind(crew.id, user.id),
    db.prepare('DELETE FROM crews WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM memberships WHERE crew_id = ?1)').bind(crew.id),
  ]);
}
const mateOf = async (db, user, id) =>
  (id !== user.id && await db.prepare(`SELECT * FROM users WHERE id = ?2 AND id IN (${MATES})`).bind(user.id, String(id)).first()) || fail(404, 'That person is not in your crew.');

/* ---------- training together ---------- */
const liveOf = (db, user) => db.prepare('SELECT l.* FROM live_members l JOIN memberships m ON m.user_id = l.user_id AND m.crew_id = l.crew_id WHERE l.user_id = ? AND l.joined > ?').bind(user.id, Date.now() - LIVE_MS).first();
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
    id: mine.session_id, crew: mine.crew_id, ops: [...ops, ...own].map(opRow),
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
      units: body.units === 'kg' ? 'kg' : 'lb', share: 'highlights', plan: null, follow: null, since, widget: null,
    };
    u.blocks = body.blocks ? JSON.stringify(cleanBlocks(body.blocks) || []) : null;
    u.habits = body.habits ? JSON.stringify(cleanHabits(body.habits)) : null;
    if (body.plan) { const p = cleanPlan(body.plan); u.plan = p && JSON.stringify(p); }
    try {
      await db.prepare('INSERT INTO users (id, username, name, color, salt, pass, recovery, units, tz, plan, since, created, habits, blocks) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(u.id, username, u.name, u.color, salt, pass, await sha(recovery), u.units, tz, u.plan, since, Date.now(), u.habits, u.blocks).run();
    } catch (e) { if (/UNIQUE/.test(e.message)) fail(409, 'That username is taken. Try another.'); throw e; }
    const joined = body.invite ? await joinCrew(db, u, body.invite).catch((e) => { if (e instanceof Fail) return null; throw e; }) : null;
    return { token: await startSession(db, u.id), recovery: prettyCode(recovery), me: publicMe(u, await crewsOf(db, u)), inviteFailed: !!body.invite && !joined };
  },

  'POST /auth/login': async ({ db, body, ip }) => {
    const username = String(body.username || '').trim().toLowerCase().slice(0, 40);
    await limit(db, `login:${ip}:${username}`, 10, 9e5);
    await limit(db, `login:${ip}`, 40, 9e5);
    const u = await db.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
    const hash = await sha((u?.salt || 'none') + body.key);
    if (!u || !isKey(body.key) || !same(hash, u.pass)) fail(401, 'That username and password do not match.');
    return { token: await startSession(db, u.id), me: publicMe(u, await crewsOf(db, u)) };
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
    return { token: await startSession(db, u.id), recovery: prettyCode(recovery), me: publicMe(u, await crewsOf(db, u)) };
  },

  'GET /invite': async ({ db, url, ip }) => {
    await limit(db, `invite:${ip}`, 60, 36e5);
    const c = await db.prepare('SELECT id, name, (SELECT COUNT(*) FROM memberships WHERE crew_id = crews.id) AS n FROM crews WHERE code = ?').bind(plainCode(url.searchParams.get('code'))).first();
    return c ? { id: c.id, name: c.name, people: c.n } : fail(404, 'That invite link no longer works. Ask your friend for a new one.');
  },

  // Daily tasks for Home Screen widgets. Uses its own key, not a login.
  'GET /widget': async (ctx) => {
    const { db } = ctx, u = ctx.widgetUser || await widgetUser(ctx);
    const today = todayIn(u.tz), crews = await crewsOf(db, u);
    const [mine, mates, nudges, habit] = await db.batch([
      db.prepare('SELECT date, data FROM days WHERE user_id = ? AND date BETWEEN ? AND ?').bind(u.id, addDays(today, -120), addDays(today, 7)),
      db.prepare(`SELECT u.id, u.name, u.color, u.tz, d.date, d.pub FROM users u LEFT JOIN days d ON d.user_id = u.id AND d.date BETWEEN ?2 AND ?3
                  WHERE u.id IN (${MATES}) AND u.id != ?1 ORDER BY u.name`).bind(u.id, addDays(today, -1), addDays(today, 1)),
      db.prepare('SELECT u.name FROM nudges n JOIN users u ON u.id = n.from_id WHERE n.to_id = ? AND n.date = ?').bind(u.id, today),
      db.prepare('SELECT * FROM habits WHERE user_id = ? AND date = ?').bind(u.id, today),
    ]);
    const days = Object.fromEntries(mine.results.map((r) => [r.date, parse(r.data, {})]));
    const seen = new Map();
    for (const r of mates.results) {
      const k = r.id, done = r.date === todayIn(r.tz) && !!parse(r.pub)?.done;
      seen.set(k, { name: r.name, color: r.color, done: done || !!seen.get(k)?.done });
    }
    return widgetPayload({ days, plan: planOf(u, crews), base: basePlan(u, crews), blocks: parse(u.blocks, []), since: u.since, today, units: u.units, stats: parse(u.stats, {}), name: u.name, crew: [...seen.values()], nudges: nudges.results.map((n) => n.name), habits: habitList(parse(u.habits), habit.results[0], u.units, hourIn(u.tz)) });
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
    const [[days, habits, ops], crews] = await Promise.all([
      db.batch([
        db.prepare('SELECT data FROM days WHERE user_id = ? AND synced > ?').bind(user.id, from),
        db.prepare('SELECT * FROM habits WHERE user_id = ? AND synced > ?').bind(user.id, from),
        myOps(db, user, url.searchParams.get('cur')),
      ]), crewsOf(db, user),
    ]);
    return { now, me: publicMe(user, crews), days: days.results.map((r) => parse(r.data)).filter(Boolean), habits: habits.results.map(habitRow), ops: ops.results.map(opRow) };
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
    const mine = await crewsOf(db, user);
    if (!mine.length) fail(409, 'Start or join a crew first.');
    if (!isDate(body.date) || Math.abs(diffDays(body.date, todayIn(user.tz))) > 1) fail(400, 'You can only train together today.');
    // a session belongs to one crew, so people who do not know each other never end up in the same one
    let id = random(8), crewId = body.crew ? (mine.find((c) => c.id === body.crew) || fail(404, 'You are not in that crew.')).id : mine[0].id;
    if (body.join) {
      const { results } = await db.prepare('SELECT user_id, crew_id FROM live_members WHERE session_id = ? AND joined > ?').bind(String(body.join), Date.now() - LIVE_MS).all();
      const others = results.filter((r) => r.user_id !== user.id && mine.some((c) => c.id === r.crew_id));
      if (!others.length) fail(404, 'That session has ended.');
      if (others.length >= LIVE_MAX) fail(409, `That session is full (${LIVE_MAX} people).`);
      id = String(body.join); crewId = others[0].crew_id;
    }
    await db.prepare(`INSERT INTO live_members (user_id, session_id, crew_id, date, card, joined) VALUES (?,?,?,?,?,?)
      ON CONFLICT (user_id) DO UPDATE SET session_id = excluded.session_id, crew_id = excluded.crew_id, date = excluded.date, card = excluded.card, joined = excluded.joined`)
      .bind(user.id, id, crewId, body.date, JSON.stringify(cleanCard(body.card)), Date.now()).run();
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
    if (SHARE_LEVELS.includes(body.share)) await db.prepare('UPDATE memberships SET share = ? WHERE user_id = ?').bind(body.share, user.id).run(); // older app versions
    if (body.follow !== undefined) set.follow = body.follow === null ? null : (await crewFor(db, user, String(body.follow))).id;
    if (typeof body.tz === 'string') set.tz = tzOf(body.tz);
    if (body.blocks !== undefined) set.blocks = JSON.stringify(cleanBlocks(body.blocks) || fail(400, 'Those blocks could not be read.'));
    if (body.habits !== undefined) set.habits = JSON.stringify(cleanHabits(body.habits) || fail(400, 'Those habits could not be read.'));
    if (body.plan === null) set.plan = null;
    else if (body.plan !== undefined) set.plan = JSON.stringify(cleanPlan(body.plan) || fail(400, 'That plan could not be read.'));
    const keys = Object.keys(set);
    if (keys.length) await db.prepare(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map((k) => set[k]), user.id).run();
    Object.assign(user, set);
    return { me: publicMe(user, await crewsOf(db, user)) };
  },

  'DELETE /me': async ({ db, user, body, ip }) => {
    await limit(db, `delete:${ip}:${user.id}`, 10, 9e5);
    if (!isKey(body.key) || !same(await sha(user.salt + body.key), user.pass)) fail(401, 'That password is not right.');
    for (const c of await crewsOf(db, user)) await leaveCrew(db, user, c);
    await db.batch(['live_members WHERE user_id', 'live_ops WHERE to_id', 'live_ops WHERE from_id', 'habits WHERE user_id', 'push_subs WHERE user_id', 'days WHERE user_id', 'sessions WHERE user_id', 'users WHERE id'].map((t) => db.prepare(`DELETE FROM ${t} = ?`).bind(user.id)));
    return { ok: true };
  },

  // Evening creatine reminder on this phone
  'GET /push': async ({ db }) => ({ key: (await pushKeys(db)).public }),
  'POST /push': async ({ db, env, user, body }) => {
    if (!pushUrl(body.endpoint, env)) fail(400, 'This browser cannot get notifications from Platemates.');
    const { n } = await db.prepare('SELECT COUNT(*) AS n FROM push_subs WHERE user_id = ? AND endpoint != ?').bind(user.id, body.endpoint).first();
    if (n >= 5) await db.prepare('DELETE FROM push_subs WHERE endpoint = (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY created LIMIT 1)').bind(user.id).run();
    await db.prepare('INSERT INTO push_subs (endpoint, user_id, created) VALUES (?,?,?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, created = excluded.created').bind(body.endpoint, user.id, Date.now()).run();
    return { ok: true };
  },
  'DELETE /push': async ({ db, user, body }) => { await db.prepare('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?').bind(String(body.endpoint || ''), user.id).run(); return { ok: true }; },

  'POST /widget-key': async ({ db, user }) => {
    const key = random(16);
    await db.prepare('UPDATE users SET widget = ?, widget_rw = 1 WHERE id = ?').bind(await sha(key), user.id).run();
    return { key };
  },
  'DELETE /widget-key': async ({ db, user }) => { await db.prepare('UPDATE users SET widget = NULL WHERE id = ?').bind(user.id).run(); return { ok: true }; },

  'POST /crew': async ({ db, user, body }) => {
    const c = { id: random(8), name: text(body.name, 30, 'Crew name'), code: code(10) }, mine = await crewsOf(db, user);
    if (mine.length >= CREWS_MAX) fail(409, `You can be in up to ${CREWS_MAX} crews. Leave one first.`);
    await db.prepare('INSERT INTO crews (id, name, code, owner_id, created) VALUES (?,?,?,?,?)').bind(c.id, c.name, c.code, user.id, Date.now()).run();
    await addMember(db, user, c.id, mine);
    return { id: c.id, me: publicMe(user, await crewsOf(db, user)) };
  },
  'PATCH /crew': async ({ db, user, body }) => {
    const crew = await crewFor(db, user, body.id);
    if (crew.owner_id !== user.id) fail(403, 'Only the person who runs the crew can change that.');
    if (body.name !== undefined) crew.name = text(body.name, 30, 'Crew name');
    if (body.plan !== undefined) crew.plan = JSON.stringify(cleanPlan(body.plan) || fail(400, 'That plan could not be read.'));
    if (body.newCode) crew.code = code(10);
    await db.prepare('UPDATE crews SET name = ?, plan = ?, code = ? WHERE id = ?').bind(crew.name, crew.plan, crew.code, crew.id).run();
    return { me: publicMe(user, await crewsOf(db, user)) };
  },
  // What this crew sees of you
  'POST /crew/share': async ({ db, user, body }) => {
    const crew = await crewFor(db, user, body.id);
    if (!SHARE_LEVELS.includes(body.share)) fail(400, 'That sharing setting could not be read.');
    await db.prepare('UPDATE memberships SET share = ? WHERE user_id = ? AND crew_id = ?').bind(body.share, user.id, crew.id).run();
    return { me: publicMe(user, await crewsOf(db, user)) };
  },
  'POST /crew/join': async ({ db, user, body, ip }) => {
    await limit(db, `join:${ip}`, 20, 36e5);
    const crew = await joinCrew(db, user, body.code);
    return { id: crew.id, me: publicMe(user, await crewsOf(db, user)) };
  },
  'POST /crew/leave': async ({ db, user, body }) => { await leaveCrew(db, user, await crewFor(db, user, body.id)); return { me: publicMe(user, await crewsOf(db, user)) }; },
  'POST /crew/remove': async ({ db, user, body }) => {
    const mate = await mateOf(db, user, body.id), crew = await crewFor(db, user, body.crew);
    if (crew.owner_id !== user.id) fail(403, 'Only the person who runs the crew can remove people.');
    if (!(await crewsOf(db, mate)).some((c) => c.id === crew.id)) fail(404, 'That person is not in your crew.');
    await leaveCrew(db, mate, crew);
    return { ok: true };
  },

  // Everyone you share a crew with, once each, and which of your crews they are in.
  'GET /crew': async ({ db, user }) => {
    const crews = await crewsOf(db, user);
    if (!crews.length) return { crew: null, crews: [] };
    const today = todayIn(user.tz), from = addDays(monday(today), -35);
    const [people, days, reactions, nudges, live] = (await db.batch([
      db.prepare(`SELECT u.id, u.name, u.color, u.since, u.stats, u.tz, u.blocks, group_concat(b.crew_id || ':' || b.share) AS ties,
                    COALESCE(u.plan, (SELECT c.plan FROM memberships x JOIN crews c ON c.id = x.crew_id WHERE x.user_id = u.id ORDER BY (c.id = u.follow) DESC, x.joined, c.id LIMIT 1)) AS plan
                  FROM memberships a JOIN memberships b ON b.crew_id = a.crew_id JOIN users u ON u.id = b.user_id WHERE a.user_id = ? GROUP BY u.id ORDER BY MIN(b.joined)`).bind(user.id),
      db.prepare(`SELECT user_id, date, pub, updated FROM days WHERE user_id IN (${MATES}) AND date >= ?2`).bind(user.id, from),
      db.prepare(`SELECT to_id, from_id, date, emoji, at FROM reactions WHERE to_id IN (${MATES}) AND from_id IN (${MATES}) AND date >= ?2`).bind(user.id, addDays(today, -14)),
      db.prepare('SELECT to_id, from_id, date FROM nudges WHERE date >= ?2 AND (to_id = ?1 OR from_id = ?1)').bind(user.id, addDays(today, -1)),
      db.prepare('SELECT user_id, session_id, crew_id, date FROM live_members WHERE crew_id IN (SELECT crew_id FROM memberships WHERE user_id = ?) AND joined > ?').bind(user.id, Date.now() - LIVE_MS),
    ])).map((r) => r.results);
    // in two crews together: you see what they share with the more open one
    const ties = Object.fromEntries(people.map((p) => [p.id, p.ties.split(',').map((t) => t.split(':'))]));
    const share = Object.fromEntries(people.map((p) => [p.id, p.id === user.id ? 'everything' : SHARE_LEVELS[Math.max(...ties[p.id].map(([, l]) => SHARE_LEVELS.indexOf(l)))] || 'checkins']));
    const view = crews.map((c) => ({ id: c.id, name: c.name, code: c.code, owner: c.owner_id, plan: parse(c.plan) }));
    return {
      now: Date.now(), crew: view[0], crews: view,
      people: people.map((p) => ({
        id: p.id, name: p.name, color: p.color, share: share[p.id], crews: ties[p.id].map(([c]) => c), plan: composePlan(parse(p.plan), parse(p.blocks)), since: p.since, today: todayIn(p.tz),
        stats: share[p.id] === 'checkins' ? { ...parse(p.stats, {}), total: undefined } : parse(p.stats, {}),
      })),
      days: days.flatMap((d) => {
        const p = parse(d.pub);
        return p?.date && (p.done || p.sets) ? [{ u: d.user_id, updated: d.updated, ...limitPub(p, share[d.user_id]) }] : [];
      }),
      reactions, nudges,
      // sessions that still have somebody training
      live: live.filter((m) => !days.some((d) => d.user_id === m.user_id && d.date === m.date && parse(d.pub)?.done)).map((m) => ({ id: m.session_id, u: m.user_id, crew: m.crew_id })),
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
    const crews = await crewsOf(db, mate);
    const day = parse((await db.prepare('SELECT pub FROM days WHERE user_id = ? AND date = ?').bind(mate.id, today).first())?.pub);
    if (day?.done) fail(409, `${mate.name} already trained today.`);
    if (!plannedFocus(planOf(mate, crews), today)) fail(409, `${mate.name} has a rest day.`);
    await db.prepare('INSERT OR IGNORE INTO nudges (to_id, date, from_id, at) VALUES (?,?,?,?)').bind(mate.id, today, user.id, Date.now()).run();
    return { ok: true, date: today };
  },
};

// Once an evening, to people who asked for it and have not checked creatine off yet.
async function remind(env, at) {
  const db = env.DB, { results } = await db.prepare(`SELECT p.endpoint, u.id, u.tz, u.habits, u.reminded FROM push_subs p JOIN users u ON u.id = p.user_id WHERE u.habits IS NOT NULL`).all();
  const due = [];
  for (const r of results) { const date = todayIn(r.tz, at); if (r.reminded !== date && creatineDue(parse(r.habits), null, hourIn(r.tz, at))) due.push({ ...r, date }); }
  if (!due.length) return;
  const { results: taken } = await db.prepare('SELECT user_id, date FROM habits WHERE creatine = 1 AND date >= ?').bind(addDays(at.toISOString().slice(0, 10), -1)).all();
  const done = new Set(taken.map((t) => `${t.user_id} ${t.date}`)), keys = await pushKeys(db), q = [];
  // the free plan allows 50 outgoing requests per run; anyone left over is picked up next hour
  await Promise.all(due.filter((d) => !done.has(`${d.id} ${d.date}`)).slice(0, 40).map(async (d) => {
    const ok = await sendPush(d.endpoint, keys, env).catch(() => true);
    q.push(ok ? db.prepare('UPDATE users SET reminded = ? WHERE id = ?').bind(d.date, d.id) : db.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(d.endpoint));
  }));
  if (q.length) await db.batch(q);
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url), db = env.DB;
    const route = `${req.method} ${url.pathname.replace(/(.)\/+$/, '$1')}`;
    try {
      const ctx = { req, url, db, env, ip: req.headers.get('CF-Connecting-IP') || 'local', body: {} };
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

  async scheduled(event, env) {
    const now = event.scheduledTime || Date.now();
    await remind(env, new Date(now)).catch((e) => console.error('remind', e));
    if (new Date(now).getUTCHours() !== 9) return;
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
