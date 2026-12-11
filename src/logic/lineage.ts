import { ITEM_BY_ID, type Slot } from '../data/items';
import { TRAIT_BY_ID, UPGRADE_BY_ID } from '../data/traits';
import { generateMap, type FloorMap } from './map';
import type { Augment } from '../data/skills';
import { Rng } from './rng';
import { addStats, castSpeedFor, cooldownSpeedFor, evasionFor, maxHpFor, moveSpeedFor, STAT_KEYS, type Stats } from './stats';
import type { SkillLevels } from './skills';

export const SAVE_VERSION = 2;

export type Gender = 'm' | 'f';
export type GenderPref = 'random' | Gender;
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
  /** 출발 연출에서 배웅하는 아이의 성별 = 다음 세대 용사 성별 (GDD 2.1) */
  nextHeirGender: Gender | null;
}

export interface Hero {
  name: string;
  gender: Gender;
  generation: number;
  base: Stats;
  level: number;
  xp: number;
  hp: number;
  skills: SkillLevels;
  /** 장착 중인 스킬 (패시브 제외) */
  equipped: string[];
  /** 스킬별 추가 업그레이드 */
  augments: Record<string, Augment[]>;
  equipment: Partial<Record<Slot, string>>;
  /** 가방 (장착하지 않은 장비) */
  bag?: string[];
  /** 이번 세대가 물려받은 가보 아이템 id — 장착한 채 사망하면 소실 위험 */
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
  /** 마지막 추가 업그레이드 이후 레벨업 수 */
  augmentSince: number;
  /** 시작 스킬을 골랐는지 */
  starterChosen: boolean;
}

const GIVEN_M = ['철수', '돌쇠', '길동', '복남', '몽룡', '덕배', '만수', '칠복', '갑돌', '귀동', '만복', '용팔'];
const GIVEN_F = ['영희', '말순', '춘향', '순자', '옥분', '을순', '귀남', '점순', '복순', '향단', '분이', '꽃님'];

export function newLegacy(familyName = '용씨'): Legacy {
  return { version: SAVE_VERSION, familyName, generation: 1, souls: 0, upgrades: {}, vault: [], traits: [], graves: [], pendingHeirloom: null, seedCounter: 1, nextHeirGender: null };
}

export function heroName(legacy: Legacy, rng: Rng, gender: Gender = 'm'): string {
  const sur = legacy.familyName.replace(/씨$|가문$/, '') || '용';
  return `${sur}${rng.pick(gender === 'm' ? GIVEN_M : GIVEN_F)}`;
}

export function rollGender(rng: Rng, pref: GenderPref): Gender {
  return pref === 'random' ? (rng.chance(0.5) ? 'm' : 'f') : pref;
}

export const opposite = (g: Gender): Gender => (g === 'm' ? 'f' : 'm');

/** 새 세대 용사 생성. 성별은 지난 출발 때 배웅한 아이(nextHeirGender) → 없으면 설정/랜덤 */
export function createHeir(legacy: Legacy, rng: Rng, pref: GenderPref = 'random'): Hero {
  const training = legacy.upgrades.training ?? 0;
  const base: Stats = { str: 5, dex: 5, int: 5 };
  // 자손마다 조금씩 다른 재능
  base[rng.pick(STAT_KEYS)] += 3;
  for (const k of STAT_KEYS) base[k] += training * 2;
  const gender: Gender = pref !== 'random' ? pref : (legacy.nextHeirGender ?? rollGender(rng, 'random'));
  const equipment: Partial<Record<Slot, string>> = { weapon: 'rusty_sword' };
  let heirloomEquipped: string | null = null;
  if (legacy.pendingHeirloom && ITEM_BY_ID[legacy.pendingHeirloom]) {
    equipment[ITEM_BY_ID[legacy.pendingHeirloom].slot] = legacy.pendingHeirloom;
    heirloomEquipped = legacy.pendingHeirloom;
  }
  const hero: Hero = { name: heroName(legacy, rng, gender), gender, generation: legacy.generation, base, level: 1, xp: 0, hp: 0, skills: {}, equipped: [], augments: {}, equipment, bag: [], heirloomEquipped };
  hero.hp = deriveHero(hero, legacy).maxHp;
  return hero;
}

