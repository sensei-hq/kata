import { zenSumi } from '@rokkit/unocss/palettes';

// Kata on rokkit (DR-42 S2): zen-sumi base treatment + the Kata skin.
// The skin maps onto the zen-sumi palette family; src/lib/kata-skin.css
// then pins the semantic tokens to Kata's exact warm palette values
// (the wrapper), so legacy screens and rokkit components share one look.
export default {
	palettes: { ...zenSumi.palettes },
	colorSpace: 'oklch',
	tokens: 'core',
	skins: {
		kata: zenSumi.skin,
		default: zenSumi.skin
	},
	themes: ['zen-sumi'],
	typography: {
		display: "'Instrument Serif', Georgia, 'Times New Roman', serif",
		sans: "'Manrope', ui-sans-serif, system-ui, -apple-system, sans-serif",
		mono: "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, monospace"
	},
	switcher: 'system',
	storageKey: 'kata-theme',
	chart: {
		colors: ['amber', 'emerald', 'rose', 'sky'],
		shades: {
			light: { fill: '300', stroke: '700' },
			dark: { fill: '500', stroke: '200' }
		}
	}
};
