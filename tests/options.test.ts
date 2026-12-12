import { describe, expect, it } from 'vitest';
import { nextVolume } from '../src/logic/options';

describe('nextVolume', () => {
  it('25% 단위로 순환한다', () => {
    expect(nextVolume(0)).toBe(0.25);
    expect(nextVolume(0.25)).toBe(0.5);
    expect(nextVolume(0.75)).toBe(1);
    expect(nextVolume(1)).toBe(0);
  });
  it('기본값 같은 중간값은 다음 단계로', () => {
    expect(nextVolume(0.35)).toBe(0.5);
    expect(nextVolume(0.5)).toBe(0.75);
  });
});
