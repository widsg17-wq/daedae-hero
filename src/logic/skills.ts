import { SKILLS, type SkillDef } from '../data/skills';
import type { Rng } from './rng';
import type { Stats } from './stats';

export type SkillLevels = Record<string, number>;

/** 숨겨진 트리 조건 충족 여부 */
export function meetsReq(def: SkillDef, owned: SkillLevels, stats: Stats): boolean {
  const r = def.req;
  if (!r) return true;
  for (const [id, lv] of Object.entries(r.skills ?? {})) if ((owned[id] ?? 0) < lv) return false;
  for (const [k, v] of Object.entries(r.stats ?? {})) if (stats[k as keyof Stats] < (v ?? 0)) return false;
  return true;
}

/** 레벨업 시 제시할 스킬 후보 (중복 없이 최대 n개). 이미 가진 스킬도 강화용으로 나올 수 있음. */
export function offerSkills(rng: Rng, owned: SkillLevels, stats: Stats, n = 3, pool: SkillDef[] = SKILLS): SkillDef[] {
  const candidates = pool.filter((d) => (owned[d.id] ?? 0) < d.maxLevel && meetsReq(d, owned, stats));
  const result: SkillDef[] = [];
  const left = [...candidates];
  while (result.length < n && left.length > 0) {
    const pick = rng.weighted(left, (d) => {
      let w = 1 + stats[d.stat] * 0.15; // 주스탯이 높을수록 잘 나옴
      if (owned[d.id]) w *= 1.3; // 보유 스킬 강화 기회 약간 우대
      if (d.req) w *= 1.5; // 새로 열린 상위 스킬은 눈에 띄게
      return w;
    });
    result.push(pick);
    left.splice(left.indexOf(pick), 1);
  }
  return result;
}

export function learnSkill(owned: SkillLevels, id: string): SkillLevels {
  return { ...owned, [id]: (owned[id] ?? 0) + 1 };
}
