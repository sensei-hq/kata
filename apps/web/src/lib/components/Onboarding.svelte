<script lang="ts">
  /** One-time onboarding — also embedded in Settings → Profile for
   * later edits. The sign-in gate runs a short 5-step wizard
   * (biometrics, activity, goal, food, watch-outs/time/equipment);
   * Settings edits basics only and preserves wizard answers.
   * Gender drives the chibi base (Lin/Shao) for measurement guidance. */
  import { avatarSrc } from '$lib/avatar';
  import {
    buildProfile, heightLabel, validateProfileInput,
    type ActivityLevel, type DietType, type Equipment, type Gender, type Goal, type UserProfile
  } from '$lib/profile';

  let {
    gate = false,
    initial = null,
    initialEmail = '',
    initialName = '',
    initialGender = '',
    initialAgeYears = undefined,
    initialHeightCm = undefined,
    userIdHint = undefined,
    onSave
  }: {
    gate?: boolean;
    initial?: UserProfile | null;
    /** Prefill from the sign-in gate (unknown email → onboarding). */
    initialEmail?: string;
    /** Prefill from the synced remote display name (fresh device). */
    initialName?: string;
    /** Prefill from the synced remote profile row (fresh device). */
    initialGender?: Gender | '';
    initialAgeYears?: number;
    initialHeightCm?: number;
    /** Sentinel adoption when the database already holds user data
     * (legacy profiles); otherwise the id derives from email. */
    userIdHint?: string;
    onSave: (p: UserProfile) => void;
  } = $props();

  const wizard = $derived(gate && !initial);
  const STEP_LABELS = ['Basics', 'Activity', 'Goal', 'Food', 'Your body & time'];

  function fromInitial(p: UserProfile | null) {
    return {
      name: p?.name ?? initialName,
      email: p?.email ?? initialEmail,
      gender: (p?.gender ?? initialGender ?? '') as Gender | '',
      ageStr: p ? String(p.ageYears) : initialAgeYears != null ? String(initialAgeYears) : '',
      heightStr: p ? String(p.heightCm) : initialHeightCm != null ? String(initialHeightCm) : ''
    };
  }
  // svelte-ignore state_referenced_locally -- one-time seed; $effect below re-syncs on external change
  let form = $state(fromInitial(initial));
  // svelte-ignore state_referenced_locally -- see above
  let synced: UserProfile | null = initial;
  $effect(() => {
    if (initial !== synced) {
      synced = initial;
      form = fromInitial(initial);
    }
  });
  let errors = $state<string[]>([]);
  let step = $state(0);
  // svelte-ignore state_referenced_locally -- one-time seed from initial profile
  const initProfile = initial;
  let prefs = $state({
    activity: (initProfile?.activityLevel ?? 'light') as ActivityLevel,
    goal: (initProfile?.goal ?? 'general') as Goal,
    diet: (initProfile?.dietType ?? 'none') as DietType,
    allergies: initProfile?.allergies ?? '',
    problems: [...(initProfile?.problemAreas ?? [])] as string[],
    minutes: initProfile?.minutesPerDay ?? 10,
    equipment: (initProfile?.equipment ?? 'bodyweight') as Equipment
  });
  const previewBase = $derived(form.gender === 'female' ? 'lin' : form.gender === 'male' ? 'shao' : null);
  const heightCmParsed = $derived.by(() => {
    const t = String(form.heightStr ?? '').trim();
    return t ? Number(t) : null;
  });

  function basicsInput() {
    return {
      name: form.name,
      email: form.email,
      gender: form.gender,
      ageYears: String(form.ageStr ?? '').trim() ? Number(form.ageStr) : null,
      heightCm: String(form.heightStr ?? '').trim() ? Number(form.heightStr) : null
    };
  }
  function save() {
    const input = {
      ...basicsInput(),
      ...(wizard
        ? {
            activityLevel: prefs.activity,
            goal: prefs.goal,
            dietType: prefs.diet,
            allergies: prefs.allergies,
            problemAreas: [...prefs.problems],
            minutesPerDay: prefs.minutes,
            equipment: prefs.equipment
          }
        : {})
    };
    errors = validateProfileInput(input);
    if (errors.length) return;
    onSave(buildProfile(input, userIdHint, Date.now(), initial ?? undefined));
  }
  function next() {
    if (step === 0) {
      errors = validateProfileInput(basicsInput());
      if (errors.length) return;
    }
    step = Math.min(4, step + 1);
  }
  function toggleProblem(p: string) {
    if (p === 'none') {
      prefs.problems = [];
      return;
    }
    prefs.problems = prefs.problems.includes(p)
      ? prefs.problems.filter((x) => x !== p)
      : [...prefs.problems, p];
  }
</script>

