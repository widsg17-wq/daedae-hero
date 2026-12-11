import { ITEM_BY_ID, type Slot } from '../data/items';
import { TRAIT_BY_ID, UPGRADE_BY_ID } from '../data/traits';
import { generateMap, type FloorMap } from './map';
import { Rng } from './rng';
import { addStats, maxHpFor, moveSpeedFor, STAT_KEYS, type Stats } from './stats';
import type { SkillLevels } from './skills';

export const SAVE_VERSION = 1;
export const BASE_HEIRLOOM_LOSS = 0.4;

export interface Grave {
  name: string;
  generation: number;
  floor: number;
  level: number;
  cause: string;
}

export interface Legacy {
  version: number;
  familyName: string;
  generation: number;
  souls: number;
  upgrades: Record<string, number>;
  /** 보관 중인 가보 (아이템 id) */
  vault: string[];
  /** 계승되는 저주·축복 id */
  traits: string[];
  graves: Grave[];
  /** 다음 세대가 바로 장착할 가보 */
  pendingHeirloom: string | null;
  seedCounter: number;
}

export interface Hero {
  name: string;
  generation: number;
  base: Stats;
  level: number;
  xp: number;
  hp: number;
  skills: SkillLevels;
  equipment: Partial<Record<Slot, string>>;
  /** 장착 중인 가보 아이템 id (사망 시 소실 위험) */
  heirloomEquipped: string | null;
}

export interface Run {
  hero: Hero;
  floor: number;
  map: FloorMap;
  currentNode: string | null;
  gold: number;
  soulsThisRun: number;
  roomsCleared: number;
}

const GIVEN = ['철수', '영희', '돌쇠', '말순', '길동', '복남', '춘향', '몽룡', '덕배', '순자', '만수', '옥분', '칠복', '귀남', '갑돌', '을순'];

export function newLegacy(familyName = '용씨'): Legacy {
  return { version: SAVE_VERSION, familyName, generation: 1, souls: 0, upgrades: {}, vault: [], traits: [], graves: [], pendingHeirloom: null, seedCounter: 1 };
}

export function heroName(legacy: Legacy, rng: Rng): string {
  const sur = legacy.familyName.replace(/씨$|가문$/, '') || '용';
  return `${sur}${rng.pick(GIVEN)}`;
}

/** 새 세대 용사 생성 */
export function createHeir(legacy: Legacy, rng: Rng): Hero {
  const training = legacy.upgrades.training ?? 0;
  const base: Stats = { str: 4, dex: 3, int: 3, fai: 3, vit: 4 };
  // 자손마다 조금씩 다른 재능
  const gifted = rng.pick(STAT_KEYS);
  base[gifted] += 2;
  for (const k of STAT_KEYS) base[k] += training;
  const equipment: Partial<Record<Slot, string>> = { weapon: 'rusty_sword' };
  let heirloomEquipped: string | null = null;
  if (legacy.pendingHeirloom && ITEM_BY_ID[legacy.pendingHeirloom]) {
    equipment[ITEM_BY_ID[legacy.pendingHeirloom].slot] = legacy.pendingHeirloom;
    heirloomEquipped = legacy.pendingHeirloom;
  }
  const hero: Hero = { name: heroName(legacy, rng), generation: legacy.generation, base, level: 1, xp: 0, hp: 0, skills: { slash: 1 }, equipment, heirloomEquipped };
  hero.hp = deriveHero(hero, legacy).maxHp;
  return hero;
}

export function newRun(legacy: Legacy, seed: number): Run {
  const rng = new Rng(seed);
  const hero = createHeir(legacy, rng);
  return { hero, floor: 1, map: generateMap(seed ^ 0x9e3779b9, 1), currentNode: null, gold: 0, soulsThisRun: 0, roomsCleared: 0 };
}

export interface Derived {
  stats: Stats;
  maxHp: number;
  speed: number;
  armor: number;
  goldMult: number;
  soulMult: number;
  enemyHpMult: number;
  damageMult: number;
  sight: number;
  magnet: number;
}

