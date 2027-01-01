import { futurePrograms, seedPrograms } from '$lib/plan';

// Prerender every known program by slug AND uuid, so both URL forms work
// as static pages. Unknown params render the friendly not-found view in
// App (client navigation / SPA fallback).
export function entries() {
  return [...seedPrograms(0), ...futurePrograms()].flatMap((p) => [
    { program: p.slug },
    { program: p.id }
  ]);
}
