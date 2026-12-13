import { describe, expect, it } from 'vitest';
import { damageNumberStyle, FEEL_TIERS, HIT_STOP_MAX, HIT_STOP_SLOW, HitStop, knockbackMult, SHAKE_MAX_OFFSET, Trauma, TRAUMA_DECAY } from '../src/logic/feel';

describe('Trauma 흔들림', () => {
  it('누적되지만 1을 넘지 않고, 1/decay 초 안에 0으로 돌아온다', () => {
    const t = new Trauma();
    t.add(0.7);
    t.add(0.7);
    expect(t.trauma).toBe(1);
    let o = { x: 0, y: 0 };
    for (let i = 0; i < Math.ceil(60 / TRAUMA_DECAY) + 1; i++) o = t.update(1 / 60);
    expect(t.trauma).toBe(0);
    expect(o).toEqual({ x: 0, y: 0 });
  });
  it('진폭은 최대치를 넘지 않고, 강도 0이면 흔들리지 않는다', () => {
    const t = new Trauma();
    t.add(1);
    for (let i = 0; i < 30; i++) {
      const o = t.update(1 / 60);
      expect(Math.abs(o.x)).toBeLessThanOrEqual(SHAKE_MAX_OFFSET);
      expect(Math.abs(o.y)).toBeLessThanOrEqual(SHAKE_MAX_OFFSET);
    }
    const z = new Trauma();
    z.add(1);
    expect(z.update(1 / 60, 0)).toEqual({ x: 0, y: 0 });
  });
  it('약한 타격은 제곱 때문에 훨씬 덜 흔들린다', () => {
    expect(FEEL_TIERS.small.trauma ** 2).toBeLessThan(FEEL_TIERS.large.trauma ** 2 / 10);
  });
});

describe('HitStop', () => {
  it('겹친 히트스톱은 더 긴 쪽 끝에 정확히 풀린다', () => {
    const h = new HitStop();
    h.start(0.09);
    expect(h.update(0.03)).toBe(HIT_STOP_SLOW);
    h.start(0.04); // 30ms 뒤 짧은 것 — 앞의 것을 일찍 풀면 안 됨
    expect(h.update(0.03)).toBe(HIT_STOP_SLOW);
    expect(h.update(0.02)).toBe(HIT_STOP_SLOW);
    expect(h.update(0.02)).toBe(1);
    expect(h.active).toBe(false);
  });
  it('최대 길이를 넘지 않는다', () => {
    const h = new HitStop();
    h.start(5);
    expect(h.remaining).toBe(HIT_STOP_MAX);
  });
});

describe('넉백·데미지 숫자', () => {
  it('보스는 안 밀리고 정예·큰 몹은 덜 밀린다', () => {
    expect(knockbackMult({ isBoss: true })).toBe(0);
    expect(knockbackMult({})).toBe(1);
    expect(knockbackMult({ isElite: true })).toBe(0.5);
    expect(knockbackMult({ scale: 2 })).toBe(0.5);
  });
  it('치명타는 크고 노랗게, 플레이어 피해는 빨갛게', () => {
    const c = damageNumberStyle(12.4, { crit: true });
    expect(c.text).toBe('12!');
    expect(c.size).toBeGreaterThan(damageNumberStyle(12).size);
    expect(damageNumberStyle(5, { toPlayer: true }).text).toBe('-5');
    expect(damageNumberStyle(40, { share: 0.5 }).size).toBeGreaterThan(damageNumberStyle(4, { share: 0.05 }).size);
  });
});
