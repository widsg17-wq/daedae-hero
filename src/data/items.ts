import type { Stats } from '../logic/stats';

export type Slot = 'weapon' | 'armor' | 'trinket';

export const SLOT_NAME: Record<Slot, string> = { weapon: '무기', armor: '방어구', trinket: '장신구' };

export interface ItemDef {
  id: string;
  name: string;
  slot: Slot;
  /** 아틀라스 프레임 */
  frame: string;
  stats: Partial<Stats>;
  /** 받는 피해 감소 (0.05 = 5%) */
  armor?: number;
  maxHp?: number;
  /** 방 클리어 시 회복 (GDD 4.0) */
  roomHeal?: number;
  roomHealPct?: number;
  rarity: 1 | 2 | 3;
  desc: string;
}

export const ITEMS: ItemDef[] = [
  { id: 'rusty_sword', name: '녹슨 검', slot: 'weapon', frame: 'weapon_rusty_sword', stats: { str: 2 }, rarity: 1, desc: '가문 창고 구석에 있던 검.' },
  { id: 'knight_sword', name: '기사의 검', slot: 'weapon', frame: 'weapon_knight_sword', stats: { str: 8 }, rarity: 2, desc: '곧고 믿음직한 검.' },
  { id: 'golden_sword', name: '황금 검', slot: 'weapon', frame: 'weapon_golden_sword', stats: { str: 10, int: 5 }, rarity: 3, desc: '선조의 이름이 새겨져 있다.' },
  { id: 'katana', name: '동방의 도', slot: 'weapon', frame: 'weapon_katana', stats: { str: 5, dex: 5 }, rarity: 2, desc: '가볍고 날카롭다.' },
  { id: 'bow', name: '사냥꾼의 활', slot: 'weapon', frame: 'weapon_bow', stats: { dex: 8 }, rarity: 2, desc: '멀리서 쏘는 것이 장수의 비결.' },
  { id: 'red_staff', name: '홍옥 지팡이', slot: 'weapon', frame: 'weapon_red_magic_staff', stats: { int: 8 }, rarity: 2, desc: '끝에서 열기가 느껴진다.' },
  { id: 'green_staff', name: '비취 지팡이', slot: 'weapon', frame: 'weapon_green_magic_staff', stats: { int: 5, dex: 3 }, rarity: 2, desc: '숲의 기도가 깃든 지팡이.' },
  { id: 'big_hammer', name: '드워프 망치', slot: 'weapon', frame: 'weapon_big_hammer', stats: { str: 14, dex: -3 }, rarity: 3, desc: '수레꾼 드워프들이 탐내는 물건.' },
  { id: 'leather', name: '가죽 조끼', slot: 'armor', frame: 'flask_big_green', stats: { str: 2 }, armor: 0.04, rarity: 1, desc: '없는 것보단 낫다.' },
  { id: 'chain', name: '사슬 갑옷', slot: 'armor', frame: 'flask_big_blue', stats: { str: 4 }, armor: 0.08, rarity: 2, desc: '철컥철컥.' },
  { id: 'holy_robe', name: '성직자의 로브', slot: 'armor', frame: 'flask_big_yellow', stats: { int: 4 }, armor: 0.05, rarity: 2, desc: '은은한 향 냄새.' },
  { id: 'ring_str', name: '거인의 반지', slot: 'trinket', frame: 'flask_red', stats: { str: 6 }, rarity: 2, desc: '손가락이 굵어지는 기분.' },
  { id: 'ring_int', name: '현자의 반지', slot: 'trinket', frame: 'flask_blue', stats: { int: 6 }, rarity: 2, desc: '생각이 맑아진다.' },
  { id: 'amulet', name: '가문의 부적', slot: 'trinket', frame: 'flask_yellow', stats: { dex: 2 }, maxHp: 20, rarity: 1, desc: '할머니가 손수 만들었다.' },
  { id: 'pilgrim_flask', name: '순례자의 물병', slot: 'trinket', frame: 'flask_green', stats: {}, roomHeal: 8, rarity: 2, desc: '방을 클리어할 때마다 HP 8 회복.' },
  { id: 'family_grail', name: '가문의 성배', slot: 'trinket', frame: 'flask_big_yellow', stats: { int: 3 }, roomHealPct: 0.05, rarity: 3, desc: '방을 클리어할 때마다 최대 HP의 5% 회복.' },
];

export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export function itemStatText(def: ItemDef): string {
  const names: Record<string, string> = { str: '힘', dex: '민첩', int: '지능' };
  const parts = Object.entries(def.stats).map(([k, v]) => `${names[k]} ${v! > 0 ? '+' : ''}${v}`);
  if (def.armor) parts.push(`피해 감소 ${Math.round(def.armor * 100)}%`);
  if (def.maxHp) parts.push(`최대 HP +${def.maxHp}`);
  if (def.roomHeal) parts.push(`방 클리어 시 HP +${def.roomHeal}`);
  if (def.roomHealPct) parts.push(`방 클리어 시 HP +${Math.round(def.roomHealPct * 100)}%`);
  return parts.join(', ');
}
