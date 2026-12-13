/** 스탯 3종 (GDD 4.1). 엔드게임 한 스탯 약 200 기준. */
export type StatKey = 'str' | 'dex' | 'int';
export type Stats = Record<StatKey, number>;

export const STAT_KEYS: StatKey[] = ['str', 'dex', 'int'];

export const STAT_INFO: Record<StatKey, { name: string; desc: string }> = {
  str: { name: '힘', desc: '힘 계열 스킬 피해 · 최대 체력' },
  dex: { name: '민첩', desc: '민첩 계열 스킬 피해 · 이동속도 · 회피 · 시전 속도' },
  int: { name: '지능', desc: '지능 계열 스킬 피해 · 쿨다운 회복 속도' },
};

/** 레벨업당 스탯 포인트 (GDD 4.1, 오너) */
export const POINTS_PER_LEVEL = 3;
/** 레벨업마다 힘·민첩·지능 모두 자동으로 +1 (오너 2026-12-13), 포인트 3개와 별개 */
export const LEVEL_BONUS_ALL = 1;

export function emptyStats(): Stats {
  return { str: 0, dex: 0, int: 0 };
}

export function addStats(a: Stats, b: Partial<Stats>): Stats {
  const r = { ...a };
  for (const k of STAT_KEYS) r[k] += b[k] ?? 0;
  return r;
}

/** 스킬 피해 = 기본값 × (1 + 주스탯 × 스킬별 계수) × 레벨 배수 */
export function skillDamage(base: number, mainStat: number, scaling: number, skillLevel: number): number {
  return base * (1 + Math.max(0, mainStat) * scaling) * (1 + 0.35 * (skillLevel - 1));
}

/** 최대 HP = 60 + 힘 × 5 */
export function maxHpFor(stats: Stats, flatBonus = 0, mult = 1): number {
  return Math.round((60 + Math.max(0, stats.str) * 5 + flatBonus) * mult);
}

/** 이동속도 = 80 × (1 + 0.40 × ln(1 + 민첩/30)) — 초반 완만, 30쯤 체감 */
export function moveSpeedFor(stats: Stats, mult = 1): number {
  return 80 * (1 + 0.4 * Math.log(1 + Math.max(0, stats.dex) / 30)) * mult;
}

/** 회피율 = 50% × (1 − e^(−민첩/80)) — 50%에 수렴 */
export function evasionFor(stats: Stats): number {
  return 0.5 * (1 - Math.exp(-Math.max(0, stats.dex) / 80));
}

/** 시전 속도 = 1 + 민첩/100 (시전 시간 = 기본 ÷ 시전 속도) */
export function castSpeedFor(stats: Stats): number {
  return 1 + Math.max(0, stats.dex) / 100;
}

/** 쿨다운 회복 속도 = 1 + 지능/100 (실제 쿨다운 = 기본 ÷ 회복 속도) */
export function cooldownSpeedFor(stats: Stats): number {
  return 1 + Math.max(0, stats.int) / 100;
}

/** 받는 피해 배수 — 방어구·패시브로만 (상한 60%) */
export function damageTakenMult(armor = 0): number {
  return 1 - Math.min(0.6, Math.max(0, armor));
}

/** 경험치 곡선은 leveling.ts (T028) */
export { xpForNextLevel } from './leveling';
