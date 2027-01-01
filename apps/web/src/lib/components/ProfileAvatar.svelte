<script lang="ts">
  /** Profile picture: uploaded photo (device-local blob, keyed by
   * user id) or a preset chibi image; falls back to the gender
   * chibi. Editable from Settings → Profile. */
  import { AVATAR_STAGES, avatarSrc, type ChibiBase } from '$lib/avatar';
  import { deleteProfilePhoto, loadProfilePhoto, saveProfilePhoto } from '$lib/db';
  import { sexBaseForProfile, type UserProfile } from '$lib/profile';

  let {
    profile,
    editable = false,
    onChange
  }: {
    profile: UserProfile;
    editable?: boolean;
    onChange?: (p: UserProfile) => void;
  } = $props();

  const BASES: ChibiBase[] = ['lin', 'shao'];
  let uploadUrl = $state<string | null>(null);
  let picking = $state(false);
  let fileInput = $state<HTMLInputElement | null>(null);
  const fallbackSrc = $derived(avatarSrc(sexBaseForProfile(profile, profile.gender === 'female' ? 'lin' : 'shao'), 1));
  const displaySrc = $derived(uploadUrl ?? profile.picSrc ?? fallbackSrc);

  $effect(() => {
    const uid = profile.userId;
    let url: string | null = null;
    loadProfilePhoto(uid).then((blob) => {
      if (profile.userId !== uid) return;
      url = blob ? URL.createObjectURL(blob) : null;
      uploadUrl = url;
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  });

  async function onFile(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    let blob: Blob = file;
    const bmp = await createImageBitmap(file).catch(() => null);
    if (bmp) {
      const scale = Math.min(1, 256 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      blob = await new Promise<Blob>((res, rej) =>
        canvas.toBlob((b) => (b ? res(b) : rej(new Error('image encode failed'))), 'image/jpeg', 0.85)
      );
    }
    await saveProfilePhoto(profile.userId, blob);
    uploadUrl = URL.createObjectURL(blob);
    onChange?.({ ...profile, picSrc: undefined });
  }

  async function choosePreset(src: string) {
    await deleteProfilePhoto(profile.userId);
    uploadUrl = null;
    picking = false;
    onChange?.({ ...profile, picSrc: src });
  }

  async function removePic() {
    await deleteProfilePhoto(profile.userId);
    uploadUrl = null;
    picking = false;
    onChange?.({ ...profile, picSrc: undefined });
  }
</script>

<div class="profile-avatar">
  <img class="profile-avatar-img" src={displaySrc} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
  {#if editable}
    <div class="row" style="flex-wrap:wrap">
      <button class="btn2" onclick={() => fileInput?.click()}>Upload photo</button>
      <button class="btn2" aria-pressed={picking} onclick={() => (picking = !picking)}>Choose image</button>
      {#if uploadUrl || profile.picSrc}<button class="btn2" onclick={removePic}>Remove</button>{/if}
    </div>
    <input type="file" accept="image/*" bind:this={fileInput} onchange={onFile} style="display:none" />
    {#if picking}
      <div class="profile-pic-grid">
        {#each BASES as base (base)}
          {#each AVATAR_STAGES as st (st.stage)}
            <button
              class="profile-pic-pick {displaySrc === avatarSrc(base, st.stage) ? 'on' : ''}"
              onclick={() => choosePreset(avatarSrc(base, st.stage))}
              aria-label="{base} stage {st.stage}"
            >
              <img src={avatarSrc(base, st.stage)} width="480" height="480" loading="lazy" decoding="async" alt="" aria-hidden="true" />
            </button>
          {/each}
        {/each}
      </div>
    {/if}
  {/if}
</div>
