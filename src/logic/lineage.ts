import type { EquipSlot, Item, ItemEffect } from '../data/equipment';
import { BAG_SIZE, effectSum, equipInto, equipmentTotals, equippedItems, starterWeapon, type Equipment } from './equipment';
import { MAX_TRAIT_LV, TRAIT_BY_ID, traitMult, UPGRADE_BY_ID } from '../data/traits';
import { generateMap, type FloorMap } from './map';
import type { Augment } from '../data/skills';
import { Rng } from './rng';
import { castSpeedFor, cooldownSpeedFor, evasionFor, maxHpFor, moveSpeedFor, STAT_KEYS, type Stats } from './stats';
import type { SkillLevels } from './skills';

export const SAVE_VERSION = 5;
/** 가보함에서 한 번에 들고 갈 수 있는 수 [제안] */
export const VAULT_CARRY = 2;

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
  vault: Item[];
  /** 계승되는 저주·축복 id */
  traits: string[];
  /** 저주·축복 강화 단계 (없으면 1) */
  traitLv?: Record<string, number>;
  graves: Grave[];
  /** 다음 세대가 바로 장착할 가보 */
  pendingHeirloom: Item | null;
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
  equipment: Equipment;
  /** 가방 (장착하지 않은 장비) */
  bag?: Item[];
  /** 이번 세대가 물려받은 가보 아이템 id — 장착한 채 사망하면 소실 위험 */
  /** 물려받은 가보의 uid */
  heirloomEquipped: string | null;
  /** 출발 전 가보함에서 꺼내 온 가보 uid — 사망 시 소실 위험, 살아남으면 가보함으로 돌아감 */
  heirlooms?: string[];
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
  /** 출발 전 가보함을 확인했는지 */
  vaultChecked?: boolean;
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
  const equipment: Equipment = { weapon1: starterWeapon(rng) };
  let heirloomEquipped: string | null = null;
  if (legacy.pendingHeirloom) {
    equipInto(equipment, legacy.pendingHeirloom);
    heirloomEquipped = legacy.pendingHeirloom.uid;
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
  /** 방어력: 받는 피해를 한 대당 절대치로 감소 (장비) */
  def: number;
  /** 피해 감소 곱연산 결과: 받는 피해 배율 (장비) */
  takenMult: number;
  /** 공격력: 스킬 피해 계산에서 주스탯에 더해짐 (장비) */
  atk: number;
  goldMult: number;
  soulMult: number;
  enemyHpMult: number;
  damageMult: number;
  sight: number;
  evasion: number;
  castSpeed: number;
  cdSpeed: number;
  /** 장비 고유 효과 */
  effects: ItemEffect[];
}

/** 장비·축복·저주·업그레이드·패시브를 합친 최종 수치 */
export function deriveHero(hero: Hero, legacy: Legacy): Derived {
  // 장비는 힘·민첩·지능을 직접 주지 않는다 — 세부 능력치만 (오너)
  const stats = { ...hero.base };
  const tot = equipmentTotals(hero.equipment);
  const hpFlat = (legacy.upgrades.bloodline ?? 0) * 10 + tot.hp;
  let hpMult = 1, speedMult = 1, goldMult = 1, soulMult = 1, enemyHpMult = 1, damageMult = 1, sight = 3;
  for (const tid of legacy.traits) {
    const t = TRAIT_BY_ID[tid];
    if (!t) continue;
    const lv = traitLevel(legacy, tid);
    hpMult *= traitMult(t, 'maxHpMult', lv);
    speedMult *= traitMult(t, 'speedMult', lv);
    goldMult *= traitMult(t, 'goldMult', lv);
    soulMult *= traitMult(t, 'soulMult', lv);
    enemyHpMult *= traitMult(t, 'enemyHpMult', lv);
    damageMult *= traitMult(t, 'damageMult', lv);
    sight += (t.sightDelta ?? 0) * lv;
  }
  return {
    stats,
    maxHp: maxHpFor(stats, hpFlat, hpMult),
    speed: moveSpeedFor(stats, speedMult) * (1 + tot.moveSpd),
    def: tot.def,
    takenMult: tot.dmgRedKeep,
    atk: tot.atk,
    goldMult,
    soulMult,
    enemyHpMult,
    damageMult: damageMult * tot.dmgMult,
    sight: Math.max(1, sight),
    evasion: Math.min(0.75, 1 - (1 - evasionFor(stats)) * tot.evadeKeep),
    castSpeed: castSpeedFor(stats) / tot.castKeep,
    cdSpeed: cooldownSpeedFor(stats) / tot.cdrKeep,
    effects: tot.effects,
  };
}

export function heirloomLossChance(legacy: Legacy): number {
  return Math.max(0.05, BASE_HEIRLOOM_LOSS - 0.08 * (legacy.upgrades.dwarf_contract ?? 0));
}

export interface DeathOutcome {
  /** 장착 가보가 소실되었는지 */
  heirloomLost: Item | null;
  /** 가보함에서 꺼내 온 가보 중 소실된 것 (heirloomLost 포함) */
  heirloomsLost: Item[];
  /** 살아남아 가보함으로 돌아간 가보 */
  heirloomsReturned: Item[];
  /** 자식에게 넘어갈 장비 — 장착+가방 중 랜덤 1개 (GDD 6.2, 오너) */
  inherited: Item | null;
}

