<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  // Legacy bookmark: /calendar now lives inside the active plan.
  onMount(() => void goto('/active/les-mills-combat-hybrid', { replaceState: true }));
</script>
<svelte:head><title>Les Mills Combat Hybrid · kata</title></svelte:head>
