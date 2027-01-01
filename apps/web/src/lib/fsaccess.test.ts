import { describe, expect, it } from 'vitest';
import { COVER_FILENAME, pickCoverName } from './fsaccess';

describe('pickCoverName', () => {
  it('prefers the known Les Mills poster', () => {
    expect(pickCoverName(['a.jpg', COVER_FILENAME, 'poster.png'])).toBe(COVER_FILENAME);
  });
  it('falls back to poster/cover-like names', () => {
    expect(pickCoverName(['03 Combat 30.mp4', 'cover.jpg', 'x.png'])).toBe('cover.jpg');
  });
  it('falls back to any image, ignores videos', () => {
    expect(pickCoverName(['03 Combat 30.mp4', 'art.webp'])).toBe('art.webp');
    expect(pickCoverName(['03 Combat 30.mp4'])).toBeNull();
    expect(pickCoverName([])).toBeNull();
  });
});
