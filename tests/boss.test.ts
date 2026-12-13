import { describe, expect, test } from 'vitest';
import { BOSS_CONFIGS, bossConfig, DEFAULT_BOSS } from '../src/data/bosses';
import { BOSS_SHEETS, ENEMIES } from '../src/data/enemies';
import { bossPhase, byPhase, chooseBossPattern, crossAngles, distToSegment, enteredPhase2, hitByBeams, inCircle, newBossBrain, ringAngles, SLAM_RANGE, zoneSpots, type BossPattern } from '../src/logic/boss';
import { Rng } from '../src/logic/rng';

const SK = BOSS_CONFIGS.boss_1;

describe('보스 패턴 (T010)', () => {
  test('해골 왕은 돌진·소환·탄막 3패턴을 모두 씀', () => {
    const rng = new Rng(7);
    const brain = newBossBrain();
    const seen = new Set<BossPattern>();
    for (let i = 0; i < 60; i++) seen.add(chooseBossPattern(rng, SK, brain, { hpRatio: 1, distance: 100, minions: 0 }));
    for (const p of ['charge', 'ring', 'summon'] as const) expect(seen.has(p)).toBe(true);
    // 장판은 해골 왕의 2페이즈 새 패턴
    expect(seen.has('zone')).toBe(false);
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
    expect(bossConfig('boss_final').patterns.map((p) => p[0])).toEqual(['charge', 'summon', 'ring', 'zone', 'slam', 'cross']);
    expect(ENEMIES[SK.summon.minion]).toBeDefined();
  });
});

describe('보스 패턴 확장 (T055·T071)', () => {
  const pick = (cfgId: string, hpRatio: number, distance: number, n = 300) => {
    const rng = new Rng(5);
    const brain = newBossBrain();
    const c: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const p = chooseBossPattern(rng, BOSS_CONFIGS[cfgId], brain, { hpRatio, distance, minions: 0 });
      c[p] = (c[p] ?? 0) + 1;
    }
    return c;
  };

  test('모든 보스가 장판(낙하) 패턴과 근접 패턴을 가짐 (오너: 장판 예고·근접)', () => {
    for (const id of ['boss_1', 'boss_2', 'boss_3', 'boss_final']) {
      const ps = BOSS_CONFIGS[id].patterns.map((p) => p[0]);
      expect(ps, id).toContain('zone');
      expect(ps, id).toContain('slam');
      expect(BOSS_CONFIGS[id].zone, id).toBeDefined();
    }
  });

  test('2페이즈 새 패턴은 1페이즈엔 안 나오고 2페이즈엔 나옴', () => {
    for (const id of ['boss_1', 'boss_2', 'boss_3', 'boss_final']) {
      const only = BOSS_CONFIGS[id].phase2Only ?? [];
      expect(only.length, id).toBeGreaterThan(0);
      const p1 = pick(id, 1, 100);
      const p2 = pick(id, 0.3, 100);
      for (const p of only) {
        expect(p1[p] ?? 0, `${id} ${p} 1페이즈`).toBe(0);
        expect(p2[p] ?? 0, `${id} ${p} 2페이즈`).toBeGreaterThan(0);
      }
    }
  });

  test('2페이즈: 장판 개수 증가, 십자 → 팔방, 예고 짧아짐', () => {
    for (const id of ['boss_1', 'boss_2', 'boss_3', 'boss_final']) {
      const c = BOSS_CONFIGS[id];
      expect(byPhase(c.zone!.count, 2)).toBeGreaterThan(byPhase(c.zone!.count, 1));
      expect(c.cross!.lines).toEqual([4, 8]);
      expect(byPhase(c.zone!.telegraph, 2)).toBeLessThan(byPhase(c.zone!.telegraph, 1));
      for (const t of [...c.zone!.telegraph, ...c.slam!.telegraph, ...c.cross!.telegraph]) expect(t).toBeGreaterThanOrEqual(0.5);
    }
  });

  test('근접 내려찍기는 가까울 때만 자주', () => {
    const near = pick('boss_3', 1, SLAM_RANGE - 10)['slam'] ?? 0;
    const far = pick('boss_3', 1, 220)['slam'] ?? 0;
    expect(near).toBeGreaterThan(far * 4);
  });

  test('2페이즈 진입 순간 판정', () => {
    expect(enteredPhase2(SK, 0.6, 0.5)).toBe(true);
    expect(enteredPhase2(SK, 0.5, 0.4)).toBe(false);
    expect(enteredPhase2(SK, 0.9, 0.8)).toBe(false);
  });

  test('장판 위치: 첫 원은 용사 자리, 경계 안, 개수만큼', () => {
    const b = { x0: 20, y0: 36, x1: 620, y1: 380 };
    for (let seed = 1; seed < 20; seed++) {
      const s = zoneSpots(new Rng(seed), 6, { x: 600, y: 50 }, 90, 24, b);
      expect(s).toHaveLength(6);
      expect(s[0]).toEqual({ x: 600, y: 50 });
      for (const p of s) {
        expect(p.x).toBeGreaterThanOrEqual(b.x0);
        expect(p.x).toBeLessThanOrEqual(b.x1);
        expect(p.y).toBeGreaterThanOrEqual(b.y0);
        expect(p.y).toBeLessThanOrEqual(b.y1);
      }
    }
  });

  test('원·광선 판정', () => {
    expect(inCircle({ x: 10, y: 0 }, { x: 0, y: 0 }, 10)).toBe(true);
    expect(inCircle({ x: 11, y: 0 }, { x: 0, y: 0 }, 10)).toBe(false);
    expect(distToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(3);
    expect(distToSegment({ x: -4, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(5);
    const o = { x: 100, y: 100 };
    const plus = crossAngles(4);
    expect(hitByBeams({ x: 200, y: 103 }, o, plus, 300, 10)).toBe(true); // 오른쪽 줄
    expect(hitByBeams({ x: 170, y: 170 }, o, plus, 300, 10)).toBe(false); // 대각선은 안전
    expect(hitByBeams({ x: 170, y: 170 }, o, crossAngles(8), 300, 10)).toBe(true); // 팔방이면 맞음
  });
});
