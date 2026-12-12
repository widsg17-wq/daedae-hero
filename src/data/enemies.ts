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
}

/** 전용 스프라이트시트 목록 (Boot에서 로드, public/assets/boss/) */
export const BOSS_SHEETS: { key: string; file: string; size: number; fps: number; loop: boolean }[] = [
  { key: 'skking_idle', file: 'skeleton_king_idle.png', size: 48, fps: 8, loop: true },
  { key: 'skking_run', file: 'skeleton_king_walk.png', size: 48, fps: 12, loop: true },
  { key: 'skking_slash', file: 'skeleton_king_attack01.png', size: 64, fps: 18, loop: false },
  { key: 'skking_cast', file: 'skeleton_king_attack03.png', size: 64, fps: 16, loop: false },
  { key: 'skking_death', file: 'skeleton_king_death.png', size: 48, fps: 14, loop: false },
];

export const ENEMIES: Record<string, EnemyDef> = {
  skelet: { id: 'skelet', name: '해골병', anim: 'skelet', hp: 10, speed: 38, damage: 6, xp: 1, radius: 5 },
  tiny_zombie: { id: 'tiny_zombie', name: '꼬마 좀비', anim: 'tiny_zombie', hp: 15, speed: 30, damage: 7, xp: 1, radius: 5 },
  imp: { id: 'imp', name: '임프', anim: 'imp', hp: 7, speed: 62, damage: 5, xp: 1, radius: 5 },
  goblin: { id: 'goblin', name: '고블린', anim: 'goblin', hp: 9, speed: 50, damage: 5, xp: 1, radius: 5 },
  ogre: { id: 'ogre', name: '오거', anim: 'ogre', hp: 110, speed: 34, damage: 14, xp: 8, radius: 11 },
  masked_orc: { id: 'masked_orc', name: '가면 오크', anim: 'masked_orc', hp: 22, speed: 40, damage: 9, xp: 1, radius: 6 },
  orc_warrior: { id: 'orc_warrior', name: '오크 전사', anim: 'orc_warrior', hp: 26, speed: 36, damage: 10, xp: 1, radius: 6 },
  orc_shaman: { id: 'orc_shaman', name: '오크 주술사', anim: 'orc_shaman', hp: 16, speed: 44, damage: 8, xp: 1, radius: 6 },
  chort: { id: 'chort', name: '츄르트', anim: 'chort', hp: 24, speed: 55, damage: 11, xp: 1, radius: 6 },
  big_zombie: { id: 'big_zombie', name: '거대 좀비', anim: 'big_zombie', hp: 90, speed: 24, damage: 16, xp: 4, radius: 11 },
  wogol: { id: 'wogol', name: '워골', anim: 'wogol', hp: 20, speed: 50, damage: 10, xp: 1, radius: 6 },
  // 보스 (T010 등에서 전용 스프라이트·패턴으로 교체 예정 — 지금은 임시)
  boss_1: { id: 'boss_1', name: '해골 왕', anim: 'skking', hp: 700, speed: 30, damage: 18, xp: 40, radius: 11, scale: 1.4, sheet: true },
  boss_2: { id: 'boss_2', name: '강령술사 (임시)', anim: 'big_demon', hp: 1600, speed: 32, damage: 26, xp: 60, radius: 13, scale: 1.7, tint: 0x9fa8da },
  boss_3: { id: 'boss_3', name: '대악마', anim: 'big_demon', hp: 3200, speed: 34, damage: 34, xp: 80, radius: 13, scale: 1.8 },
  boss_final: { id: 'boss_final', name: '마왕', anim: 'big_demon', hp: 6000, speed: 36, damage: 42, xp: 0, radius: 15, scale: 2.2, tint: 0xce93d8 },
};

export function bossForFloor(floor: number): EnemyDef {
  return ENEMIES[`boss_${floor}`] ?? ENEMIES.boss_final;
}

/** 층별 일반 적 출현표 [id, 가중치] */
export const FLOOR_SPAWNS: Record<number, [string, number][]> = {
  1: [
    ['skelet', 5],
    ['tiny_zombie', 3],
    ['imp', 2],
    ['goblin', 2],
  ],
  2: [
    ['masked_orc', 4],
    ['orc_warrior', 3],
    ['orc_shaman', 2],
    ['goblin', 2],
    ['ogre', 0.3],
  ],
  3: [
    ['chort', 4],
    ['imp', 3],
    ['wogol', 2],
    ['big_zombie', 0.6],
  ],
  4: [
    ['chort', 3],
    ['masked_orc', 2],
    ['wogol', 2],
    ['big_zombie', 0.8],
    ['ogre', 0.5],
  ],
};

export function spawnTable(floor: number): [string, number][] {
  return FLOOR_SPAWNS[floor] ?? FLOOR_SPAWNS[1];
}
