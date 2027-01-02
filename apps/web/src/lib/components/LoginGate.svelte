<script lang="ts">
  /** Sign-in gate (shown when signed out): email + magic link,
   * ALWAYS. There is no local-profile shortcut — a cached profile
   * on this device never signs anyone in by itself (that design
   * left tabs with no Supabase session, so Save could not sync).
   * After the link lands, boot resolves the account's prod profile
   * (by email) and syncs it locally; the local copy is a cache of
   * the prod profile, never a separate identity. */
  import { normalizeEmail } from '$lib/profile';

  let {
    onNewEmail
  }: {
    onNewEmail: (email: string) => Promise<boolean>;
  } = $props();

  let email = $state('');
  let error = $state('');

  async function cont() {
    const norm = normalizeEmail(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm)) {
      error = 'Enter a valid email';
      return;
    }
    error = '';
    const sent = await onNewEmail(norm);
    if (!sent) error = 'Could not send the magic link — check your connection and try again.';
  }
</script>

<div class="card onboard-card">
  <div class="eyebrow">Kata</div>
  <h1>Sign <em>in</em></h1>
  <div class="sub">Sign in with your email — we'll send you a sign-in link. Your profile and tracking sync from your account on every device.</div>
  <label class="field"><span>Email</span>
    <input
      type="email"
      autocomplete="email"
      bind:value={email}
      placeholder="you@example.com"
      onkeydown={(e: KeyboardEvent) => {
        if (e.key === 'Enter') cont();
      }}
    />
  </label>
  {#if error}<div class="onboard-err">{error}</div>{/if}
  <button class="btn btn-wide" style="margin-top:10px" onclick={cont}>Continue</button>
</div>
