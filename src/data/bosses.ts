import type { BossConfig, BossPattern } from '../logic/boss';

/**
 * 보스별 패턴 설정 (T010). 키 = EnemyDef.id
 * 여기에 없는 보스는 DEFAULT_BOSS(돌진 + 소환)를 쓴다.
 */
import design from './design/enemies.json';

type PatternRow = (typeof design.bossPatterns)[keyof typeof design.bossPatterns];

/** md 표(data/ENEMIES.md '보스 패턴 수치') → 패턴 설정. 표에 없는 세부(속도·지속 시간 등)는 코드 기본값 */
function fromRow(r: PatternRow): BossConfig {
  return {
    patterns: (['charge', 'summon', 'ring', 'zone', 'slam', 'cross'] as const).filter((k) => (r.weights[k] ?? 0) > 0).map((k) => [k, r.weights[k]]),
    phase2Only: r.phase2Only as BossPattern[],
    interval: r.interval as [number, number],
    phase2At: r.phase2At,
    charge: { telegraph: r.telegraph as [number, number], speed: 230, duration: 0.75 },
    summon: { count: r.summon as [number, number], minion: r.minion, cap: 45 },
    ring: { bullets: r.bullets as [number, number], speed: [75, 95], waves: r.waves as [number, number], windup: 0.6 },
    zone: { count: r.zones as [number, number], telegraph: [1.1, 0.85], radius: 20, spread: 100 },
    slam: { telegraph: [0.75, 0.55], radius: 58 },
    cross: { lines: [4, 8], telegraph: [0.9, 0.7], length: 420, width: 14 },
  };
}

/** 보스별 패턴 설정 (T010) — 원본 data/ENEMIES.md. 키 = EnemyDef.id */
export const BOSS_CONFIGS: Record<string, BossConfig> = Object.fromEntries(Object.entries(design.bossPatterns).map(([k, r]) => [k, fromRow(r)]));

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

/** 보스 id → 오너 생성 그림 id (gen:boss_*). 등장 소개 컷과, 전용 시트가 없는 보스의 전투 그림에 쓴다 */
export const BOSS_ART: Record<string, string> = {
  boss_1: 'boss_skeleton_king',
  boss_2: 'boss_necromancer_boss',
  boss_3: 'boss_great_demon',
  boss_final: 'boss_demon_king',
};
