/** Kata Worker: static assets + same-origin YouTube Data proxy.
 * The API key lives server-side as the YT_API_KEY Worker secret
 * (Cloudflare dashboard or `wrangler secret put`) — never in the
 * client bundle. Unset key -> 503; the app degrades to manual entry. */

interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: AssetsFetcher;
  YT_API_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_SECRET_KEY?: string;
}

const UPSTREAM = 'https://www.googleapis.com/youtube/v3';
const ALLOWED = new Set(['/playlists', '/playlistItems', '/videos']);

async function ytProxy(request: Request, env: Env): Promise<Response> {
  if (!env.YT_API_KEY) {
    return Response.json({ error: 'YT_API_KEY not configured' }, { status: 503 });
  }
  const url = new URL(request.url);
  const path = url.pathname.replace('/api/yt', '');
  if (!ALLOWED.has(path)) {
    return Response.json({ error: 'not found' }, { status: 404 });
  }
  const qs = new URLSearchParams(url.search);
  qs.set('key', env.YT_API_KEY);
  const upstream = await fetch(`${UPSTREAM}${path}?${qs.toString()}`);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=300'
    }
  });
}

/** DELETE /api/account: verify the caller's Supabase JWT, then
 * delete that auth user via the admin API. The secret key stays
 * server-side (Worker secret); unconfigured -> 503. */
async function accountDelete(request: Request, env: Env): Promise<Response> {
  if (!env.SUPABASE_SECRET_KEY || !env.SUPABASE_URL) {
    return Response.json({ error: 'account deletion not configured' }, { status: 503 });
  }
  const auth = request.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const key = env.SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_SECRET_KEY;
  const who = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: key, authorization: `Bearer ${token}` }
  });
  if (!who.ok) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const user = (await who.json().catch(() => null)) as { id?: string } | null;
  if (!user?.id) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const del = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users/${user.id}`, {
    method: 'DELETE',
    headers: { apikey: env.SUPABASE_SECRET_KEY, authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` }
  });
  if (!del.ok) return Response.json({ error: 'delete failed' }, { status: 502 });
  return Response.json({ ok: true });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/yt/')) {
      return ytProxy(request, env);
    }
    if (path === '/api/account') {
      return request.method === 'DELETE'
        ? accountDelete(request, env)
        : Response.json({ error: 'method not allowed' }, { status: 405 });
    }
    return env.ASSETS.fetch(request);
  }
};
