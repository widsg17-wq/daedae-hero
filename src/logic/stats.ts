export type StatKey = 'str' | 'dex' | 'int' | 'fai' | 'vit';
export type Stats = Record<StatKey, number>;

export const STAT_KEYS: StatKey[] = ['str', 'dex', 'int', 'fai', 'vit'];

export const STAT_INFO: Record<StatKey, { name: string; desc: string }> = {
  str: { name: '힘', desc: '근접 피해 · 최대 HP 소폭' },
  dex: { name: '민첩', desc: '투사체 피해 · 이동/공격 속도' },
  int: { name: '지능', desc: '마법 피해 · 스킬 범위' },
  fai: { name: '신앙', desc: '성스러운 피해 · 회복' },
  vit: { name: '체력', desc: '최대 HP · 방어' },
};

export function emptyStats(): Stats {
  return { str: 0, dex: 0, int: 0, fai: 0, vit: 0 };
}

export function addStats(a: Stats, b: Partial<Stats>): Stats {
  const r = { ...a };
  for (const k of STAT_KEYS) r[k] += b[k] ?? 0;
  return r;
}

/** 스킬 피해 공식 (GDD 4.1): 기본값 × (1 + 주스탯×0.12) × 레벨 배수 */
export function skillDamage(base: number, mainStat: number, skillLevel: number): number {
  return base * (1 + mainStat * 0.12) * (1 + 0.35 * (skillLevel - 1));
}

export function maxHpFor(stats: Stats, flatBonus = 0, mult = 1): number {
  return Math.round((60 + stats.vit * 8 + stats.str * 2 + flatBonus) * mult);
}

export function moveSpeedFor(stats: Stats, mult = 1): number {
  return (80 + stats.dex * 2.5) * mult;
}

/** 공격 쿨다운 배수 (민첩이 높을수록 짧아짐, 하한 0.5) */
export function cooldownMult(stats: Stats): number {
  return Math.max(0.5, 1 - stats.dex * 0.015);
}

/** 받는 피해 감소 (체력 기반, 상한 40%) */
export function damageTakenMult(stats: Stats, armorBonus = 0): number {
  return 1 - Math.min(0.4, stats.vit * 0.01 + armorBonus);
}

export function xpForNextLevel(level: number): number {
  return 5 + level * 4;
}
