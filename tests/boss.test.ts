import { describe, expect, test } from 'vitest';
import { BOSS_CONFIGS, bossConfig, DEFAULT_BOSS } from '../src/data/bosses';
import { BOSS_SHEETS, ENEMIES } from '../src/data/enemies';
import { bossPhase, byPhase, chooseBossPattern, newBossBrain, ringAngles, type BossPattern } from '../src/logic/boss';
import { Rng } from '../src/logic/rng';

const SK = BOSS_CONFIGS.boss_1;

describe('보스 패턴 (T010)', () => {
  test('해골 왕은 돌진·소환·탄막 3패턴을 모두 씀', () => {
    const rng = new Rng(7);
    const brain = newBossBrain();
    const seen = new Set<BossPattern>();
    for (let i = 0; i < 60; i++) seen.add(chooseBossPattern(rng, SK, brain, { hpRatio: 1, distance: 100, minions: 0 }));
    expect([...seen].sort()).toEqual(['charge', 'ring', 'summon']);
  });

  test('같은 패턴 3연속 금지', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = new Rng(seed);
      const brain = newBossBrain();
      const seq: BossPattern[] = [];
      for (let i = 0; i < 40; i++) seq.push(chooseBossPattern(rng, SK, brain, { hpRatio: 0.8, distance: 200, minions: 0 }));
      for (let i = 2; i < seq.length; i++) expect(seq[i] === seq[i - 1] && seq[i] === seq[i - 2]).toBe(false);
    }
  });

  test('적이 많으면 소환하지 않음', () => {
    const rng = new Rng(3);
    const brain = newBossBrain();
    for (let i = 0; i < 50; i++) expect(chooseBossPattern(rng, SK, brain, { hpRatio: 1, distance: 100, minions: SK.summon.cap })).not.toBe('summon');
  });

  test('멀면 돌진이 더 자주 나옴', () => {
    const count = (distance: number) => {
      const rng = new Rng(11);
      const brain = newBossBrain();
      let c = 0;
      for (let i = 0; i < 400; i++) if (chooseBossPattern(rng, SK, brain, { hpRatio: 1, distance, minions: 0 }) === 'charge') c++;
      return c;
    };
    expect(count(250)).toBeGreaterThan(count(110));
  });

  test('체력 50% 이하에서 2페이즈: 간격 짧아지고 탄·소환 증가', () => {
    expect(bossPhase(SK, 0.51)).toBe(1);
    expect(bossPhase(SK, 0.5)).toBe(2);
    const brain = newBossBrain();
    chooseBossPattern(new Rng(1), SK, brain, { hpRatio: 1, distance: 100, minions: 0 });
    const t1 = brain.timer;
    chooseBossPattern(new Rng(1), SK, brain, { hpRatio: 0.3, distance: 100, minions: 0 });
    expect(brain.timer).toBeLessThan(t1);
    expect(byPhase(SK.ring.bullets, 2)).toBeGreaterThan(byPhase(SK.ring.bullets, 1));
    expect(byPhase(SK.summon.count, 2)).toBeGreaterThan(byPhase(SK.summon.count, 1));
    expect(byPhase(SK.charge.telegraph, 2)).toBeLessThan(byPhase(SK.charge.telegraph, 1));
  });

  test('원형 탄막 각도: 고르게 한 바퀴', () => {
    const a = ringAngles(12, 0.3);
    expect(a).toHaveLength(12);
    expect(a[0]).toBeCloseTo(0.3);
    expect(a[1] - a[0]).toBeCloseTo((Math.PI * 2) / 12);
  });

  test('예고 시간이 있어 피할 수 있음 (돌진 예고 ≥ 0.4초)', () => {
    for (const cfg of [SK, DEFAULT_BOSS]) for (const t of cfg.charge.telegraph) expect(t).toBeGreaterThanOrEqual(0.4);
  });

  test('보스 데이터: 해골 왕은 전용 시트, 없는 보스는 기본 패턴', () => {
    expect(ENEMIES.boss_1.sheet).toBe(true);
    for (const k of ['idle', 'run', 'slash', 'cast', 'death']) expect(BOSS_SHEETS.some((s) => s.key === `${ENEMIES.boss_1.anim}_${k}`)).toBe(true);
    expect(bossConfig('no_such_boss')).toBe(DEFAULT_BOSS);
    expect(bossConfig('boss_final').patterns.map((p) => p[0])).toEqual(['charge', 'summon']);
    expect(ENEMIES[SK.summon.minion]).toBeDefined();
  });
});
