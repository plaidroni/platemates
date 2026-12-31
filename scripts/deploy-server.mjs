// Deploys the server to Cloudflare. Safe to run again and again.
// Needs CLOUDFLARE_API_TOKEN (Workers Scripts: Edit, D1: Edit, Account Settings: Read).
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const NAME = 'platemates', token = process.env.CLOUDFLARE_API_TOKEN;
const output = (url) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `url=${url}\n`); };
if (!token) { console.log('::notice::No CLOUDFLARE_API_TOKEN secret yet, so the site is published without accounts and crews. See README.'); output(''); process.exit(0); }

const cf = async (path, init = {}) => {
  const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok && j.success, result: j.result, message: j.errors?.map((e) => `${e.message} (${e.code})`).join(', ') || `HTTP ${r.status}` };
};
const stop = (m) => { console.log(`::error::${m}`); process.exit(1); };

// 1. Which account
let account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!account) {
  const a = await cf('/accounts?per_page=50');
  if (!a.ok || !a.result.length) stop(`Cloudflare did not accept the token: ${a.message}. Make a new one with the link in the README.`);
  if (a.result.length > 1) stop(`This token can reach ${a.result.length} Cloudflare accounts. Add a CLOUDFLARE_ACCOUNT_ID secret to choose one.`);
  account = a.result[0].id;
}
process.env.CLOUDFLARE_ACCOUNT_ID = account;

// 2. A brand new account has no workers.dev address yet
const sub = await cf(`/accounts/${account}/workers/subdomain`);
if (!sub.result?.subdomain) {
  const want = `${(process.env.GITHUB_REPOSITORY_OWNER || 'my').toLowerCase().replace(/[^a-z0-9-]/g, '')}-${Math.random().toString(36).slice(2, 6)}`;
  const made = await cf(`/accounts/${account}/workers/subdomain`, { method: 'PUT', body: JSON.stringify({ subdomain: want }) });
  if (!made.ok) stop(`Open Workers & Pages once in the Cloudflare dashboard to finish setting up the account, then run this again. (${made.message})`);
}

// 3. The database
const list = await cf(`/accounts/${account}/d1/database?name=${NAME}`);
if (!list.ok) stop(`Could not list databases: ${list.message}. The token needs D1: Edit.`);
let db = list.result.find((d) => d.name === NAME);
if (!db) { const made = await cf(`/accounts/${account}/d1/database`, { method: 'POST', body: JSON.stringify({ name: NAME }) }); if (!made.ok) stop(`Could not create the database: ${made.message}`); db = made.result; }

// 4. Tables, then code
const config = 'worker/wrangler.deploy.jsonc', log = '/tmp/wrangler-output.ndjson';
writeFileSync(config, readFileSync('worker/wrangler.jsonc', 'utf8').replace('"database_id": "local"', `"database_id": "${db.uuid}"`));
const wrangler = (...a) => execFileSync('npx', ['wrangler', ...a, '-c', config], { stdio: 'inherit', env: { ...process.env, CI: '1', WRANGLER_OUTPUT_FILE_PATH: log } });
try {
  wrangler('d1', 'migrations', 'apply', NAME, '--remote');
  wrangler('deploy');
} finally { rmSync(config, { force: true }); }
const lines = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
const target = lines.flatMap((l) => (l.type === 'deploy' ? l.targets || [] : [])).find((t) => t.includes('workers.dev'));
const domain = (await cf(`/accounts/${account}/workers/subdomain`)).result?.subdomain;
const url = (target || `https://${NAME}.${domain}.workers.dev`).replace(/^(?!https?:)/, 'https://').replace(/\/$/, '');

// 5. Make sure it answers before the site starts pointing at it
// (the first address on a new Cloudflare account can take several minutes to start working)
let up = false, why = '';
for (const end = Date.now() + 10 * 60e3; !up && Date.now() < end;) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(5000) }); up = r.ok; why = `HTTP ${r.status}`; } catch (e) { why = e.cause?.code || e.message; }
  if (!up) { console.log(`Waiting for ${url} (${why})`); await new Promise((r) => setTimeout(r, 10000)); }
}
if (!up) stop(`The server was deployed to ${url} but did not answer within 10 minutes (${why}). Run this again shortly.`);
console.log(`Server is live at ${url}`);
output(url);
