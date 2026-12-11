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
}

export const ENEMIES: Record<string, EnemyDef> = {
  skelet: { id: 'skelet', name: '해골병', anim: 'skelet', hp: 10, speed: 38, damage: 6, xp: 1, radius: 5 },
  tiny_zombie: { id: 'tiny_zombie', name: '꼬마 좀비', anim: 'tiny_zombie', hp: 15, speed: 30, damage: 7, xp: 1, radius: 5 },
  imp: { id: 'imp', name: '임프', anim: 'imp', hp: 7, speed: 62, damage: 5, xp: 1, radius: 5 },
  goblin: { id: 'goblin', name: '고블린', anim: 'goblin', hp: 9, speed: 50, damage: 5, xp: 1, radius: 5 },
  ogre: { id: 'ogre', name: '오거', anim: 'ogre', hp: 110, speed: 34, damage: 14, xp: 8, radius: 11 },
  boss_demon: { id: 'boss_demon', name: '성문지기 대악마', anim: 'big_demon', hp: 700, speed: 30, damage: 18, xp: 40, radius: 13, scale: 1.6 },
};

/** 층별 일반 적 출현표 [id, 가중치] */
export const FLOOR_SPAWNS: Record<number, [string, number][]> = {
  1: [
    ['skelet', 5],
    ['tiny_zombie', 3],
    ['imp', 2],
    ['goblin', 2],
  ],
};

export function spawnTable(floor: number): [string, number][] {
  return FLOOR_SPAWNS[floor] ?? FLOOR_SPAWNS[1];
}
