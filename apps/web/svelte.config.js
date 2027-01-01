import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({
      pages: 'build',
      assets: 'build',
      precompress: false,
      strict: true,
      // Unknown program slugs / paths serve the shell so App can show
      // its friendly not-found view instead of a bare host 404.
      fallback: '404.html'
    })
  }
};

export default config;
