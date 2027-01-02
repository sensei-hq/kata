import { kavach } from '$kavach/auth'
import type { Handle } from '@sveltejs/kit'

// Kavach handle, except during static prerendering: the production
// build is adapter-static (SPA shells), and kavach.handle interferes
// with SvelteKit's prerender crawl (routes marked prerenderable are
// then "not found while crawling"). Prerender requests carry the
// http://sveltekit-prerender origin — serve those shells straight
// through. Dev-server and SSR-adapter requests are unaffected.
export const handle: Handle = async (input) => {
	if (input.event.url.origin === 'http://sveltekit-prerender') {
		return input.resolve(input.event)
	}
	return kavach.handle(input)
}
