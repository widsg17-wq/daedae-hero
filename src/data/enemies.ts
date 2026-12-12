import type { ChargeCfg, SplitCfg } from '../logic/monsters';

export interface EnemyDef {
  id: string;
  name: string;
  /** 아틀라스 애니메이션 접두사 (예: skelet → skelet_run) */
  anim: string;
  hp: number;
  speed: number;
  damage: number;
  xp: number;
  /** 히트박스 반지름 */
  radius: number;
  scale?: number;
  tint?: number;
  /**
   * true면 0x72 아틀라스 대신 전용 스프라이트시트 사용: 텍스처·애니 키 `${anim}_idle|run|slash|cast|death`.
   * 시트 그림은 왼쪽을 보고 있음 (아틀라스는 오른쪽).
   */
  sheet?: boolean;
  /** 원거리형: 거리를 두고 투사체를 쏜다. proj = 오너 투사체 그림 id (gen:proj_*, 없으면 기본 탄) */
  ranged?: { range: number; cd: number; speed: number; proj: string };
  /** 돌진형 (T076): 사거리 안이면 예고 후 직선 돌진 */
  charge?: ChargeCfg;
  /** 분열형 (T076): 죽으면 into 몹 count마리 */
  split?: SplitCfg;
  /** 행동: chase(추적) / ranged(원거리) / charge(돌진) / split(분열) / thief(도둑). 그 밖의 이름은 아직 구현 전 → 추적 */
  behavior?: string;
  desc?: string;
}

/** 전용 스프라이트시트 목록 (Boot에서 로드, public/assets/boss/) */
export const BOSS_SHEETS: { key: string; file: string; size: number; fps: number; loop: boolean }[] = [
  { key: 'skking_idle', file: 'skeleton_king_idle.png', size: 48, fps: 8, loop: true },
  { key: 'skking_run', file: 'skeleton_king_walk.png', size: 48, fps: 12, loop: true },
  { key: 'skking_slash', file: 'skeleton_king_attack01.png', size: 64, fps: 18, loop: false },
  { key: 'skking_cast', file: 'skeleton_king_attack03.png', size: 64, fps: 16, loop: false },
  { key: 'skking_death', file: 'skeleton_king_death.png', size: 48, fps: 14, loop: false },
];

import design from './design/enemies.json';

/** 몬스터·보스 — 원본은 기획 저장소 data/ENEMIES.md (npm run sync-design → design/enemies.json) */
export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(
  [...design.monsters, ...design.bosses].map((m) => [m.id, m as unknown as EnemyDef]),
);

export function bossForFloor(floor: number): EnemyDef {
  return ENEMIES[`boss_${floor}`] ?? ENEMIES.boss_final;
}

/** 층별 일반 적 출현표 [id, 가중치] — data/ENEMIES.md '층별 출현표' */
export const FLOOR_SPAWNS = design.spawns as unknown as Record<number, [string, number][]>;

export function spawnTable(floor: number): [string, number][] {
  return FLOOR_SPAWNS[floor] ?? FLOOR_SPAWNS[1];
}