/** 사망 처리: 영혼 정산, 묘비 추가, 장착 가보 소실 판정, 계승 장비 랜덤 선택 */
export function resolveDeath(legacy: Legacy, run: Run, cause: string, rng: Rng, victory = false): DeathOutcome {
  const hero = run.hero;
  legacy.souls += run.soulsThisRun;
  legacy.graves.push({ name: hero.name, generation: hero.generation, floor: run.floor, level: hero.level, cause });
  let heirloomLost: Item | null = null;
  const heirloomsLost: Item[] = [];
  const heirloomsReturned: Item[] = [];
  const remove = (it: Item) => {
    for (const s of Object.keys(hero.equipment) as EquipSlot[]) if (hero.equipment[s]?.uid === it.uid) delete hero.equipment[s];
    hero.bag = (hero.bag ?? []).filter((x) => x.uid !== it.uid);
  };
  // 물려받아 장착한 가보 (계승 화면에서 '장착' 선택)
  const worn = equippedItems(hero.equipment);
  const heir = worn.find((it) => it.uid === hero.heirloomEquipped);
  if (!victory && heir && rng.chance(heirloomLossChance(legacy))) {
    heirloomLost = heir;
    heirloomsLost.push(heir);
    remove(heir);
  }
  // 가보함에서 꺼내 온 가보: 소실 판정, 살아남으면 드워프가 가보함으로 되돌린다
  const carried = new Set(hero.heirlooms ?? []);
  for (const it of [...equippedItems(hero.equipment), ...(hero.bag ?? [])]) {
    if (!carried.has(it.uid)) continue;
    remove(it);
    if (!victory && rng.chance(heirloomLossChance(legacy))) heirloomsLost.push(it);
    else {
      legacy.vault.push(it);
      heirloomsReturned.push(it);
    }
  }
  const all = [...equippedItems(hero.equipment), ...(hero.bag ?? [])];
  return { heirloomLost, heirloomsLost, heirloomsReturned, inherited: all.length ? rng.pick(all) : null };
}

/** 계승 결정: 아이템 하나를 보관 또는 다음 세대 장착 */
export function bequeath(legacy: Legacy, item: Item | null, mode: 'vault' | 'equip'): void {
  legacy.pendingHeirloom = null;
  if (!item) return;
  if (mode === 'vault') legacy.vault.push(item);
  else legacy.pendingHeirloom = item;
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

export function traitLevel(legacy: Legacy, id: string): number {
  return legacy.traits.includes(id) ? (legacy.traitLv?.[id] ?? 1) : 0;
}

/** 저주·축복 제거 */
export function removeTrait(legacy: Legacy, id: string): void {
  legacy.traits = legacy.traits.filter((t) => t !== id);
  if (legacy.traitLv) delete legacy.traitLv[id];
}

/** 저주·축복 강화 (최대 단계면 false) */
export function upgradeTrait(legacy: Legacy, id: string): boolean {
  const lv = traitLevel(legacy, id);
  if (lv <= 0 || lv >= MAX_TRAIT_LV) return false;
  (legacy.traitLv ??= {})[id] = lv + 1;
  return true;
}

/** 가보함에서 꺼내 이번 용사가 들고 간다 (바로 장착, 원래 장비는 가방으로) */
export function takeFromVault(legacy: Legacy, hero: Hero, uid: string): boolean {
  const it = legacy.vault.find((x) => x.uid === uid);
  if (!it || (hero.heirlooms ?? []).length >= VAULT_CARRY) return false;
  legacy.vault = legacy.vault.filter((x) => x.uid !== uid);
  (hero.heirlooms ??= []).push(uid);
  // 가보는 바로 장착 (원래 장비는 가방으로)
  equipItem(hero, it);
  return true;
}

/** 가보함으로 되돌린다 (출발 전에만) */
export function returnToVault(legacy: Legacy, hero: Hero, uid: string): boolean {
  if (!(hero.heirlooms ?? []).includes(uid)) return false;
  const it = [...equippedItems(hero.equipment), ...(hero.bag ?? [])].find((x) => x.uid === uid);
  if (!it) return false;
  for (const s of Object.keys(hero.equipment) as EquipSlot[]) if (hero.equipment[s]?.uid === uid) delete hero.equipment[s];
  hero.bag = (hero.bag ?? []).filter((x) => x.uid !== uid);
  hero.heirlooms = hero.heirlooms!.filter((x) => x !== uid);
  legacy.vault.push(it);
  return true;
}

export { BAG_SIZE };

/** 장착. 원래 끼고 있던 것은 가방으로 (가방에서 꺼낸 경우 그 자리는 빠짐) */
export function equipItem(hero: Hero, item: Item, target?: EquipSlot): Item[] {
  hero.bag = (hero.bag ?? []).filter((x) => x.uid !== item.uid);
  const out = equipInto(hero.equipment, item, target);
  hero.bag.push(...out);
  return out;
}

export function unequipItem(hero: Hero, slot: EquipSlot): boolean {
  const it = hero.equipment[slot];
  hero.bag = hero.bag ?? [];
  if (!it || hero.bag.length >= BAG_SIZE) return false;
  delete hero.equipment[slot];
  hero.bag.push(it);
  return true;
}

export function addToBag(hero: Hero, item: Item): boolean {
  hero.bag = hero.bag ?? [];
  if (hero.bag.length >= BAG_SIZE) return false;
  hero.bag.push(item);
  return true;
}

export function discardItem(hero: Hero, uid: string): void {
  hero.bag = (hero.bag ?? []).filter((x) => x.uid !== uid);
}

/** 방 클리어 시 아이템 회복 (GDD 4.0 — 자동 회복은 없음). 회복량 반환 */
export function applyRoomClearHeal(hero: Hero, d: Derived): number {
  const amount = d.maxHp * effectSum(d.effects, 'clearHeal');
  if (amount <= 0) return 0;
  const before = hero.hp;
  hero.hp = Math.min(d.maxHp, hero.hp + amount);
  return Math.round(hero.hp - before);
}
