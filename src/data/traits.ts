/** 저주·축복 — 인카운터에서 얻고 대대손손 계승된다 (GDD 6.1) */
export interface TraitDef {
  id: string;
  name: string;
  kind: 'blessing' | 'curse';
  desc: string;
  maxHpMult?: number;
  goldMult?: number;
  soulMult?: number;
  speedMult?: number;
  enemyHpMult?: number;
  sightDelta?: number;
  damageMult?: number;
}

export const TRAITS: TraitDef[] = [
  { id: 'dragon_blood', name: '용의 피', kind: 'blessing', desc: '최대 HP +15%', maxHpMult: 1.15 },
  { id: 'lucky_hand', name: '행운의 손', kind: 'blessing', desc: '금화 획득 +25%', goldMult: 1.25 },
  { id: 'hero_spirit', name: '영웅의 기백', kind: 'blessing', desc: '주는 피해 +10%', damageMult: 1.1 },
  { id: 'far_sight', name: '매의 눈', kind: 'blessing', desc: '지도 시야 +1', sightDelta: 1 },
  { id: 'heavy_feet', name: '무거운 발', kind: 'curse', desc: '이동 속도 -10%', speedMult: 0.9 },
  { id: 'near_sight', name: '근시', kind: 'curse', desc: '지도 시야 -1', sightDelta: -1 },
  { id: 'demon_mark', name: '마왕의 표식', kind: 'curse', desc: '적 체력 +15%, 영혼 +30%', enemyHpMult: 1.15, soulMult: 1.3 },
  { id: 'frail', name: '허약 체질', kind: 'curse', desc: '최대 HP -10%', maxHpMult: 0.9 },
];

export const TRAIT_BY_ID: Record<string, TraitDef> = Object.fromEntries(TRAITS.map((t) => [t.id, t]));

/** 영혼 영구 업그레이드 (GDD 6.3) */
export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  maxLevel: number;
  cost: (level: number) => number;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'training', name: '가문 훈련', desc: '시작 시 모든 스탯 +2', maxLevel: 5, cost: (l) => 20 + l * 20 },
  { id: 'bloodline', name: '튼튼한 혈통', desc: '최대 HP +10', maxLevel: 5, cost: (l) => 10 + l * 10 },
  { id: 'dwarf_contract', name: '드워프 계약', desc: '장착한 가보 소실 확률 -8%', maxLevel: 4, cost: (l) => 15 + l * 15 },
];

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
