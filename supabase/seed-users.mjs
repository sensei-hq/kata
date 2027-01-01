// Create the local dummy auth users (Shao + Lin) via the Admin API.
// Run after `supabase start` + `supabase db reset`:
//   bun supabase/seed-users.mjs
// Resolves URL + service key from `supabase status -o env` (CLI v3
// names: API_URL + SECRET_KEY); env overrides: SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY.
import { spawnSync } from 'node:child_process';

function statusEnv() {
  const out = spawnSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8' }).stdout ?? '';
  const env = {};
  for (const line of out.split('\n')) {
    const m = line.match(/^([A-Z_]+)="(.*)"$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const fromStatus = statusEnv();
const url = process.env.SUPABASE_URL ?? fromStatus.API_URL ?? 'http://127.0.0.1:55421';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? fromStatus.SECRET_KEY ?? fromStatus.SERVICE_ROLE_KEY;
if (!key) {
  console.error('No service key found in `supabase status -o env` — is the stack running?');
  process.exit(1);
}
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
const users = [
  { email: 'shao@kata.test', name: 'Shao', gender: 'male', heightCm: 178 },
  { email: 'lin@kata.test', name: 'Lin', gender: 'female', heightCm: 165 }
];
async function findOrCreate(u) {
  const list = await (await fetch(`${url}/auth/v1/admin/users`, { headers })).json().catch(() => ({}));
  const existing = (list.users ?? []).find((x) => x.email === u.email);
  if (existing) return existing.id;
  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email: u.email, password: 'kata-dev-password', email_confirm: true, user_metadata: { name: u.name } })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.log(u.email, 'create failed:', res.status, body.msg ?? body.message ?? '');
    return null;
  }
  return body.id;
}

const dbUrl = process.env.DB_URL ?? fromStatus.DB_URL;
for (const u of users) {
  const id = await findOrCreate(u);
  if (!id) continue;
  // Profile row via SQL (PostgREST schema exposure is a later step).
  const sql = `insert into user_data.user_profiles (id, display_name, gender, height_cm)
    values ('${id}', '${u.name.replaceAll("'", "''")}', '${u.gender}', ${u.heightCm})
    on conflict (id) do nothing;`;
  const r = spawnSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' });
  console.log(u.email, '→', id, '| profile row:', r.status === 0 ? 'ok' : (r.stderr ?? '').trim());
}
