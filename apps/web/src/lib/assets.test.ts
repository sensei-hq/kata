import { afterEach, describe, expect, test, vi } from 'vitest';

describe('assetUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  test('defaults to local /chibi path (no bucket base configured)', async () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', '');
    const { assetUrl } = await import('./assets');
    expect(assetUrl('avatar-lin-1.webp')).toBe('/chibi/avatar-lin-1.webp');
    expect(assetUrl('/anim-surya-1.webp')).toBe('/chibi/anim-surya-1.webp');
  });

  test('uses the bucket base when configured', async () => {
    vi.stubEnv('VITE_ASSET_BASE_URL', 'https://assets.example.com/chibi-assets/');
    const { assetUrl } = await import('./assets');
    expect(assetUrl('a.webp')).toBe('https://assets.example.com/chibi-assets/a.webp');
  });
});
