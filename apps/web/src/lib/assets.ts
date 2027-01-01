/** Chibi/anim asset URLs: local /chibi/* by default; when
 * VITE_ASSET_BASE_URL is set to the asset prefix (Cloudflare R2
 * custom domain in prod, Supabase Storage public path locally),
 * assets pull from there on first use and the service worker
 * runtime-caches them (see static/sw.js). */
const base = (import.meta.env.VITE_ASSET_BASE_URL as string | undefined)?.replace(/\/+$/, '');

export function assetUrl(name: string): string {
  const clean = name.replace(/^\/+/, '');
  return base ? `${base}/${clean}` : `/chibi/${clean}`;
}
