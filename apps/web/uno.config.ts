import { defineConfig, transformerDirectives } from 'unocss';
import { presetRokkit } from '@rokkit/unocss';
import config from './rokkit.config.js';

// Rokkit preset (zen-sumi base + Kata skin, see rokkit.config.js).
// Kata's own icons stay on unplugin-icons (solar set) — presetIcons
// is intentionally not added here.
export default defineConfig({
	transformers: [transformerDirectives()],
	presets: [presetRokkit(config)]
});
