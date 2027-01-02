<script lang="ts">
	import 'uno.css'
	import { setContext, onMount } from 'svelte'
	import { themable } from '@rokkit/actions'
	import { vibe } from '@rokkit/states'
  import '../app.css';
  import { page } from '$app/state';
  import App from '$lib/components/App.svelte';
  import { routeInfoForPath, ROUTE_TITLES } from '$lib/routes';
  import { registerKavach, supabaseEnabled } from '$lib/supabase';
  // Rokkit theme (S2): zen-sumi style + kata skin are set pre-paint
  // in app.html; sync vibe to the applied attrs before themable's
  // effect runs, so mount doesn't rewrite them (flicker).
  vibe.allowedStyles = ['zen-sumi', 'rokkit', 'minimal', 'material', 'frosted'];
  vibe.allowedSkins = ['kata', 'default'];
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (root.dataset.style) vibe.style = root.dataset.style;
    if (root.dataset.mode === 'light' || root.dataset.mode === 'dark') vibe.mode = root.dataset.mode;
    if (root.dataset.skin) vibe.skin = root.dataset.skin;
  }
  let { children } = $props();
  const route = $derived(routeInfoForPath(page.url.pathname));

	const kavach = $state({})
	setContext('kavach', kavach)

	onMount(async () => {
		if (!supabaseEnabled) return
		const { createKavach } = await import('kavach')
		const { adapter, logger } = await import('$kavach/auth')
		const { invalidateAll } = await import('$app/navigation')
		const instance = createKavach(adapter, { logger, invalidateAll })
		Object.assign(kavach, instance)
		registerKavach(instance, adapter as never)
		instance.onAuthChange(page.url)
	})
</script>

<svelte:body {@attach (node) => themable(node, { theme: vibe, storageKey: 'kata-theme' })} />
<svelte:head><title>{ROUTE_TITLES[route.view]}</title></svelte:head>
<!-- App state lives in the layout so an active session survives route
     navigation; route pages below are deep-link shells with titles. -->
<App routeView={route.view} programParam={route.programParam} routeSearch={page.url.search} />
{@render children()}