export function newRun(legacy: Legacy, seed: number, pref: GenderPref = 'random'): Run {
  const rng = new Rng(seed);
  const hero = createHeir(legacy, rng, pref);
  // 이번 출발에서 배웅하는 아이 = 다음 세대 용사
  legacy.nextHeirGender = rollGender(rng, pref);
  return { hero, floor: 1, map: generateMap(seed ^ 0x9e3779b9, 1), currentNode: null, gold: 0, soulsThisRun: 0, roomsCleared: 0, augmentSince: 0, starterChosen: false };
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
  evasion: number;
  castSpeed: number;
  cdSpeed: number;
  roomHeal: number;
  roomHealPct: number;
}

/** 장비·축복·저주·업그레이드·패시브를 합친 최종 수치 */
export function deriveHero(hero: Hero, legacy: Legacy): Derived {
  let stats = { ...hero.base };
  let armor = 0;
  let hpFlat = (legacy.upgrades.bloodline ?? 0) * 10;
  let roomHeal = 0;
  let roomHealPct = 0;
  for (const id of Object.values(hero.equipment)) {
    const it = id ? ITEM_BY_ID[id] : undefined;
    if (!it) continue;
    stats = addStats(stats, it.stats);
    armor += it.armor ?? 0;
    hpFlat += it.maxHp ?? 0;
    roomHeal += it.roomHeal ?? 0;
    roomHealPct += it.roomHealPct ?? 0;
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
    evasion: evasionFor(stats),
    castSpeed: castSpeedFor(stats),
    cdSpeed: cooldownSpeedFor(stats),
    roomHeal,
    roomHealPct,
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
export function resolveDeath(legacy: Legacy, run: Run, cause: string, rng: Rng, victory = false): DeathOutcome {
  const hero = run.hero;
  legacy.souls += run.soulsThisRun;
  legacy.graves.push({ name: hero.name, generation: hero.generation, floor: run.floor, level: hero.level, cause });
  let heirloomLost: string | null = null;
  const wearing = Object.values(hero.equipment);
  if (!victory && hero.heirloomEquipped && wearing.includes(hero.heirloomEquipped) && rng.chance(heirloomLossChance(legacy))) {
    heirloomLost = hero.heirloomEquipped;
    for (const s of Object.keys(hero.equipment) as Slot[]) if (hero.equipment[s] === heirloomLost) delete hero.equipment[s];
  }
  const bequeathable = [...Object.values(hero.equipment), ...(hero.bag ?? [])].filter((x): x is string => !!x && !!ITEM_BY_ID[x]);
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

export const BAG_SIZE = 8;

/** 장착. 원래 끼고 있던 것은 가방으로 (가방에서 꺼낸 경우 그 자리는 비움) */
export function equipItem(hero: Hero, itemId: string): string | undefined {
  const def = ITEM_BY_ID[itemId];
  if (!def) return undefined;
  hero.bag = hero.bag ?? [];
  const idx = hero.bag.indexOf(itemId);
  if (idx >= 0) hero.bag.splice(idx, 1);
  const prev = hero.equipment[def.slot];
  hero.equipment[def.slot] = itemId;
  if (prev) hero.bag.push(prev);
  return prev;
}

export function unequipItem(hero: Hero, slot: Slot): boolean {
  const it = hero.equipment[slot];
  hero.bag = hero.bag ?? [];
  if (!it || hero.bag.length >= BAG_SIZE) return false;
  delete hero.equipment[slot];
  hero.bag.push(it);
  return true;
}

export function addToBag(hero: Hero, itemId: string): boolean {
  hero.bag = hero.bag ?? [];
  if (hero.bag.length >= BAG_SIZE) return false;
  hero.bag.push(itemId);
  return true;
}

export function discardItem(hero: Hero, itemId: string): void {
  hero.bag = (hero.bag ?? []).filter((x, i, a) => !(x === itemId && a.indexOf(itemId) === i));
}

/** 방 클리어 시 아이템 회복 (GDD 4.0 — 자동 회복은 없음). 회복량 반환 */
export function applyRoomClearHeal(hero: Hero, d: Derived): number {
  const amount = d.roomHeal + d.maxHp * d.roomHealPct;
  if (amount <= 0) return 0;
  const before = hero.hp;
  hero.hp = Math.min(d.maxHp, hero.hp + amount);
  return Math.round(hero.hp - before);
}
