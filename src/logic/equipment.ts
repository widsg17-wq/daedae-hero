import { BASE_BY_ID, BOSS_RARITY_WEIGHTS, EFFECT_POOL, EQUIP_SLOTS, ITEM_BASES, RARITIES, RARITY_INFO, type EquipSlot, type Item, type ItemBase, type ItemCategory, type ItemEffect, type Rarity } from '../data/equipment';
import type { Rng } from './rng';
import { STAT_KEYS, type StatKey, type Stats } from './stats';

export const BAG_SIZE = 8;
export type Equipment = Partial<Record<EquipSlot, Item>>;

let uidCounter = 0;
const newUid = (rng: Rng) => `i${Date.now().toString(36)}${(uidCounter++).toString(36)}${Math.floor(rng.next() * 1e6).toString(36)}`;

/** 희귀도 굴림: 일반50/희귀30/에픽15/전설5, 보스는 에픽75/전설25 (오너) */
export function rollRarity(rng: Rng, boss = false): Rarity {
  if (boss) return rng.weighted(RARITIES, (r) => BOSS_RARITY_WEIGHTS[r] ?? 0);
  return rng.weighted(RARITIES, (r) => RARITY_INFO[r].weight);
}

/** 장비 생성. 스탯 총량 = (3 + 2.5×(층-1)) × 희귀도 배율 */
export function generateItem(rng: Rng, floor: number, rarity: Rarity = rollRarity(rng), opts: { baseId?: string; category?: ItemCategory } = {}): Item {
  const pool = ITEM_BASES.filter((b) => b.id !== 'rusty_sword' && (!opts.category || b.category === opts.category));
  const base: ItemBase = (opts.baseId && BASE_BY_ID[opts.baseId]) || rng.pick(pool);
  const mult = RARITY_INFO[rarity].mult;
  const f = Math.max(1, floor);
  const budget = (3 + 2.5 * (f - 1)) * mult * (0.9 + rng.next() * 0.2);
  const stats: Partial<Stats> = {};
  for (const [k, w] of Object.entries(base.statWeights) as [StatKey, number][]) stats[k] = Math.max(1, Math.round(budget * w));
  const armor = base.armor ? Math.round(base.armor * mult * (1 + 0.3 * (f - 1)) * 1000) / 1000 : 0;
  const maxHp = base.hp ? Math.round(base.hp * mult * (1 + 0.5 * (f - 1))) : 0;
  const effects: ItemEffect[] = [];
  let title: string | undefined;
  const n = RARITY_INFO[rarity].effects;
  if (n > 0) {
    const strength = rarity === 'legendary' ? 1.3 : 1;
    const choices = rng.shuffle([...EFFECT_POOL]).slice(0, n);
    const family = (Object.keys(base.statWeights)[0] as StatKey) ?? rng.pick(STAT_KEYS);
    for (const c of choices) effects.push(c.make(family, strength * (1 + 0.2 * (f - 1))));
    title = choices[0].title;
  }
  return { uid: newUid(rng), base: base.id, rarity, floor: f, stats, armor, maxHp, effects, title };
}

/** 시작 장비: 일반 녹슨 검 */
export function starterWeapon(rng: Rng): Item {
  return { uid: newUid(rng), base: 'rusty_sword', rarity: 'common', floor: 1, stats: { str: 2 }, armor: 0, maxHp: 0, effects: [] };
}

/** 상점 가격: 희귀도 하나 오를 때마다 2배 (오너). 기준가는 조정 예정 */
export function itemPrice(it: Item): number {
  const tier = RARITIES.indexOf(it.rarity);
  return Math.round(30 * Math.pow(2, tier) * (1 + 0.5 * (it.floor - 1)));
}

export const categoryOf = (it: Item): ItemCategory => BASE_BY_ID[it.base]?.category ?? 'ring';
export const isTwoHanded = (it?: Item): boolean => !!it && categoryOf(it) === 'weapon2h';

/**
 * 장착. 밀려난 장비 목록을 반환 (가방으로 보내는 건 호출 측).
 * - 양손 무기: 무기 1·2 모두 비우고 무기 1에
 * - 한손 무기: 지정 칸 → 빈 칸 → 무기 1 교체 순. 양손 무기를 들고 있으면 그것을 뺀다
 */
export function equipInto(eq: Equipment, it: Item, target?: EquipSlot): Item[] {
  const cat = categoryOf(it);
  const out: Item[] = [];
  const take = (s: EquipSlot) => {
    const cur = eq[s];
    if (cur) out.push(cur);
    delete eq[s];
  };
  if (cat === 'weapon2h') {
    take('weapon1');
    take('weapon2');
    eq.weapon1 = it;
    return out;
  }
  if (cat === 'weapon1h') {
    if (isTwoHanded(eq.weapon1)) take('weapon1');
    let slot: EquipSlot = target === 'weapon1' || target === 'weapon2' ? target : !eq.weapon1 ? 'weapon1' : !eq.weapon2 ? 'weapon2' : 'weapon1';
    if (slot === 'weapon2' && isTwoHanded(eq.weapon1)) slot = 'weapon1';
    take(slot);
    eq[slot] = it;
    return out;
  }
  const slot = cat as EquipSlot;
  take(slot);
  eq[slot] = it;
  return out;
}

export function equippedItems(eq: Equipment): Item[] {
  return EQUIP_SLOTS.map((s) => eq[s]).filter((x): x is Item => !!x);
}

export interface EquipTotals {
  stats: Stats;
  armor: number;
  maxHp: number;
  effects: ItemEffect[];
}

export function equipmentTotals(eq: Equipment): EquipTotals {
  const stats: Stats = { str: 0, dex: 0, int: 0 };
  let armor = 0;
  let maxHp = 0;
  const effects: ItemEffect[] = [];
  for (const it of equippedItems(eq)) {
    for (const k of STAT_KEYS) stats[k] += it.stats[k] ?? 0;
    armor += it.armor;
    maxHp += it.maxHp;
    effects.push(...it.effects);
  }
  return { stats, armor, maxHp, effects };
}

/** 효과 수치 합산 (같은 효과 여러 개면 더함) */
export function effectSum(effects: ItemEffect[], id: ItemEffect['id']): number {
  return effects.filter((e) => e.id === id).reduce((s, e) => s + e.value, 0);
}
