import { describe, expect, test } from 'vitest';
import { buildProfile, buildUserIdMap, findProfileForSession, gateStateFor, heightLabel, remapRecordUserIds, sessionKeyFor, sexBaseForProfile, userIdForEmail, validateProfileInput, type GateInput, type ProfileInput } from './profile';

const valid: ProfileInput = { name: 'Jerry', email: 'jerry@example.com', gender: 'male', ageYears: 42, heightCm: 175 };

describe('validateProfileInput', () => {
  test('accepts a complete profile', () => {
    expect(validateProfileInput(valid)).toEqual([]);
  });
  test('rejects blank name', () => {
    expect(validateProfileInput({ ...valid, name: '  ' })).toContain('Name is required');
  });
  test('rejects missing or malformed email', () => {
    expect(validateProfileInput({ ...valid, email: ' ' })).toContain('Email is required');
    expect(validateProfileInput({ ...valid, email: 'not-an-email' })).toContain('Enter a valid email');
    expect(validateProfileInput({ ...valid, email: 'a@b' })).toContain('Enter a valid email');
  });
  test('rejects missing gender', () => {
    expect(validateProfileInput({ ...valid, gender: '' })).toContain('Choose Female or Male');
  });
  test('rejects implausible age', () => {
    expect(validateProfileInput({ ...valid, ageYears: 3 }).length).toBeGreaterThan(0);
    expect(validateProfileInput({ ...valid, ageYears: 101 }).length).toBeGreaterThan(0);
    expect(validateProfileInput({ ...valid, ageYears: null }).length).toBeGreaterThan(0);
  });
  test('rejects implausible height', () => {
    expect(validateProfileInput({ ...valid, heightCm: 99 }).length).toBeGreaterThan(0);
    expect(validateProfileInput({ ...valid, heightCm: 251 }).length).toBeGreaterThan(0);
    expect(validateProfileInput({ ...valid, heightCm: null }).length).toBeGreaterThan(0);
  });
});

describe('userIdForEmail', () => {
  test('is deterministic and normalized', () => {
    expect(userIdForEmail('jerry@example.com')).toBe(userIdForEmail('  Jerry@Example.COM '));
    expect(userIdForEmail('jerry@example.com')).toMatch(/^u-[0-9a-f]{8}$/);
  });
  test('differs per email', () => {
    expect(userIdForEmail('a@example.com')).not.toBe(userIdForEmail('b@example.com'));
  });
});

describe('sexBaseForProfile', () => {
  test('female maps to lin, male to shao', () => {
    expect(sexBaseForProfile(buildProfile({ ...valid, gender: 'female' }, 'u1', 1000), 'shao')).toBe('lin');
    expect(sexBaseForProfile(buildProfile(valid, 'u1', 1000), 'lin')).toBe('shao');
  });
  test('null profile falls back', () => {
    expect(sexBaseForProfile(null, 'shao')).toBe('shao');
    expect(sexBaseForProfile(null, 'lin')).toBe('lin');
  });
});

describe('buildProfile', () => {
  test('trims name, normalizes email, stamps user id and times', () => {
    const p = buildProfile({ ...valid, name: '  Jerry  ', email: ' Jerry@Example.com ' }, 'local-user', 5000);
    expect(p.name).toBe('Jerry');
    expect(p.email).toBe('jerry@example.com');
    expect(p.userId).toBe('local-user');
    expect(p.id).toBe(p.userId);
    expect(p.createdAt).toBe(5000);
    expect(p.updatedAt).toBe(5000);
  });
  test('without hint derives user id from email', () => {
    const p = buildProfile(valid);
    expect(p.userId).toBe(userIdForEmail(valid.email));
  });
  test('edit preserves createdAt/userId even when email is added later', () => {
    const first = buildProfile({ ...valid, email: '' }, 'local-jerry', 1000);
    const edited = buildProfile({ ...valid, email: 'jerry@example.com', ageYears: 43 }, undefined, 9000, first);
    expect(edited.userId).toBe('local-jerry');
    expect(edited.email).toBe('jerry@example.com');
    expect(edited.createdAt).toBe(1000);
    expect(edited.updatedAt).toBe(9000);
  });
});

describe('session keys', () => {
  const a = buildProfile({ ...valid, email: 'A@Example.com' });
  const legacy = buildProfile({ ...valid, email: '' }, 'local-jerry', 1000);
  test('sessionKeyFor prefers normalized email, falls back to userId', () => {
    expect(sessionKeyFor(a)).toBe('a@example.com');
    expect(sessionKeyFor(legacy)).toBe('local-jerry');
  });
  test('findProfileForSession matches by email (case-insensitive) or userId', () => {
    const all = [a, legacy];
    expect(findProfileForSession(all, 'A@EXAMPLE.COM')?.userId).toBe(a.userId);
    expect(findProfileForSession(all, 'local-jerry')?.userId).toBe('local-jerry');
    expect(findProfileForSession(all, 'nobody@example.com')).toBeNull();
    expect(findProfileForSession(all, null)).toBeNull();
  });
});

