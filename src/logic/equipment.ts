import { BASE_BY_ID, BOSS_RARITY_WEIGHTS, EFFECT_BY_ID, ELITE_RARITY_WEIGHTS, EQUIP_SLOTS, isPct, ITEM_BASES, NAMED_BY_ID, NAMED_ITEMS, RARITIES, RARITY_INFO, SLOT_OPTIONS, SUB_STATS, SUBSTAT_BY_ID, type EquipSlot, type Item, type ItemCategory, type ItemEffect, type NamedItemDef, type OptWeight, type Rarity, type SubStat } from '../data/equipment';
import type { Rng } from './rng';

export const BAG_SIZE = 8;
export type Equipment = Partial<Record<EquipSlot, Item>>;

let uidCounter = 0;
const newUid = (rng: Rng) => `i${Date.now().toString(36)}${(uidCounter++).toString(36)}${Math.floor(rng.next() * 1e6).toString(36)}`;

/** 드랍 출처: 일반 방 / 정예 방(희귀 이상 확정) / 보스 방(에픽 이상 확정) */
export type DropSource = 'room' | 'elite' | 'boss';

/** 희귀도 굴림: 일반50/희귀30/에픽15/전설5, 보스는 에픽75/전설25 (오너), 정예는 희귀60/에픽32/전설8 (제안) */
export function rollRarity(rng: Rng, source: DropSource | boolean = 'room'): Rarity {
  const src = source === true ? 'boss' : source === false ? 'room' : source;
  if (src === 'boss') return rng.weighted(RARITIES, (r) => BOSS_RARITY_WEIGHTS[r] ?? 0);
  if (src === 'elite') return rng.weighted(RARITIES, (r) => ELITE_RARITY_WEIGHTS[r] ?? 0);
  return rng.weighted(RARITIES, (r) => RARITY_INFO[r].weight);
}

/** 옵션 한 줄 수치 = 기준값 × 배수 × 희귀도 배율 × (1 + 층당 성장 × (층−1)) — 원본 data/EQUIPMENT.md */
export function optValue(id: SubStat, w: number, rarity: Rarity, floor: number): number {
  const d = SUBSTAT_BY_ID[id];
  const v = d.base * w * RARITY_INFO[rarity].mult * (1 + d.growth * (Math.max(1, floor) - 1));
  return isPct(id) ? Math.round(v * 1000) / 1000 : Math.max(1, Math.round(v));
}

function addOpts(out: Partial<Record<SubStat, number>>, list: OptWeight[], rarity: Rarity, floor: number): void {
  for (const o of list) out[o.id] = Math.round(((out[o.id] ?? 0) + optValue(o.id, o.w, rarity, floor)) * 1000) / 1000;
}

/** 효과 수치 = 기준값 × 강도 × 희귀도 효과 배율 × (1 + 0.2 × (층−1)), 최대값 제한 */
export function effectValue(id: ItemEffect['id'], k: number, rarity: Rarity, floor: number): number {
  const d = EFFECT_BY_ID[id];
  const v = d.base * k * RARITY_INFO[rarity].effectMult * (1 + 0.2 * (Math.max(1, floor) - 1));
  return Math.round(Math.min(d.max, v) * 100) / 100;
}

/** 이름 있는 장비 생성 (에픽·전설) */
export function makeNamed(rng: Rng, def: NamedItemDef, floor: number): Item {
  const f = Math.max(1, floor);
  const opts: Item['opts'] = {};
  addOpts(opts, def.opts, def.rarity, f);
  const effects = def.effects.map((e) => ({ id: e.id, family: def.family, value: effectValue(e.id, e.k, def.rarity, f) }));
  return { uid: newUid(rng), base: def.id, rarity: def.rarity, floor: f, opts, effects };
}

/**
 * 장비 생성 (GDD 6.4)
 * - 일반·희귀: 기본 장비(이름 없음) + 부위 기본 옵션 + 랜덤 옵션 n줄
 * - 에픽·전설: 해당 부위의 이름 있는 장비 중 하나
 */
/**
 * @param opts.exclude 지금 착용 중인 장비의 기본/이름 id — 같은 장비는 나오지 않게 (오너 2026-12-14). 다 빠지면 무시.
 */
