import { describe, expect, it } from 'vitest';
import { animationNeeds } from './animNeeds';

describe('animationNeeds', () => {
  it('lists library anim files that do not exist yet', () => {
    const needs = animationNeeds(new Set());
    const push = needs.find((n) => n.kind === 'library' && n.exercise === 'Standard push-up');
    expect(push?.file).toBe('anim-pushup.webp');
  });
  it('drops needs whose file already exists', () => {
    const needs = animationNeeds(new Set(['anim-pushup.webp']));
    expect(needs.some((n) => n.file === 'anim-pushup.webp')).toBe(false);
  });
  it('always lists unmapped Les Mills inventory exercises (bear crawl)', () => {
    const needs = animationNeeds(new Set(['anim-lib-bear-crawl.webp']));
    const bear = needs.find((n) => n.exercise === 'Bear crawl');
    expect(bear?.kind).toBe('inventory');
  });
  it('lists daily variants with no animation mapping', () => {
    const needs = animationNeeds(new Set());
    expect(needs.some((n) => n.kind === 'daily-variant')).toBe(true);
  });
});
