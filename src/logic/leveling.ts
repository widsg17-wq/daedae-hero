/**
 * 레벨링 곡선 (GDD 4.1 '레벨링 목표', T028)
 * - 전투 방의 적 출현 규칙(웨이브 간격·크기)을 순수 함수로 두고 Battle 씬과 시뮬레이터가 함께 쓴다.
 * - 경험치 요구량·적 경험치를 목표 표(1층 보스 직전 Lv11~14, 2층 23~27, 3층 33~37, 마왕전 37~42 — 2026-12-14 오너: 레벨업 너무 빠름)에 맞춘다.
 */
import { generateMap, generateFinalMap, NORMAL_FLOORS, type RoomType } from './map';
import { Rng } from './rng';
import enemyDesign from '../data/design/enemies.json';

/** 일반 전투 방 생존 시간(초) */
export const BATTLE_TIME = 40;
/** 정예 방 생존 시간(초) */
export const ELITE_TIME = 35;

export type CombatKind = 'battle' | 'elite' | 'boss';

/**
 * 방 진행도 0~1 (웨이브가 점점 거세짐). t = 방에 들어온 뒤 지난 시간(초).
 * 정예 방은 처음부터 조금 거센 상태(일반 전투 5초 지점), 보스 방은 보스에 집중하도록 고정 0.
 */
export function intensityAt(kind: CombatKind, t: number): number {
  if (kind === 'boss') return 0;
  const offset = kind === 'elite' ? BATTLE_TIME - ELITE_TIME : 0;
  return Math.min(1, Math.max(0, (t + offset) / BATTLE_TIME));
}

/** 다음 웨이브까지 간격(초). intensity = 방 진행도 0~1 */
export function waveInterval(kind: CombatKind, intensity: number): number {
  const base = kind === 'boss' ? 2.2 : kind === 'elite' ? 1.6 : 1.1;
  return base - Math.min(1, Math.max(0, intensity)) * 0.5;
}

/** 웨이브 하나의 적 수. col = 층 안에서 방 위치(0~19), floor = 층 (층마다 +1, 오너: 진행될수록 몹 수 증가) */
export function waveSize(kind: CombatKind, col: number, intensity: number, floor = 1): number {
  const n = 2 + Math.floor(col / 5) + (Math.max(1, floor) - 1) + Math.floor(Math.min(1, Math.max(0, intensity)) * 3) + (kind === 'elite' ? -1 : 0);
  return Math.max(1, n);
}

/**
 * 진행도별 적 강화 (오너 피드백 2026-12-12: 영웅이 너무 빨리 세져 몹이 금방 죽음)
 * p = 지나온 방 수 (층×20 + 방 위치). 체력·공격력이 진행에 따라 가속해서 오른다.
 * - 체력 배율: 1층 끝 ≈5.3배, 2층 끝 ≈13배, 3층 끝 ≈24배, 마왕성 ≈30배+
 * - 공격력 배율: 1층 끝 ≈2.4배, 2층 끝 ≈4.6배, 3층 끝 ≈7.3배
 */
/** 원본: 기획 저장소 data/ENEMIES.md '난이도' 표 */
export const DIFFICULTY = enemyDesign.difficulty as { hpLin: number; hpQuad: number; dmgLin: number; dmgQuad: number; eliteHp: number; eliteDmg: number; bossHp: number; lvHp: number; lvDmg: number; waveBase: number; waveGrow: number; waveHp: number };
export function progressIndex(floor: number, col: number): number {
  return (Math.max(1, floor) - 1) * 20 + Math.max(0, col) * (floor > NORMAL_FLOORS ? 4 : 1);
}
export function difficultyAt(floor: number, col: number, heroLevel = 1): { hp: number; dmg: number } {
  const p = progressIndex(floor, col);
  // 용사 레벨에 따라 몬스터도 강해진다 (오너 2026-12-14)
  const l = Math.max(0, heroLevel - 1);
  const lh = 1 + DIFFICULTY.lvHp * l;
  const ld = 1 + DIFFICULTY.lvDmg * l;
  return { hp: (1 + DIFFICULTY.hpLin * p + DIFFICULTY.hpQuad * p * p) * lh, dmg: (1 + DIFFICULTY.dmgLin * p + DIFFICULTY.dmgQuad * p * p) * ld };
}