describe('import remap', () => {
  test('legacy no-email profile maps to the target user; email profiles map to their derived id', () => {
    const map = buildUserIdMap(
      [
        { userId: 'local-jerry' },
        { userId: 'u-9e0178c1', email: 'shao@kata.test' },
        { userId: 'whatever-old', email: 'lin@kata.test' }
      ],
      'auth-uuid-1'
    );
    expect(map.get('local-jerry')).toBe('auth-uuid-1');
    expect(map.get('u-9e0178c1')).toBe(userIdForEmail('shao@kata.test'));
    expect(map.get('whatever-old')).toBe(userIdForEmail('lin@kata.test'));
  });
  test('sentinel-stamped records adopt to target even with no profiles in the export', () => {
    const map = buildUserIdMap([], 'u-9e0178c1');
    expect(map.get('local-jerry')).toBe('u-9e0178c1');
    expect(remapRecordUserIds([{ userId: 'local-jerry', v: 1 }], map)).toEqual([{ userId: 'u-9e0178c1', v: 1 }]);
  });
  test('remapRecordUserIds rewrites only mapped userIds', () => {
    const map = buildUserIdMap([{ userId: 'local-jerry' }], 'auth-uuid-1');
    const rows = [{ userId: 'local-jerry', v: 1 }, { userId: 'someone-else', v: 2 }, { v: 3 }];
    expect(remapRecordUserIds(rows, map)).toEqual([
      { userId: 'auth-uuid-1', v: 1 },
      { userId: 'someone-else', v: 2 },
      { v: 3 }
    ]);
  });
});

describe('heightLabel', () => {
  test('converts cm to feet/inches', () => {
    expect(heightLabel(175)).toBe(`5'9"`);
    expect(heightLabel(160)).toBe(`5'3"`);
    expect(heightLabel(190)).toBe(`6'3"`);
  });
});

describe('wizard preferences', () => {
  const wizardInput: ProfileInput = {
    ...valid, activityLevel: 'sedentary', goal: 'lose-fat', dietType: 'vegetarian',
    allergies: ' peanuts ', problemAreas: ['knees'], minutesPerDay: 10, equipment: 'bands'
  };
  test('buildProfile carries prefs and trims allergies', () => {
    const p = buildProfile(wizardInput, 'u-wiz', 5000);
    expect(p.activityLevel).toBe('sedentary');
    expect(p.goal).toBe('lose-fat');
    expect(p.dietType).toBe('vegetarian');
    expect(p.allergies).toBe('peanuts');
    expect(p.problemAreas).toEqual(['knees']);
    expect(p.minutesPerDay).toBe(10);
    expect(p.equipment).toBe('bands');
  });
  test('settings edit without prefs preserves existing prefs', () => {
    const first = buildProfile(wizardInput, 'u-wiz', 1000);
    const edited = buildProfile({ ...valid, ageYears: 44 }, undefined, 9000, first);
    expect(edited.goal).toBe('lose-fat');
    expect(edited.minutesPerDay).toBe(10);
    expect(edited.problemAreas).toEqual(['knees']);
  });
  test('blank allergies are stored as undefined', () => {
    const p = buildProfile({ ...wizardInput, allergies: '   ' }, 'u-wiz', 5000);
    expect(p.allergies).toBeUndefined();
  });
});

describe('gateStateFor', () => {
  const base: GateInput = {
    loaded: true, hasProfile: false, authConfirmedNoProfile: false,
    linkSent: false, linkFailed: false, supabaseEnabled: true
  };
  test('not loaded yet is loading, whatever else is true', () => {
    expect(gateStateFor({ ...base, loaded: false, hasProfile: true })).toBe('loading');
    expect(gateStateFor({ ...base, loaded: false })).toBe('loading');
  });
  test('a resolved profile opens the app', () => {
    expect(gateStateFor({ ...base, hasProfile: true })).toBe('app');
    expect(gateStateFor({ ...base, hasProfile: true, linkSent: true })).toBe('app');
  });
  test('signed-in with no profile anywhere is onboarding (post-auth only)', () => {
    expect(gateStateFor({ ...base, authConfirmedNoProfile: true })).toBe('onboarding');
    // Stale link-sent flag never beats a completed sign-in.
    expect(gateStateFor({ ...base, authConfirmedNoProfile: true, linkSent: true })).toBe('onboarding');
  });
  test('link sent and still signed out is waiting, never the form', () => {
    expect(gateStateFor({ ...base, linkSent: true })).toBe('link-waiting');
  });
  test('failed link falls back to local setup only when no email service exists', () => {
    expect(gateStateFor({ ...base, linkFailed: true, supabaseEnabled: false })).toBe('local-setup');
    expect(gateStateFor({ ...base, linkFailed: true, supabaseEnabled: true })).toBe('signed-out');
  });
  test('default signed-out shows the sign-in gate', () => {
    expect(gateStateFor(base)).toBe('signed-out');
  });
});
