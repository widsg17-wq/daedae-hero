import type { StatKey } from '../logic/stats';
import design from './design/equipment.json';

/** 장비 (GDD 6.4). 수치·이름·옵션 원본은 기획 저장소 data/EQUIPMENT.md → npm run sync-design → design/equipment.json */
export type EquipSlot = 'weapon1' | 'weapon2' | 'helmet' | 'chest' | 'legs' | 'gloves' | 'boots' | 'ring' | 'necklace';
export const EQUIP_SLOTS: EquipSlot[] = ['weapon1', 'weapon2', 'helmet', 'chest', 'legs', 'gloves', 'boots', 'ring', 'necklace'];
export const SLOT_NAME: Record<EquipSlot, string> = {
  weapon1: '무기 1', weapon2: '무기 2', helmet: '투구', chest: '갑옷 상의', legs: '갑옷 하의', gloves: '장갑', boots: '장화', ring: '반지', necklace: '목걸이',
};

export type ItemCategory = 'weapon1h' | 'weapon2h' | 'helmet' | 'chest' | 'legs' | 'gloves' | 'boots' | 'ring' | 'necklace';
export const CATEGORY_NAME: Record<ItemCategory, string> = {
  weapon1h: '한손 무기', weapon2h: '양손 무기', helmet: '투구', chest: '갑옷 상의', legs: '갑옷 하의', gloves: '장갑', boots: '장화', ring: '반지', necklace: '목걸이',
};

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export const RARITIES: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const RARITY_COLOR: Record<Rarity, { color: string; hex: number }> = {
  common: { color: '#e0e0e0', hex: 0xbdbdbd },
  rare: { color: '#64b5f6', hex: 0x42a5f5 },
  epic: { color: '#ce93d8', hex: 0xab47bc },
  legendary: { color: '#ffb74d', hex: 0xffa726 },
};
type RarityRow = (typeof design.rarity)['common'];
export const RARITY_INFO = Object.fromEntries(RARITIES.map((r) => [r, { ...design.rarity[r], ...RARITY_COLOR[r] }])) as Record<Rarity, RarityRow & { color: string; hex: number }>;
/** 보스 방 드랍: 에픽 75% / 전설 25% (오너) */
export const BOSS_RARITY_WEIGHTS: Partial<Record<Rarity, number>> = Object.fromEntries(RARITIES.map((r) => [r, design.rarity[r].bossWeight]));
/** 정예 방 드랍 (T014 제안): 확정 + 희귀 이상 — 원본 data/EQUIPMENT.md '정예 확률' */
export const ELITE_RARITY_WEIGHTS: Partial<Record<Rarity, number>> = Object.fromEntries(RARITIES.map((r) => [r, design.rarity[r].eliteWeight]));
/** 일반 드랍률: 방 하나 클리어당 15% (오너) */
export const ROOM_DROP_CHANCE = 0.15;

/** 세부 능력치 (오너): 장비는 힘·민첩·지능을 직접 주지 않는다 */
export type SubStat = 'hp' | 'def' | 'evade' | 'cdr' | 'castRed' | 'dmgPct' | 'dmgRed' | 'atk' | 'moveSpd';
export const SUB_STATS: SubStat[] = ['hp', 'def', 'evade', 'cdr', 'castRed', 'dmgPct', 'dmgRed', 'atk', 'moveSpd'];
export interface SubStatDef {
  id: SubStat;
  name: string;
  unit: string;
  base: number;
  growth: number;
  calc: 'add' | 'mul';
  desc: string;
}
export const SUBSTAT_BY_ID = Object.fromEntries(design.substats.map((s) => [s.id, s])) as unknown as Record<SubStat, SubStatDef>;
export const isPct = (id: SubStat) => SUBSTAT_BY_ID[id]?.unit === '%';

export interface OptWeight {
  id: SubStat;
  w: number;
}
export const SLOT_OPTIONS = design.slots as unknown as Record<ItemCategory, { base: OptWeight[]; random: OptWeight[] }>;