export function generateItem(rng: Rng, floor: number, rarity: Rarity = rollRarity(rng), opts: { baseId?: string; category?: ItemCategory; exclude?: string[] } = {}): Item {
  const ex = new Set(opts.exclude ?? []);
  const notWorn = <T extends { id: string }>(p: T[]) => (p.some((b) => !ex.has(b.id)) ? p.filter((b) => !ex.has(b.id)) : p);
  const f = Math.max(1, floor);
  const category = opts.category ?? (opts.baseId ? BASE_BY_ID[opts.baseId]?.category : undefined);
  if (rarity === 'epic' || rarity === 'legendary') {
    const fixed = opts.baseId ? NAMED_BY_ID[opts.baseId] : undefined;
    let pool = NAMED_ITEMS.filter((n) => n.rarity === rarity && (!category || n.category === category));
    if (!pool.length) pool = NAMED_ITEMS.filter((n) => n.rarity === rarity);
    return makeNamed(rng, fixed ?? rng.pick(notWorn(pool)), f);
  }
  const pool = ITEM_BASES.filter((b) => b.id !== 'rusty_sword' && (!category || b.category === category));
  const base = (opts.baseId && ITEM_BASES.find((b) => b.id === opts.baseId)) || rng.pick(notWorn(pool));
  const slot = SLOT_OPTIONS[base.category];
  const o: Item['opts'] = {};
  addOpts(o, slot.base, rarity, f);
  const extra = rng.shuffle([...slot.random]).slice(0, RARITY_INFO[rarity].randomOpts);
  addOpts(o, extra, rarity, f);
  return { uid: newUid(rng), base: base.id, rarity, floor: f, opts: o, effects: [] };
}

/** 착용 중인 장비 id 목록 (generateItem exclude용) */
export function wornIds(eq: Equipment): string[] {
  return equippedItems(eq).map((i) => i.base);
}

/** 두 장비 세부 능력치 비교: 새 것 − 지금 것 (오너 2026-12-14 교체 창) */
export function compareOpts(cur: Item | undefined, next: Item): { id: SubStat; diff: number }[] {
  const ids = new Set([...Object.keys(cur?.opts ?? {}), ...Object.keys(next.opts)] as SubStat[]);
  return [...ids].map((id) => ({ id, diff: (next.opts[id] ?? 0) - (cur?.opts[id] ?? 0) })).filter((d) => Math.abs(d.diff) > 1e-9);
}

/** 시작 장비: 일반 녹슨 검 */
export function starterWeapon(rng: Rng): Item {
  return generateItem(rng, 1, 'common', { baseId: 'rusty_sword' });
}

