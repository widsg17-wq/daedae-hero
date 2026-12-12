import type { StatKey, Stats } from '../logic/stats';

/** 장비 (GDD 6.4, 오너 기획 2026-12-12) */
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
export const RARITY_INFO: Record<Rarity, { name: string; color: string; hex: number; weight: number; mult: number; effects: number }> = {
  common: { name: '일반', color: '#e0e0e0', hex: 0xbdbdbd, weight: 50, mult: 1, effects: 0 },
  rare: { name: '희귀', color: '#64b5f6', hex: 0x42a5f5, weight: 30, mult: 1.6, effects: 0 },
  epic: { name: '에픽', color: '#ce93d8', hex: 0xab47bc, weight: 15, mult: 2.4, effects: 1 },
  legendary: { name: '전설', color: '#ffb74d', hex: 0xffa726, weight: 5, mult: 3.5, effects: 2 },
};
/** 보스 방 드랍: 에픽 75% / 전설 25% (오너) */
export const BOSS_RARITY_WEIGHTS: Partial<Record<Rarity, number>> = { epic: 75, legendary: 25 };
/** 일반 드랍률: 방 하나 클리어당 15% (오너) */
export const ROOM_DROP_CHANCE = 0.15;

export interface ItemBase {
  id: string;
  name: string;
  category: ItemCategory;
  /** items 시트(16x16 RPG Item Pack) 프레임 번호 */
  icon: number;
  /** 스탯 배분 비율 */
  statWeights: Partial<Record<StatKey, number>>;
  /** 방어(받는 피해 감소) 기본치 — 희귀도·층에 비례 */
  armor?: number;
  /** 최대 HP 기본치 */
  hp?: number;
}

export const ITEM_BASES: ItemBase[] = [
  // 한손 무기
  { id: 'dagger', name: '단검', category: 'weapon1h', icon: 0, statWeights: { dex: 1 } },
  { id: 'longsword', name: '장검', category: 'weapon1h', icon: 5, statWeights: { str: 1 } },
  { id: 'wand', name: '마법봉', category: 'weapon1h', icon: 22, statWeights: { int: 1 } },
  { id: 'hatchet', name: '손도끼', category: 'weapon1h', icon: 12, statWeights: { str: 0.6, dex: 0.4 } },
  { id: 'rusty_sword', name: '녹슨 검', category: 'weapon1h', icon: 1, statWeights: { str: 1 } },
  // 양손 무기 (두 칸 차지 → 스탯 약 1.8배)
  { id: 'greatsword', name: '대검', category: 'weapon2h', icon: 7, statWeights: { str: 1.8 } },
  { id: 'longbow', name: '장궁', category: 'weapon2h', icon: 18, statWeights: { dex: 1.8 } },
  { id: 'staff', name: '지팡이', category: 'weapon2h', icon: 23, statWeights: { int: 1.8 } },
  { id: 'warhammer', name: '전쟁 망치', category: 'weapon2h', icon: 14, statWeights: { str: 1.4, int: 0.4 } },
  // 방어구
  { id: 'leather_cap', name: '가죽 모자', category: 'helmet', icon: 44, statWeights: { dex: 0.6 }, armor: 0.01 },
  { id: 'iron_helm', name: '철투구', category: 'helmet', icon: 46, statWeights: { str: 0.6 }, armor: 0.02 },
  { id: 'wizard_hat', name: '마법사 모자', category: 'helmet', icon: 52, statWeights: { int: 0.8 } },
  { id: 'leather_vest', name: '가죽 조끼', category: 'chest', icon: 56, statWeights: { dex: 0.6 }, armor: 0.02, hp: 6 },
  { id: 'chainmail', name: '사슬 갑옷', category: 'chest', icon: 58, statWeights: { str: 0.6 }, armor: 0.03, hp: 10 },
  { id: 'robe', name: '로브', category: 'chest', icon: 55, statWeights: { int: 0.8 }, armor: 0.01, hp: 4 },
  { id: 'leather_pants', name: '가죽 바지', category: 'legs', icon: 57, statWeights: { dex: 0.6 }, armor: 0.015 },
  { id: 'greaves', name: '판금 각반', category: 'legs', icon: 59, statWeights: { str: 0.5 }, armor: 0.025 },
  { id: 'cloth_pants', name: '천 바지', category: 'legs', icon: 54, statWeights: { int: 0.6 }, armor: 0.01 },
  { id: 'leather_gloves', name: '가죽 장갑', category: 'gloves', icon: 60, statWeights: { dex: 0.7 }, armor: 0.01 },
  { id: 'gauntlets', name: '건틀릿', category: 'gloves', icon: 63, statWeights: { str: 0.7 }, armor: 0.015 },
  { id: 'silk_gloves', name: '비단 장갑', category: 'gloves', icon: 62, statWeights: { int: 0.7 } },
  { id: 'leather_boots', name: '가죽 장화', category: 'boots', icon: 49, statWeights: { dex: 0.7 }, armor: 0.01 },
  { id: 'iron_boots', name: '철 장화', category: 'boots', icon: 51, statWeights: { str: 0.6 }, armor: 0.015 },
  { id: 'mage_shoes', name: '마법사 신발', category: 'boots', icon: 48, statWeights: { int: 0.6, dex: 0.2 } },
  // 장신구
  { id: 'ring_str', name: '힘의 반지', category: 'ring', icon: 41, statWeights: { str: 0.9 } },
  { id: 'ring_dex', name: '바람의 반지', category: 'ring', icon: 43, statWeights: { dex: 0.9 } },
  { id: 'ring_int', name: '지혜의 반지', category: 'ring', icon: 42, statWeights: { int: 0.9 } },
  { id: 'amulet_guard', name: '수호 목걸이', category: 'necklace', icon: 32, statWeights: { str: 0.4 }, hp: 15 },
  { id: 'amulet_star', name: '별 목걸이', category: 'necklace', icon: 33, statWeights: { int: 0.5, dex: 0.3 } },
  { id: 'amulet_skull', name: '해골 목걸이', category: 'necklace', icon: 35, statWeights: { str: 0.4, int: 0.4 } },
];
export const BASE_BY_ID: Record<string, ItemBase> = Object.fromEntries(ITEM_BASES.map((b) => [b.id, b]));

