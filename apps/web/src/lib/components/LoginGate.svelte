<script lang="ts">
  /** Sign-in gate (shown when no cached session): tap a known
   * profile on this device (family/TV switch), or continue with an
   * email — an unknown email drops into one-time onboarding. The
   * email-only login is the seam for real auth verification later. */
  import ProfileAvatar from '$lib/components/ProfileAvatar.svelte';
  import { normalizeEmail, type UserProfile } from '$lib/profile';

  let {
    profiles,
    onLogin,
    onNewEmail
  }: {
    profiles: UserProfile[];
    onLogin: (p: UserProfile) => void;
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
    const match = profiles.find((p) => p.email && normalizeEmail(p.email) === norm);
    if (match) {
      onLogin(match);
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
  <div class="sub">Pick your profile on this device, or sign in with your email — we'll send you a sign-in link.</div>
  {#if profiles.length}
    <div class="login-profiles">
      {#each profiles as p (p.userId)}
        <button class="login-profile" onclick={() => onLogin(p)}>
          <ProfileAvatar profile={p} />
          <span class="login-profile-name">{p.name}</span>
          <span class="sub">{p.email || 'Local profile — add email in Settings'}</span>
        </button>
      {/each}
    </div>
    <div class="sub" style="text-align:center;margin:8px 0">or continue with an email</div>
  {/if}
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
