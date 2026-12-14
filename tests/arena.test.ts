import { describe, expect, it } from 'vitest';
import { ARENA, blockRects, generateArena, inRect, spikeState } from '../src/logic/arena';
import { Rng } from '../src/logic/rng';

describe('arena (owner 2026-12-14: 함정·기둥·방해물·구멍)', () => {
  it('places obstacles away from the hero start and inside the walls', () => {
    for (let s = 1; s < 60; s++) {
      const a = generateArena(new Rng(s), 'battle', 1 + (s % 3));
      const cx = ARENA.w / 2, cy = ARENA.h / 2;
      expect(a.pillars.length + a.crates.length + a.spikes.length).toBeGreaterThan(2);
      for (const r of blockRects(a)) {
        expect(inRect(cx, cy, r, 30)).toBe(false);
        expect(r.x).toBeGreaterThan(20);
        expect(r.x + r.w).toBeLessThan(ARENA.w - 20);
      }
    }
  });
  it('boss arena is mostly open', () => {
    const a = generateArena(new Rng(3), 'boss', 1);
    expect(a.pits.length).toBe(0);
    expect(a.crates.length).toBe(0);
  });
  it('spike cycle: down → warn → up', () => {
    expect(spikeState(0)).toBe('down');
    expect(spikeState(1.2)).toBe('warn');
    expect(spikeState(1.6)).toBe('up');
    expect(spikeState(2.3)).toBe('down');
  });
});
