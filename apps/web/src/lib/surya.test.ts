import { describe, expect, it } from 'vitest';
import { SURYA_STAGES, SURYA_REFERENCE_URL, leadLegForRound, wrapStage } from './surya';

describe('Surya Namaskar 12 stages', () => {
  it('has exactly 12 numbered stages, prayer to prayer', () => {
    expect(SURYA_STAGES).toHaveLength(12);
    expect(SURYA_STAGES.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(SURYA_STAGES[0].sanskrit).toBe('Pranamasana');
    expect(SURYA_STAGES[11].sanskrit).toBe('Pranamasana');
  });

  it('matches the canonical sequence with breath cues', () => {
    expect(SURYA_STAGES.map((s) => s.sanskrit)).toEqual([
      'Pranamasana', 'Hasta Uttanasana', 'Padahastasana', 'Ashwa Sanchalanasana',
      'Dandasana', 'Ashtanga Namaskara', 'Bhujangasana', 'Parvatasana',
      'Ashwa Sanchalanasana', 'Padahastasana', 'Hasta Uttanasana', 'Pranamasana'
    ]);
    expect(SURYA_STAGES.map((s) => s.breath)).toEqual([
      'exhale', 'inhale', 'exhale', 'inhale', 'hold', 'exhale',
      'inhale', 'exhale', 'inhale', 'exhale', 'inhale', 'exhale'
    ]);
    for (const s of SURYA_STAGES) {
      expect(s.english, s.sanskrit).toBeTruthy();
      expect(s.cue, s.sanskrit).toBeTruthy();
    }
  });

  it('marks both lunge stages as lead-leg and alternates by round', () => {
    expect(SURYA_STAGES.filter((s) => s.leadLeg).map((s) => s.n)).toEqual([4, 9]);
    expect(leadLegForRound(1)).toBe('right');
    expect(leadLegForRound(2)).toBe('left');
    expect(leadLegForRound(3)).toBe('right');
  });

  it('wraps step-through navigation and links the reference video', () => {
    expect(wrapStage(0)).toBe(0);
    expect(wrapStage(12)).toBe(0);
    expect(wrapStage(-1)).toBe(11);
    expect(SURYA_REFERENCE_URL).toContain('youtube.com/watch?v=G53X3goOuOg');
  });
});