/** 장비·축복·저주·업그레이드·패시브를 합친 최종 수치 */
export function deriveHero(hero: Hero, legacy: Legacy): Derived {
  let stats = { ...hero.base };
  let armor = 0;
  let hpFlat = (legacy.upgrades.bloodline ?? 0) * 8;
  for (const id of Object.values(hero.equipment)) {
    const it = id ? ITEM_BY_ID[id] : undefined;
    if (!it) continue;
    stats = addStats(stats, it.stats);
    armor += it.armor ?? 0;
    hpFlat += it.maxHp ?? 0;
  }
  let hpMult = 1, speedMult = 1, goldMult = 1, soulMult = 1, enemyHpMult = 1, damageMult = 1, sight = 3;
  for (const tid of legacy.traits) {
    const t = TRAIT_BY_ID[tid];
    if (!t) continue;
    hpMult *= t.maxHpMult ?? 1;
    speedMult *= t.speedMult ?? 1;
    goldMult *= t.goldMult ?? 1;
    soulMult *= t.soulMult ?? 1;
    enemyHpMult *= t.enemyHpMult ?? 1;
    damageMult *= t.damageMult ?? 1;
    sight += t.sightDelta ?? 0;
  }
  speedMult *= 1 + 0.1 * (hero.skills.gale ?? 0);
  armor += 0.06 * (hero.skills.iron ?? 0);
  return {
    stats,
    maxHp: maxHpFor(stats, hpFlat, hpMult),
    speed: moveSpeedFor(stats, speedMult),
    armor,
    goldMult,
    soulMult,
    enemyHpMult,
    damageMult,
    sight: Math.max(1, sight),
    magnet: 40 * (1 + 0.4 * (hero.skills.magnet ?? 0)),
  };
}

export function heirloomLossChance(legacy: Legacy): number {
  return Math.max(0.05, BASE_HEIRLOOM_LOSS - 0.08 * (legacy.upgrades.dwarf_contract ?? 0));
}

export interface DeathOutcome {
  /** 장착 가보가 소실되었는지 */
  heirloomLost: string | null;
  /** 물려줄 수 있는 아이템 id 목록 */
  bequeathable: string[];
}

/** 사망 처리: 영혼 정산, 묘비 추가, 장착 가보 소실 판정 */
export function resolveDeath(legacy: Legacy, run: Run, cause: string, rng: Rng): DeathOutcome {
  const hero = run.hero;
  legacy.souls += run.soulsThisRun;
  legacy.graves.push({ name: hero.name, generation: hero.generation, floor: run.floor, level: hero.level, cause });
  let heirloomLost: string | null = null;
  if (hero.heirloomEquipped && rng.chance(heirloomLossChance(legacy))) {
    heirloomLost = hero.heirloomEquipped;
    for (const s of Object.keys(hero.equipment) as Slot[]) if (hero.equipment[s] === heirloomLost) delete hero.equipment[s];
  }
  const bequeathable = Object.values(hero.equipment).filter((x): x is string => !!x && !!ITEM_BY_ID[x]);
  return { heirloomLost, bequeathable };
}

/** 계승 결정: 아이템 하나를 보관 또는 다음 세대 장착 */
export function bequeath(legacy: Legacy, itemId: string | null, mode: 'vault' | 'equip'): void {
  legacy.pendingHeirloom = null;
  if (!itemId) return;
  if (mode === 'vault') legacy.vault.push(itemId);
  else legacy.pendingHeirloom = itemId;
}

export function nextGeneration(legacy: Legacy): void {
  legacy.generation += 1;
}

export function buyUpgrade(legacy: Legacy, id: string): boolean {
  const def = UPGRADE_BY_ID[id];
  if (!def) return false;
  const lv = legacy.upgrades[id] ?? 0;
  if (lv >= def.maxLevel) return false;
  const cost = def.cost(lv);
  if (legacy.souls < cost) return false;
  legacy.souls -= cost;
  legacy.upgrades[id] = lv + 1;
  return true;
}

/** 축복/저주 추가 (중복이면 무시) */
export function addTrait(legacy: Legacy, id: string): void {
  if (TRAIT_BY_ID[id] && !legacy.traits.includes(id)) legacy.traits.push(id);
}

export function equipItem(hero: Hero, itemId: string): string | undefined {
  const def = ITEM_BY_ID[itemId];
  if (!def) return undefined;
  const prev = hero.equipment[def.slot];
  hero.equipment[def.slot] = itemId;
  if (prev && prev === hero.heirloomEquipped) hero.heirloomEquipped = null;
  return prev;
}