/** 고유 효과 (에픽 이상). 데이터로 계속 추가 (GDD 6.4) */
/** auraSurge는 오라 삭제로 폐기된 구버전 효과 (세이브 호환용) */
export type EffectId = 'hitField' | 'wave' | 'echo' | 'deathBurst' | 'clearHeal' | 'auraSurge';
export interface ItemEffect {
  id: EffectId;
  /** wave: 어느 계열 스킬이 발동할 때 */
  family?: StatKey;
  /** 효과 수치 (효과마다 의미 다름) */
  value: number;
}

export const EFFECT_POOL: { id: EffectId; title: string; make: (family: StatKey, strength: number) => ItemEffect }[] = [
  { id: 'hitField', title: '여진', make: (f, k) => ({ id: 'hitField', family: f, value: Math.round(6 * k) }) },
  { id: 'wave', title: '파동', make: (f, k) => ({ id: 'wave', family: f, value: Math.round(10 * k) }) },
  { id: 'echo', title: '메아리', make: (_f, k) => ({ id: 'echo', value: Math.round(0.15 * k * 100) / 100 }) },
  { id: 'deathBurst', title: '폭발', make: (_f, k) => ({ id: 'deathBurst', value: Math.round(0.2 * k * 100) / 100 }) },
  { id: 'clearHeal', title: '순례', make: (_f, k) => ({ id: 'clearHeal', value: Math.round(0.05 * k * 100) / 100 }) },
];

const STAT_NAME: Record<StatKey, string> = { str: '힘', dex: '민첩', int: '지능' };

export function effectText(e: ItemEffect): string {
  switch (e.id) {
    case 'hitField':
      return `스킬 한 번에 적 5명 이상 적중 시 3초간 주변 지속 피해 (초당 ${e.value} + ${STAT_NAME[e.family ?? 'str']} 비례)`;
    case 'auraSurge':
      return '(사라진 효과)';
    case 'wave':
      return `${STAT_NAME[e.family ?? 'str']} 계열 스킬 발동 시 주변에 파동 (피해 ${e.value} + ${STAT_NAME[e.family ?? 'str']} 비례)`;
    case 'echo':
      return `자동 시전 스킬이 ${Math.round(e.value * 100)}% 확률로 한 번 더 시전`;
    case 'deathBurst':
      return `적 처치 시 ${Math.round(e.value * 100)}% 확률로 폭발`;
    case 'clearHeal':
      return `방 클리어 시 최대 HP의 ${Math.round(e.value * 100)}% 회복`;
  }
}

export interface Item {
  uid: string;
  base: string;
  rarity: Rarity;
  /** 생성된 층 (스탯 규모) */
  floor: number;
  stats: Partial<Stats>;
  armor: number;
  maxHp: number;
  effects: ItemEffect[];
  /** 에픽 이상 이름 앞에 붙는 칭호 */
  title?: string;
}

export function itemName(it: Item): string {
  const b = BASE_BY_ID[it.base];
  return `${it.title ? `${it.title}의 ` : ''}${b?.name ?? it.base}`;
}

export function itemStatText(it: Item): string {
  const parts = (Object.entries(it.stats) as [StatKey, number][]).filter(([, v]) => v).map(([k, v]) => `${STAT_NAME[k]} ${v > 0 ? '+' : ''}${v}`);
  if (it.armor) parts.push(`피해 감소 ${(it.armor * 100).toFixed(1)}%`);
  if (it.maxHp) parts.push(`최대 HP +${it.maxHp}`);
  return parts.join(', ');
}
