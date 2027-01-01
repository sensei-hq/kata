<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  // Legacy bookmark: /daily-108 now lives inside the active plan.
  onMount(() => void goto('/active/daily-108', { replaceState: true }));
</script>
<svelte:head><title>Daily 108 · kata</title></svelte:head>