{#snippet fields(showSave = true)}
  <label class="field"><span>Name</span>
    <input type="text" autocomplete="name" bind:value={form.name} placeholder="Your name" />
  </label>
  <label class="field"><span>Email</span>
    <input type="email" autocomplete="email" bind:value={form.email} placeholder="you@example.com" />
  </label>
  <div class="field"><span>Gender</span>
    <div class="seg" role="group" aria-label="Gender">
      <button class={form.gender === 'female' ? 'on' : ''} aria-pressed={form.gender === 'female'} onclick={() => (form.gender = 'female')}>♀ Female · Lin</button>
      <button class={form.gender === 'male' ? 'on' : ''} aria-pressed={form.gender === 'male'} onclick={() => (form.gender = 'male')}>♂ Male · Shao</button>
    </div>
  </div>
  <label class="field"><span>Age</span>
    <input type="number" inputmode="numeric" min="5" max="100" bind:value={form.ageStr} placeholder="Years" />
  </label>
  <label class="field"><span>Height (cm)</span>
    <input type="number" inputmode="decimal" bind:value={form.heightStr} placeholder="e.g. 175" />
    {#if heightCmParsed != null && heightCmParsed >= 100 && heightCmParsed <= 250}
      <span class="sub">≈ {heightLabel(heightCmParsed)}</span>
    {/if}
  </label>
  {#if previewBase}
    <div class="onboard-preview">
      <img src={avatarSrc(previewBase, 1)} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
      <span class="sub">You'll train with {previewBase === 'lin' ? 'Lin' : 'Shao'} — measurements and coaching art follow this.</span>
    </div>
  {/if}
  {#each errors as e (e)}<div class="onboard-err">{e}</div>{/each}
  {#if showSave}
    <button class="btn btn-wide" style="margin-top:10px" onclick={save}>{gate ? 'Save & start' : 'Save profile'}</button>
  {/if}
{/snippet}

{#snippet seg(options: [string, string][], get: () => string, set: (v: string) => void, label: string)}
  <div class="field"><span>{label}</span>
    <div class="seg" role="group" aria-label={label}>
      {#each options as [value, text] (value)}
        <button class={get() === value ? 'on' : ''} aria-pressed={get() === value} onclick={() => set(value)}>{text}</button>
      {/each}
    </div>
  </div>
{/snippet}

{#if gate}
  <div class="card onboard-card">
    <div class="eyebrow">Welcome to Kata</div>
    <h1>Quick <em>setup</em></h1>
    {#if wizard}
      <div class="sub">Step {step + 1} of 5 — {STEP_LABELS[step]}. One time only; basics can be edited anytime in Settings → Profile.</div>
      {#if step === 0}
        {@render fields(false)}
      {:else if step === 1}
        {@render seg(
          [['sedentary', 'Mostly sitting'], ['light', 'Lightly active'], ['active', 'Active most days'], ['athlete', 'Train hard often']] as [string, string][],
          () => prefs.activity,
          (v) => (prefs.activity = v as ActivityLevel),
          'How active are you day to day?'
        )}
      {:else if step === 2}
        {@render seg(
          [['get-moving', 'Get moving'], ['lose-fat', 'Lose fat'], ['build-strength', 'Build strength'], ['flexibility', 'Flexibility & mobility'], ['general', 'General fitness']] as [string, string][],
          () => prefs.goal,
          (v) => (prefs.goal = v as Goal),
          'What is your main goal?'
        )}
      {:else if step === 3}
        {@render seg(
          [['none', 'No restriction'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['keto', 'Keto'], ['high-protein', 'High-protein']] as [string, string][],
          () => prefs.diet,
          (v) => (prefs.diet = v as DietType),
          'Food preferences?'
        )}
        <label class="field"><span>Allergies or foods to avoid (optional)</span>
          <input type="text" bind:value={prefs.allergies} placeholder="e.g. peanuts, dairy" />
        </label>
      {:else}
        <div class="field"><span>Problem areas we should work around?</span>
          <div class="seg" role="group" aria-label="Problem areas">
            {#each [['knees', 'Knees'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['wrists', 'Wrists'], ['none', 'None of these']] as [value, text] (value)}
              <button class={(value === 'none' ? prefs.problems.length === 0 : prefs.problems.includes(value)) ? 'on' : ''} aria-pressed={value === 'none' ? prefs.problems.length === 0 : prefs.problems.includes(value)} onclick={() => toggleProblem(value)}>{text}</button>
            {/each}
          </div>
        </div>
        {@render seg(
          [['5', '5 min'], ['10', '10 min'], ['20', '20 min'], ['30', '30 min']] as [string, string][],
          () => String(prefs.minutes),
          (v) => (prefs.minutes = Number(v)),
          'How much time a day?'
        )}
        {@render seg(
          [['bodyweight', 'Bodyweight only'], ['bands', 'Bands'], ['dumbbells', 'Dumbbells'], ['full', 'Full setup']] as [string, string][],
          () => prefs.equipment,
          (v) => (prefs.equipment = v as Equipment),
          'Equipment you have?'
        )}
        <div class="sub">Next: a ~15-minute baseline fit test on Today — it calibrates your starter plan. You can change everything later.</div>
      {/if}
      <div class="wiz-nav">
        {#if step > 0}
          <button class="btn2" onclick={() => (step -= 1)}>Back</button>
        {/if}
        {#if step < 4}
          <button class="btn" onclick={next}>Continue</button>
        {:else}
          <button class="btn" onclick={save}>Save &amp; start</button>
        {/if}
      </div>
    {:else}
      <div class="sub">One time only — name, gender, age, height. You can edit these anytime in Settings → Profile.</div>
      {@render fields()}
    {/if}
  </div>
{:else}
  {@render fields()}
{/if}
