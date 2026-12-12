import { describe, expect, it } from 'vitest';
import { CHARGE_RECOVER, CHARGE_WINDUP, dashDuration, newChargeState, splitOffsets, stealAmount, stepCharge } from '../src/logic/monsters';
import { ENEMIES } from '../src/data/enemies';

describe('돌진형 (T076)', () => {
  const cfg = { range: 80, cd: 3, speed: 200 };

  it('쿨다운 중이거나 멀면 추적만 한다', () => {
    const s = newChargeState(1);
    expect(stepCharge(s, 0.5, 50, cfg)).toBeNull(); // 쿨다운 남음
    expect(stepCharge(s, 0.6, 200, cfg)).toBeNull(); // 멂
    expect(s.phase).toBe('chase');
  });

  it('예고 → 돌진 → 빈틈 → 추적 순환, 다음 돌진은 쿨다운 뒤', () => {
    const s = newChargeState(0);
    expect(stepCharge(s, 0.01, 60, cfg)).toBe('windup');
    expect(stepCharge(s, CHARGE_WINDUP - 0.05, 60, cfg)).toBeNull();
    expect(stepCharge(s, 0.1, 60, cfg)).toBe('dash');
    expect(s.t).toBeCloseTo(dashDuration(cfg));
    expect(stepCharge(s, dashDuration(cfg) + 0.01, 60, cfg)).toBe('end');
    expect(s.phase).toBe('recover');
    stepCharge(s, CHARGE_RECOVER + 0.01, 60, cfg);
    expect(s.phase).toBe('chase');
    expect(s.cd).toBe(cfg.cd);
    expect(stepCharge(s, 0.1, 10, cfg)).toBeNull();
  });

  it('돌진 거리는 사거리보다 길다 (플레이어를 지나침)', () => {
    expect(dashDuration(cfg) * cfg.speed).toBeGreaterThan(cfg.range);
  });
});

describe('분열·도둑 (T076)', () => {
  it('분열 위치는 마리 수만큼, 서로 다르다', () => {
    const o = splitOffsets(3);
    expect(o).toHaveLength(3);
    expect(new Set(o.map((p) => `${p.x},${p.y}`)).size).toBe(3);
  });

  it('도둑은 가진 금화보다 많이 훔치지 못한다', () => {
    expect(stealAmount(0, 1)).toBe(0);
    expect(stealAmount(4, 1)).toBe(4);
    expect(stealAmount(100, 1)).toBe(8);
    expect(stealAmount(100, 3)).toBe(14);
  });

  it('데이터: 분열 대상 몹이 존재하고, 돌진형은 수치가 있다', () => {
    const all = Object.values(ENEMIES);
    for (const m of all) {
      if (m.split) {
        expect(ENEMIES[m.split.into]).toBeDefined();
        expect(m.split.count).toBeGreaterThan(0);
        expect(ENEMIES[m.split.into].split).toBeUndefined(); // 연쇄 분열 금지
      }
      if (m.behavior === 'charge') {
        expect(m.charge?.range).toBeGreaterThan(0);
        expect(m.charge?.speed).toBeGreaterThan(m.speed);
      }
    }
    expect(all.some((m) => m.behavior === 'charge')).toBe(true);
    expect(all.some((m) => m.split)).toBe(true);
    expect(all.some((m) => m.behavior === 'thief')).toBe(true);
  });
});
