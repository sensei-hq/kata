import { kavach } from '@kavach/vite'
import UnoCSS from 'unocss/vite'
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import Icons from 'unplugin-icons/vite';

export default defineConfig({
  plugins: [kavach(), UnoCSS(), sveltekit(), Icons({ compiler: 'svelte' })],
  test: {
    include: ['src/**/*.test.ts'],
    // Unit tests always assert the local /chibi/* behavior regardless
    // of the deployment asset base in .env (per-test stubEnv in
    // assets.test.ts still overrides this).
    env: { VITE_ASSET_BASE_URL: '' }
  }
});