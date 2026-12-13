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

/** 저주·축복 강화 단계 (이벤트로 강화/제거, GDD 6.1) */
export const MAX_TRAIT_LV = 3;

type MultKey = 'maxHpMult' | 'goldMult' | 'soulMult' | 'speedMult' | 'enemyHpMult' | 'damageMult';
/** 단계 반영 배율: 1 + (기본-1)×단계 */
export function traitMult(t: TraitDef, key: MultKey, lv: number): number {
  const m = t[key];
  return m === undefined ? 1 : 1 + (m - 1) * lv;
}

const pct = (m: number) => `${m >= 1 ? '+' : '-'}${Math.round(Math.abs(m - 1) * 100)}%`;
/** 단계 반영 설명 */
export function traitDesc(t: TraitDef, lv = 1): string {
  const parts: string[] = [];
  const add = (key: MultKey, label: string) => t[key] !== undefined && parts.push(`${label} ${pct(traitMult(t, key, lv))}`);
  add('maxHpMult', '최대 HP');
  add('goldMult', '금화 획득');
  add('damageMult', '주는 피해');
  add('speedMult', '이동 속도');
  add('enemyHpMult', '적 체력');
  add('soulMult', '영혼');
  if (t.sightDelta) parts.push(`지도 시야 ${t.sightDelta > 0 ? '+' : ''}${t.sightDelta * lv}`);
  return parts.join(', ');
}

export const lvMark = (lv: number) => (lv > 1 ? ` +${lv - 1}` : '');

import soulData from './design/souls.json';

/** 영혼 업그레이드 트리 (GDD 6.3, 오너) — 원본 기획 data/SOULS.md */
export type SoulKind = 'statKeep' | 'heirChoice' | 'extraHeir' | 'skillKeep' | 'goldKeep' | 'xpKeep' | 'hpFlat' | 'statAll' | 'heirloomSafe' | 'skillChoice';
export const IMPLEMENTED_SOUL_KINDS: SoulKind[] = ['statKeep', 'heirChoice', 'extraHeir', 'skillKeep', 'goldKeep', 'xpKeep', 'hpFlat', 'statAll', 'heirloomSafe', 'skillChoice'];
export interface UpgradeDef {
  id: string;
  name: string;
  kind: SoulKind;
  v1: number;
  step: number;
  unit: string;
  maxLevel: number;
  cost: number;
  costStep: number;
  /** 선행 노드 레벨 */
  req: Record<string, number>;
  desc: string;
}

export const UPGRADES = soulData.nodes as unknown as UpgradeDef[];
export const upgradeCost = (u: UpgradeDef, lv: number) => u.cost + u.costStep * lv;
export const upgradeValue = (u: UpgradeDef, lv: number) => (lv <= 0 ? 0 : Math.round((u.v1 + u.step * (lv - 1)) * 1000) / 1000);
export function upgradeDesc(u: UpgradeDef, lv: number): string {
  const v = upgradeValue(u, Math.max(1, lv));
  const t = u.unit === '%' ? `${Math.round(v * 100)}%` : `${v}`;
  return u.desc.replaceAll('{v}', t);
}

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
