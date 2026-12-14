import { describe, expect, test } from 'vitest';
import {
  averageBossLevels,
  enemyXp,
  intensityAt,
  levelForTotalXp,
  roomSpawns,
  roomXp,
  simulateRun,
  totalXpForLevel,
  waveInterval,
  waveSize,
  xpForNextLevel,
} from '../src/logic/leveling';
import { xpForNextLevel as fromStats } from '../src/logic/stats';

const RUNS = 300;

describe('레벨링 곡선 (T028, GDD 4.1 레벨링 목표)', () => {
  test('요구 경험치는 증가하고, 레벨마다 늘어나는 양도 선형으로 커진다 (오너 2026-12-14)', () => {
    for (let l = 1; l < 100; l++) {
      expect(xpForNextLevel(l + 1)).toBeGreaterThan(xpForNextLevel(l));
      if (l > 1) expect(xpForNextLevel(l + 1) - xpForNextLevel(l)).toBeGreaterThan(xpForNextLevel(l) - xpForNextLevel(l - 1) - 1);
    }
    expect(xpForNextLevel(41) - xpForNextLevel(40)).toBeGreaterThan(3 * (xpForNextLevel(3) - xpForNextLevel(2)));
    expect(xpForNextLevel(1)).toBeLessThan(30); // 첫 레벨업은 빠르게
    expect(fromStats(10)).toBe(xpForNextLevel(10)); // 기존 import 경로 유지
  });

  test('누적 경험치 ↔ 레벨 변환이 서로 맞음', () => {
    for (const lv of [1, 2, 5, 23, 47, 70]) {
      expect(levelForTotalXp(totalXpForLevel(lv))).toBe(lv);
      expect(levelForTotalXp(totalXpForLevel(lv) - 1)).toBe(Math.max(1, lv - 1));
    }
  });

  test('웨이브 규칙: 정예는 조금 거세게 시작, 보스는 고정, 방이 뒤로 갈수록 적이 많음', () => {
    expect(intensityAt('battle', 0)).toBe(0);
    expect(intensityAt('battle', 40)).toBe(1);
    expect(intensityAt('elite', 0)).toBeCloseTo(5 / 40);
    expect(intensityAt('boss', 100)).toBe(0);
    expect(waveInterval('battle', 1)).toBeCloseTo(0.6);
    expect(waveSize('elite', 0, 0)).toBe(1);
    expect(roomSpawns('battle', 19)).toBeGreaterThan(roomSpawns('battle', 0));
  });

  test('첫 전투 방(실측 처치율 0.72 기준)에서 2~3레벨 상승 — 너무 빠르지 않게', () => {
    // tools/level-probe.mjs 실측: 첫 방 출현 ~150, 처치율 0.64~0.77, 종료 시 Lv4
    expect(roomSpawns('battle', 0)).toBeGreaterThan(130);
    expect(roomSpawns('battle', 0)).toBeLessThan(170);
    const lv = levelForTotalXp(roomXp('battle', 1, 0, { killRate: 0.72 }));
    expect(lv).toBeGreaterThanOrEqual(3);
    expect(lv).toBeLessThanOrEqual(4);
  });

  test('층 배수: 층이 오를수록 적 경험치 증가', () => {
    expect(enemyXp(1, 1)).toBe(1);
    expect(enemyXp(1, 2)).toBeGreaterThan(enemyXp(1, 1));
    expect(enemyXp(1, 4)).toBeGreaterThan(enemyXp(1, 3));
    expect(enemyXp(1, 9)).toBe(enemyXp(1, 4));
  });

  test('보스 직전 평균 레벨이 목표 표 안 (무작위 경로, 처치율 0.7)', () => {
    const [f1, f2, f3, fin] = averageBossLevels(RUNS);
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.LEVELSIM_PRINT) printTable();
    // 2026-12-12: 전투 방 비중을 줄여(오너) 1층은 전투 경험치만으로 Lv18 안팎 — 이벤트 경험치 보상으로 보충
    // 2026-12-14 오너: 레벨업 너무 빠름 → 목표 절반 안팎 (레벨당 스탯은 +3 포인트 +전 스탯 1로 두 배)
    expect(f1).toBeGreaterThanOrEqual(11);
    expect(f1).toBeLessThanOrEqual(14);
    expect(f2).toBeGreaterThanOrEqual(23);
    expect(f2).toBeLessThanOrEqual(27);
    expect(f3).toBeGreaterThanOrEqual(33);
    expect(f3).toBeLessThanOrEqual(37);
    expect(fin).toBeGreaterThanOrEqual(37);
    expect(fin).toBeLessThanOrEqual(42);
  });

  test('처치율이 달라도(0.55~0.85) 크게 무너지지 않음 — 1층 보스 직전 Lv9~16', () => {
    for (const killRate of [0.55, 0.85]) {
      const [f1] = averageBossLevels(100, { killRate });
      expect(f1).toBeGreaterThanOrEqual(9);
      expect(f1).toBeLessThanOrEqual(16);
    }
  });

  test('전투 방당 평균 0.8~1.6레벨 (2026-12-14 느리게)', () => {
    let lv = 0;
    let combat = 0;
    for (let i = 0; i < 100; i++) {
      const { points } = simulateRun(1000 + i);
      lv += points[0].levelBeforeBoss - 1;
      combat += points[0].combatRooms;
    }
    const perRoom = lv / combat;
    expect(perRoom).toBeGreaterThanOrEqual(0.8);
    expect(perRoom).toBeLessThanOrEqual(1.6);
  });
});

/** npm run levelsim — 목표 표와 비교 출력 */
function printTable(): void {
  const rows: string[] = ['시점            | 목표    | 무작위 경로(처치율 .55/.70/.85) | 전투 우선 경로(.70)'];
  const labels = ['1층 보스 직전', '2층 보스 직전', '3층 보스 직전', '마왕전 직전'];
  const goals = ['22~25', '45~50', '65~70', '75~80'];
  const r55 = averageBossLevels(RUNS, { killRate: 0.55 });
  const r70 = averageBossLevels(RUNS);
  const r85 = averageBossLevels(RUNS, { killRate: 0.85 });
  const c70 = averageBossLevels(RUNS, { path: 'combat' });
  labels.forEach((l, i) =>
    rows.push(`${l.padEnd(14)} | ${goals[i].padEnd(7)} | ${r55[i].toFixed(1)} / ${r70[i].toFixed(1)} / ${r85[i].toFixed(1)} | ${c70[i].toFixed(1)}`),
  );
  rows.push('');
  rows.push('레벨 | 요구 경험치 | 누적');
  for (const l of [1, 2, 3, 5, 10, 20, 30, 50, 70, 80]) rows.push(`${String(l).padStart(4)} | ${String(xpForNextLevel(l)).padStart(10)} | ${totalXpForLevel(l + 1)}`);
  console.log(rows.join('\n'));
}
