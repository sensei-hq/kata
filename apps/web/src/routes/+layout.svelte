<script lang="ts">
  import '../app.css';
  import { page } from '$app/state';
  import App from '$lib/components/App.svelte';
  import { routeInfoForPath, ROUTE_TITLES } from '$lib/routes';
  let { children } = $props();
  const route = $derived(routeInfoForPath(page.url.pathname));
</script>

<svelte:head><title>{ROUTE_TITLES[route.view]}</title></svelte:head>
<!-- App state lives in the layout so an active session survives route
     navigation; route pages below are deep-link shells with titles. -->
<App routeView={route.view} programParam={route.programParam} routeSearch={page.url.search} />
{@render children()}