/**
 * 웨이브 전투 (오너 2026-12-14): 일반 전투는 웨이브 단위. 지금 웨이브를 다 잡으면 다음 웨이브가 나온다.
 * 강할수록 제한 시간 안에 더 많은 웨이브를 깨서 성장을 당길 수 있다. wave = 0부터.
 */
export function clearWaveSize(wave: number, col: number, floor = 1): number {
  return Math.round(DIFFICULTY.waveBase + DIFFICULTY.waveGrow * wave + Math.floor(col / 4) + 2 * (Math.max(1, floor) - 1));
}
export function waveHpMult(wave: number): number {
  return 1 + DIFFICULTY.waveHp * wave;
}
/** 시뮬레이터 가정: 보통 실력이면 40초 안에 깨는 웨이브 수 */
export const EXPECTED_WAVES = 8;

/**
 * 층별 경험치 배수 (1층, 2층, 3층, 최종 구간).
 * 최종 구간은 정예 3방뿐이라 배수를 크게 둬서 마왕전 Lv75 안팎이 되게 한다.
 */
export const FLOOR_XP_MULT = [1, 4, 6, 14];

/** 적 1마리 경험치 = 기본 경험치 × 층 배수 (보스·정예 포함) */
export function enemyXp(baseXp: number, floor: number): number {
  const i = Math.min(Math.max(1, floor), FLOOR_XP_MULT.length) - 1;
  return baseXp * FLOOR_XP_MULT[i];
}

/**
 * 다음 레벨까지 필요한 경험치 (오너 2026-12-14: 레벨업이 너무 빠름 — 요구량이 선형이 아니라
 * '레벨마다 늘어나는 양'이 선형으로 커지게). 요구량 = 기본 + 증가×(L−1) + 가속×(L−1)²
 * → 레벨당 증가폭 = 증가 + 가속×(2L−1) 로 레벨에 비례해 커진다.
 * 레벨업마다 힘·민첩·지능 +1(2026-12-13)이 붙어 레벨당 성장이 커졌으므로 목표 레벨도 절반 안팎으로 낮춤.
 */
export const XP_CURVE = { base: 20, lin: 6, quad: 1.0 };
export function xpForNextLevel(level: number): number {
  const n = Math.max(1, level) - 1;
  return Math.round(XP_CURVE.base + XP_CURVE.lin * n + XP_CURVE.quad * n * n);
}

/** 레벨 1에서 출발해 누적 경험치 xp로 도달하는 레벨 */
export function levelForTotalXp(xp: number): number {
  let lv = 1;
  let left = xp;
  while (left >= xpForNextLevel(lv)) {
    left -= xpForNextLevel(lv);
    lv++;
  }
  return lv;
}

/** 레벨 lv에 도달하는 데 필요한 누적 경험치 */
export function totalXpForLevel(lv: number): number {
  let s = 0;
  for (let l = 1; l < lv; l++) s += xpForNextLevel(l);
  return s;
}

/** 보스 경험치 (데이터 값과 같게 유지 — 시뮬레이터용) */
export const BOSS_XP: Record<number, number> = { 1: 40, 2: 60, 3: 80, 4: 0 };
/** 정예(오거) 경험치 */
export const ELITE_XP = 8;
/** 보스전 평균 길이 가정(초) */
export const BOSS_FIGHT_TIME = 60;

export interface SimOptions {
  /** 처치율 — 출현한 적 중 방이 끝나기 전에 처치하는 비율 (방 끝에 남은 적은 경험치 없음) */
  killRate?: number;
  /** 경로 선택: 'random' 무작위, 'combat' 전투 방 우선 */
  path?: 'random' | 'combat';
  /** 일반 적 평균 기본 경험치 (층별 출현표에서 드문 큰 적 포함한 평균) */
  avgBaseXp?: number;
}