export interface ItemBase {
  id: string;
  name: string;
  category: ItemCategory;
  /** items 시트(16x16 RPG Item Pack) 프레임 번호 */
  icon: number;
}
export interface NamedItemDef extends ItemBase {
  rarity: Rarity;
  family: StatKey;
  opts: OptWeight[];
  effects: { id: EffectId; k: number }[];
}
/** 일반·희귀용 기본 장비 (이름 없음 = 겉모양만) */
export const ITEM_BASES = design.bases as unknown as ItemBase[];
/** 에픽·전설 이름 있는 장비 (부위별 각 5개, 오너) */
export const NAMED_ITEMS = design.named as unknown as NamedItemDef[];
/** 옛 세이브의 기본 장비 id → 지금 id */
const LEGACY_BASE: Record<string, string> = { ring_str: 'plain_ring', ring_dex: 'band_ring', ring_int: 'gem_ring', amulet_guard: 'pendant', amulet_star: 'star_pendant', amulet_skull: 'bone_necklace' };
export const BASE_BY_ID: Record<string, ItemBase> = Object.fromEntries([...ITEM_BASES, ...NAMED_ITEMS].map((b) => [b.id, b]));
for (const [o, n] of Object.entries(LEGACY_BASE)) BASE_BY_ID[o] = BASE_BY_ID[n];
export const NAMED_BY_ID: Record<string, NamedItemDef> = Object.fromEntries(NAMED_ITEMS.map((b) => [b.id, b]));

/** 고유 효과 (에픽 이상). auraSurge는 오라 삭제로 폐기된 구버전 효과 (세이브 호환용) */
export type EffectId = 'hitField' | 'wave' | 'echo' | 'deathBurst' | 'clearHeal' | 'berserk' | 'haste' | 'barrier' | 'opening' | 'counter' | 'auraSurge';
export interface ItemEffect {
  id: EffectId;
  /** 계열이 필요한 효과(여진·파동·반격)의 계열 */
  family?: StatKey;
  /** 효과 수치 (효과마다 의미 다름, 설명 참고) */
  value: number;
}
export interface EffectDef {
  id: EffectId;
  name: string;
  base: number;
  max: number;
  desc: string;
}
export const EFFECT_BY_ID = Object.fromEntries(design.effects.map((e) => [e.id, e])) as unknown as Record<EffectId, EffectDef>;

const STAT_NAME: Record<StatKey, string> = { str: '힘', dex: '민첩', int: '지능' };

/** 효과 수치만 글자로 (퍼센트 효과면 '12.5%') */
export function effectValueText(e: ItemEffect): string {
  const def = EFFECT_BY_ID[e.id];
  if (!def) return '?';
  const pct = def.desc.includes('{v}%');
  return pct ? `${Math.round(e.value * 1000) / 10}%` : String(Math.round(e.value * 10) / 10);
}

export function effectText(e: ItemEffect): string {
  const def = EFFECT_BY_ID[e.id];
  if (!def) return '(사라진 효과)';
  const pct = def.desc.includes('{v}%');
  const v = pct ? String(Math.round(e.value * 1000) / 10) : String(Math.round(e.value * 10) / 10);
  return def.desc.replaceAll('{v}', v).replaceAll('{s}', STAT_NAME[e.family ?? 'str']);
}

export interface Item {
  uid: string;
  /** 기본 장비 id 또는 이름 있는 장비 id */
  base: string;
  rarity: Rarity;
  /** 생성된 층 (수치 규모) */
  floor: number;
  /** 세부 능력치 */
  opts: Partial<Record<SubStat, number>>;
  effects: ItemEffect[];
  /** 강화 단계 (대장간, 오너 2026-12-13). 없으면 0 */
  plus?: number;
  /** 강화 전 원래 수치 (강화할 때 처음 저장) */
  orig?: { opts: Partial<Record<SubStat, number>>; effects: number[] };
}

export function itemName(it: Item): string {
  const n = BASE_BY_ID[it.base]?.name ?? it.base;
  return it.plus ? `+${it.plus} ${n}` : n;
}

/** 강화 설정·확률표 (기획 data/EQUIPMENT.md 7절) */
export interface ForgeStep { to: number; success: number; destroy: number }
export const FORGE = design.forge as { attempts: number; optPer: number; effectPer: number; shopChance: number; shopPrice: number; steps: ForgeStep[] };

export function subStatText(id: SubStat, v: number): string {
  const d = SUBSTAT_BY_ID[id];
  if (!d) return '';
  return isPct(id) ? `${d.name} ${(v * 100).toFixed(1).replace(/\.0$/, '')}%` : `${d.name} +${v}`;
}

export function itemStatText(it: Item): string {
  return SUB_STATS.filter((k) => it.opts?.[k]).map((k) => subStatText(k, it.opts[k]!)).join(', ');
}
