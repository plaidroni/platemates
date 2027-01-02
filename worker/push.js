// Web push without a message body: the phone is woken up and the app's service worker
// writes the notification itself, so nothing about you passes through the push service.
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
// Only real push services, so a subscription can never point the server at another address
const HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
export const pushUrl = (endpoint, env) => {
  try {
    const u = new URL(endpoint);
    if (String(endpoint).length > 1000) return null;
    if (env.PUSH_TEST_HOST && u.host === env.PUSH_TEST_HOST) return u;
    return u.protocol === 'https:' && HOSTS.some((h) => h.test(u.hostname)) ? u : null;
  } catch { return null; }
};
export async function pushKeys(db) {
  const read = async () => JSON.parse((await db.prepare("SELECT value FROM config WHERE key = 'push'").first())?.value || 'null');
  const found = await read();
  if (found) return found;
  const pair = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
  const made = { public: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), private: await crypto.subtle.exportKey('jwk', pair.privateKey) };
  await db.prepare("INSERT OR IGNORE INTO config (key, value) VALUES ('push', ?)").bind(JSON.stringify(made)).run();
  return read(); // whoever was first wins
}
// Sends one wake-up. Returns false when the phone is no longer subscribed.
export async function sendPush(endpoint, keys, env) {
  const u = pushUrl(endpoint, env);
  if (!u) return false;
  const part = (o) => b64(enc.encode(JSON.stringify(o)));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 6 * 3600, sub: env.CONTACT })}`;
  const key = await crypto.subtle.importKey('jwk', keys.private, ALG, false, ['sign']);
  const sig = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(body)));
  const r = await fetch(u, { method: 'POST', headers: { Authorization: `vapid t=${body}.${sig}, k=${keys.public}`, TTL: '7200', Topic: 'creatine', Urgency: 'normal', 'Content-Length': '0' } });
  if (!r.ok) console.log('push', u.host, r.status);
  return ![404, 410].includes(r.status);
}