/** 상점 가격: 희귀도 하나 오를 때마다 2배 (오너). 기준가 30은 조정 예정 */
export function itemPrice(it: Item): number {
  return Math.round(30 * RARITY_INFO[it.rarity].priceMult * (1 + 0.5 * (it.floor - 1)));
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

/** 비어 있는 칸에 바로 낄 수 있으면 그 칸, 아니면 null (오너: 빈 칸이면 묻지 않고 바로 장착) */
export function freeSlotFor(eq: Equipment, it: Item): EquipSlot | null {
  const cat = categoryOf(it);
  if (cat === 'weapon2h') return !eq.weapon1 && !eq.weapon2 ? 'weapon1' : null;
  if (cat === 'weapon1h') {
    if (isTwoHanded(eq.weapon1)) return null;
    return !eq.weapon1 ? 'weapon1' : !eq.weapon2 ? 'weapon2' : null;
  }
  const slot = cat as EquipSlot;
  return eq[slot] ? null : slot;
}

/** 이 장비를 끼면 밀려날 지금 장비 (무기는 무기 1 기준) */
export function currentFor(eq: Equipment, it: Item): Item | undefined {
  const cat = categoryOf(it);
  if (cat === 'weapon1h' || cat === 'weapon2h') return eq.weapon1 ?? eq.weapon2;
  return eq[cat as EquipSlot];
}

export function equippedItems(eq: Equipment): Item[] {
  return EQUIP_SLOTS.map((s) => eq[s]).filter((x): x is Item => !!x);
}

export interface EquipTotals {
  hp: number;
  def: number;
  atk: number;
  moveSpd: number;
  /** 곱연산 결과: 남는 비율 (1 = 감소 없음) */
  evadeKeep: number;
  cdrKeep: number;
  castKeep: number;
  dmgRedKeep: number;
  /** 피해량 배율 (1 = 그대로) */
  dmgMult: number;
  effects: ItemEffect[];
}

/** 세부 능력치 합산. 계산 방식(합/곱)은 data/EQUIPMENT.md 의 '계산' 칸 */
export function equipmentTotals(eq: Equipment): EquipTotals {
  const items = equippedItems(eq);
  const vals = (id: SubStat) => items.map((it) => it.opts?.[id] ?? 0).filter((v) => v);
  const sum = (id: SubStat) => vals(id).reduce((a, b) => a + b, 0);
  const mul = SUBSTAT_BY_ID;
  /** 감소형: 남는 비율 */
  const keep = (id: SubStat) => (mul[id]?.calc === 'mul' ? vals(id).reduce((a, v) => a * (1 - v), 1) : Math.max(0, 1 - sum(id)));
  const boost = (id: SubStat) => (mul[id]?.calc === 'mul' ? vals(id).reduce((a, v) => a * (1 + v), 1) : 1 + sum(id));
  return {
    hp: sum('hp'),
    def: sum('def'),
    atk: sum('atk'),
    moveSpd: sum('moveSpd'),
    evadeKeep: keep('evade'),
    cdrKeep: Math.max(0.2, keep('cdr')),
    castKeep: Math.max(0.2, keep('castRed')),
    dmgRedKeep: Math.max(0.2, keep('dmgRed')),
    dmgMult: boost('dmgPct'),
    effects: items.flatMap((it) => it.effects),
  };
}

/** 옛 세이브(v4 이하) 장비 → 세부 능력치 장비 */
export function upgradeLegacyItem(raw: unknown): Item {
  const it = raw as Item & { stats?: Record<string, number>; armor?: number; maxHp?: number; title?: string };
  if (it.opts) return it;
  const opts: Item['opts'] = {};
  const statSum = Object.values(it.stats ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  if (statSum > 0) opts.atk = Math.max(1, Math.round(statSum / 2));
  if (it.maxHp) opts.hp = it.maxHp;
  if (it.armor) opts.dmgRed = it.armor;
  const effects = (it.effects ?? []).filter((e) => e.id in EFFECT_BY_ID);
  return { uid: it.uid, base: it.base, rarity: it.rarity, floor: it.floor ?? 1, opts, effects };
}

export { SUB_STATS };

/** 효과 수치 합산 (같은 효과 여러 개면 더함) */
export function effectSum(effects: ItemEffect[], id: ItemEffect['id']): number {
  return effects.filter((e) => e.id === id).reduce((s, e) => s + e.value, 0);
}

/**
 * 옵션 다시 굴리기 (녹슨 모루 이벤트, T072): 같은 장비·같은 희귀도로 수치를 새로 굴린다.
 * 수치 규모는 장비가 만들어진 층과 지금 층 중 높은 쪽. 강화 단계(+N)는 유지. uid도 유지(가보 표시 등).
 */
export function rerollItem(rng: Rng, it: Item, floor: number): void {
  const f = Math.max(it.floor, floor);
  const named = NAMED_BY_ID[it.base];
  const fresh = named ? makeNamed(rng, named, f) : generateItem(rng, f, it.rarity, { baseId: it.base });
  it.floor = f;
  it.opts = fresh.opts;
  it.effects = fresh.effects;
  delete it.orig;
}

/** 착용 무기 중 희귀도를 올릴 수 있는 것 (대장장이 유령, T072): 희귀도 낮은 것부터, 전설은 제외 */
export function rarityUpTarget(eq: Equipment): Item | undefined {
  const ws = (['weapon1', 'weapon2'] as EquipSlot[]).map((s) => eq[s]).filter((x): x is Item => !!x && x.rarity !== 'legendary');
  if (!ws.length) return undefined;
  return ws.reduce((a, b) => (RARITIES.indexOf(b.rarity) < RARITIES.indexOf(a.rarity) ? b : a));
}

/**
 * 장비 희귀도 한 단계 올리기 (대장장이 유령, T072). 같은 부위(한손/양손)·같은 uid·강화 단계 유지.
 * 일반→희귀는 같은 기본 장비, 희귀→에픽·에픽→전설은 같은 부위의 이름 있는 장비로 다시 벼림.
 * 수치 규모는 만든 층과 지금 층 중 높은 쪽. 전설이면 false.
 */
export function upgradeRarity(rng: Rng, it: Item, floor: number): boolean {
  const i = RARITIES.indexOf(it.rarity);
  if (i < 0 || i >= RARITIES.length - 1) return false;
  const next = RARITIES[i + 1];
  const f = Math.max(it.floor, floor);
  const category = BASE_BY_ID[it.base]?.category;
  const fresh = next === 'rare' ? generateItem(rng, f, next, { baseId: it.base }) : generateItem(rng, f, next, { category, exclude: [it.base] });
  it.base = fresh.base;
  it.rarity = next;
  it.floor = f;
  it.opts = fresh.opts;
  it.effects = fresh.effects;
  delete it.orig;
  return true;
}
