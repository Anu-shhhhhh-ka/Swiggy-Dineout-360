import { describe, expect, it } from 'vitest';
import { RULE, openAtTime, womenPref } from './womenPref';

const now = new Date(2026, 11, 19, 23, 40).getTime();
describe('Preferred by Women evidence model', () => {
  it('awards the badge only with enough recent, positive, opted-in reviews', () => {
    const w = womenPref('r1', now);
    expect(w.eligible).toBeGreaterThanOrEqual(RULE.MIN_REVIEWS);
    expect(w.badge).toBe(true);
    expect(w.avgComfort!).toBeGreaterThanOrEqual(RULE.MIN_COMFORT);
    expect(w.demo).toBe(true);
  });
  it('no badge when evidence is insufficient — and the reason says it is not a judgement', () => {
    const w = womenPref('r5', now);
    expect(w.eligible).toBeLessThan(RULE.MIN_REVIEWS);
    expect(w.badge).toBe(false);
    expect(w.reason).toMatch(/Not enough feedback yet/);
    expect(w.reason).toMatch(/says nothing about the venue/);
  });
  it('enough reviews but mixed comfort → no badge, still not called unsafe', () => {
    const w = womenPref('r6', now);
    expect(w.badge).toBe(false);
    expect(w.reason).toMatch(/not a judgement that the venue is unsafe/);
  });
  it('is deterministic for the same day', () => { expect(womenPref('r3', now)).toEqual(womenPref('r3', now)); });
});

describe('opening hours across midnight', () => {
  const late = { open: '18:00', close: '02:00' };
  it('handles venues that close after midnight', () => {
    expect(openAtTime(late, '23:30')).toBe(true);
    expect(openAtTime(late, '00:15')).toBe(true);
    expect(openAtTime(late, '02:00')).toBe(false);
    expect(openAtTime(late, '12:00')).toBe(false);
  });
  it('normal hours and 24h', () => {
    expect(openAtTime({ open: '12:00', close: '23:30' }, '00:15')).toBe(false);
    expect(openAtTime({ open: '00:00', close: '00:00', h24: true }, '03:00')).toBe(true);
  });
});
