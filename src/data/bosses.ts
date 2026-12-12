import type { BossConfig } from '../logic/boss';

/**
 * 보스별 패턴 설정 (T010). 키 = EnemyDef.id
 * 여기에 없는 보스는 DEFAULT_BOSS(돌진 + 소환)를 쓴다.
 */
export const BOSS_CONFIGS: Record<string, BossConfig> = {
  // 1층 보스 해골 왕: 돌진 · 해골 소환 · 원형 탄막
  boss_1: {
    patterns: [
      ['charge', 4],
      ['summon', 3],
      ['ring', 4],
    ],
    interval: [3.4, 2.4],
    phase2At: 0.5,
    charge: { telegraph: [0.8, 0.55], speed: 230, duration: 0.75 },
    summon: { count: [4, 6], minion: 'skelet', cap: 45 },
    ring: { bullets: [12, 16], speed: [75, 95], waves: [1, 2], windup: 0.6 },
  },
};

/** 아직 전용 패턴이 없는 보스(임시 대악마 등) */
export const DEFAULT_BOSS: BossConfig = {
  patterns: [
    ['charge', 1],
    ['summon', 1],
  ],
  interval: [4, 3],
  phase2At: 0.5,
  charge: { telegraph: [0.6, 0.45], speed: 220, duration: 0.9 },
  summon: { count: [4, 5], minion: '', cap: 50 },
  ring: { bullets: [10, 14], speed: [70, 90], waves: [1, 1], windup: 0.6 },
};

export function bossConfig(id: string): BossConfig {
  return BOSS_CONFIGS[id] ?? DEFAULT_BOSS;
}