/** 방 하나에서 출현하는 일반 적 수 기댓값 (웨이브 규칙을 시간 순으로 따라감) */
export function roomSpawns(kind: CombatKind, col: number, floor = 1): number {
  // 일반 전투: 웨이브 방식 — 보통 실력 기준 EXPECTED_WAVES개 (오너 2026-12-14)
  if (kind === 'battle') {
    let n = 0;
    for (let w = 0; w < EXPECTED_WAVES; w++) n += clearWaveSize(w, col, floor);
    return n;
  }
  const total = kind === 'boss' ? BOSS_FIGHT_TIME : ELITE_TIME;
  let t = 0.5; // 첫 웨이브
  let n = 0;
  while (t < total) {
    const intensity = intensityAt(kind, t);
    n += waveSize(kind, col, intensity, floor);
    t += waveInterval(kind, intensity);
  }
  return n;
}

/** 방 하나의 경험치 기댓값 */
export function roomXp(kind: CombatKind, floor: number, col: number, opts: SimOptions = {}): number {
  const killRate = opts.killRate ?? 0.7;
  const base = opts.avgBaseXp ?? 1.05;
  let xp = roomSpawns(kind, col, floor) * killRate * enemyXp(base, floor);
  if (kind === 'elite') xp += enemyXp(ELITE_XP, floor) * (col >= 12 || floor > NORMAL_FLOORS ? 2 : 1);
  if (kind === 'boss') xp += enemyXp(BOSS_XP[Math.min(floor, NORMAL_FLOORS + 1)] ?? 0, floor);
  return xp;
}

export interface SimPoint {
  /** 지나온 방 수 (보스 제외) */
  rooms: number;
  floor: number;
  /** 보스 직전 레벨 */
  levelBeforeBoss: number;
  combatRooms: number;
}

/** 한 판 시뮬레이션: 층마다 지도를 만들어 경로를 고르고, 보스 직전 레벨을 기록 */
export function simulateRun(seed: number, opts: SimOptions = {}): { points: SimPoint[]; levels: number[] } {
  const rng = new Rng(seed);
  let xp = 0;
  let rooms = 0;
  let combat = 0;
  const points: SimPoint[] = [];
  const levels: number[] = [];
  for (let floor = 1; floor <= NORMAL_FLOORS + 1; floor++) {
    const map = floor > NORMAL_FLOORS ? generateFinalMap(rng.int(1, 1e9)) : generateMap(rng.int(1, 1e9), floor);
    let cur = map.columns[0].map((id) => map.nodes[id]);
    for (;;) {
      const pick =
        opts.path === 'combat'
          ? (cur.find((n) => n.type === 'battle' || n.type === 'elite') ?? cur[0])
          : cur[rng.int(0, cur.length - 1)];
      const type: RoomType = pick.type;
      if (type === 'boss') {
        points.push({ rooms, floor, levelBeforeBoss: levelForTotalXp(xp), combatRooms: combat });
        xp += roomXp('boss', floor, pick.col, opts);
        break;
      }
      if (type === 'battle' || type === 'elite') {
        xp += roomXp(type, floor, pick.col, opts);
        combat++;
      }
      rooms++;
      levels.push(levelForTotalXp(xp));
      cur = pick.next.map((id) => map.nodes[id]);
      if (cur.length === 0) break;
    }
  }
  return { points, levels };
}

/** 여러 판 평균 — 층별 보스 직전 평균 레벨 */
export function averageBossLevels(runs: number, opts: SimOptions = {}, seed0 = 1): number[] {
  const sums: number[] = [];
  for (let i = 0; i < runs; i++) {
    const { points } = simulateRun(seed0 + i * 7919, opts);
    points.forEach((p, k) => (sums[k] = (sums[k] ?? 0) + p.levelBeforeBoss));
  }
  return sums.map((s) => s / runs);
}
