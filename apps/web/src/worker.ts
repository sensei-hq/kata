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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname.startsWith('/api/yt/')) {
      return ytProxy(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
