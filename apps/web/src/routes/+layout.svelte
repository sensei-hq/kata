<script lang="ts">
	import { setContext, onMount } from 'svelte'
  import '../app.css';
  import { page } from '$app/state';
  import App from '$lib/components/App.svelte';
  import { routeInfoForPath, ROUTE_TITLES } from '$lib/routes';
  import { registerKavach, supabaseEnabled } from '$lib/supabase';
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

<svelte:head><title>{ROUTE_TITLES[route.view]}</title></svelte:head>
<!-- App state lives in the layout so an active session survives route
     navigation; route pages below are deep-link shells with titles. -->
<App routeView={route.view} programParam={route.programParam} routeSearch={page.url.search} />
{@render children()}
