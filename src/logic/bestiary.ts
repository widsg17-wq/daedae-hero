/**
 * 몬스터 도감 (T085). 가문 전체 처치 기록(Legacy.kills)으로 본 몹/못 본 몹을 나눈다.
 * Phaser 없이 목록·정렬·설명 문구만 만든다.
 */
import type { Legacy } from './lineage';

export interface BestiaryDef {
  id: string;
  name: string;
  hp: number;
  damage: number;
  speed: number;
  behavior?: string;
  desc?: string;
  /** 보스 등장 층 문구 (보스만) */
  floor?: string;
}

export interface BestiaryEntry {
  id: string;
  name: string;
  kills: number;
  seen: boolean;
  boss: boolean;
  /** 처음 나오는 층 (1~4), 출현표에 없으면 0(이벤트·분열 전용) */
  floor: number;
  where: string;
  behavior: string;
  desc: string;
}

const BEHAVIOR_NAMES: Record<string, string> = {
  chase: '추적',
  ranged: '원거리',
  charge: '돌진',
  split: '분열',
  thief: '도둑',
};

export function behaviorName(b?: string): string {
  return BEHAVIOR_NAMES[b ?? 'chase'] ?? '추적';
}

/** 처치 기록 (가문 전체 누적) */
export function recordKill(legacy: Pick<Legacy, 'kills'>, id: string): void {
  legacy.kills ??= {};
  legacy.kills[id] = (legacy.kills[id] ?? 0) + 1;
}

const FLOOR_NAMES: Record<number, string> = { 1: '1층', 2: '2층', 3: '3층', 4: '마왕의 탑' };

/** 보스 등장 문구('1층', '마왕의 탑') → 층 번호 */
function bossFloor(s?: string): number {
  if (!s) return 4;
  const m = /(\d)/.exec(s);
  return m ? Number(m[1]) : 4;
}

/**
 * 도감 목록: 일반 몹(처음 나오는 층 순) → 보스(층 순). 못 본 몹은 이름·설명을 가린다.
 * spawns = 층별 출현표 {층: [[id, 가중치]]}
 */
export function bestiaryEntries(monsters: BestiaryDef[], bosses: BestiaryDef[], spawns: Record<number, [string, number][]>, kills: Record<string, number> = {}): BestiaryEntry[] {
  const firstFloor = (id: string): number => {
    const fl = Object.keys(spawns)
      .map(Number)
      .sort((a, b) => a - b)
      .find((f) => spawns[f].some(([m]) => m === id));
    return fl ?? 0;
  };
  const make = (d: BestiaryDef, boss: boolean): BestiaryEntry => {
    const k = kills[d.id] ?? 0;
    const floor = boss ? bossFloor(d.floor) : firstFloor(d.id);
    return {
      id: d.id,
      name: d.name,
      kills: k,
      seen: k > 0,
      boss,
      floor,
      where: boss ? `${d.floor ?? FLOOR_NAMES[floor]} 보스` : floor ? `${FLOOR_NAMES[floor]}부터` : '이벤트·특수',
      behavior: boss ? '보스' : behaviorName(d.behavior),
      desc: d.desc ?? '',
    };
  };
  const mons = monsters.map((d) => make(d, false)).sort((a, b) => (a.floor || 9) - (b.floor || 9));
  const bs = bosses.map((d) => make(d, true)).sort((a, b) => a.floor - b.floor);
  return [...mons, ...bs];
}

/** 도감 완성도 (본 종류 / 전체) */
export function bestiaryProgress(entries: BestiaryEntry[]): { seen: number; total: number } {
  return { seen: entries.filter((e) => e.seen).length, total: entries.length };
}
