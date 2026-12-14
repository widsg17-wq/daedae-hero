import { SKILLS, SKILL_BY_ID, SLOTS, type Augment, type SkillDef } from '../data/skills';
import type { Rng } from './rng';
import { STAT_KEYS, type StatKey, type Stats } from './stats';

export type SkillLevels = Record<string, number>;

/** 트리 해금 조건 충족 여부 (여러 스킬 조건이면 모두 충족) */
export function meetsReq(def: SkillDef, owned: SkillLevels, stats: Stats): boolean {
  const r = def.req;
  if (!r) return true;
  for (const [id, lv] of Object.entries(r.skills ?? {})) if ((owned[id] ?? 0) < lv) return false;
  for (const [k, v] of Object.entries(r.stats ?? {})) if (stats[k as StatKey] < (v ?? 0)) return false;
  return true;
}

export function reqText(def: SkillDef): string {
  const parts: string[] = [];
  for (const [id, lv] of Object.entries(def.req?.skills ?? {})) parts.push(`${SKILL_BY_ID[id]?.name ?? id} Lv${lv}`);
  const names: Record<string, string> = { str: '힘', dex: '민첩', int: '지능' };
  for (const [k, v] of Object.entries(def.req?.stats ?? {})) parts.push(`${names[k]} ${v}`);
  return parts.join(' + ');
}

/**
 * 레벨업 후보 (GDD 4.2):
 * - 새 스킬(해금 조건 충족) + 장착 중인 스킬의 레벨업 (패시브는 칸이 없으므로 보유=장착)
 * - 장착하지 않은 스킬은 업그레이드 후보에서 제외
 * - 높은 스탯 순으로 연관 스킬을 더 많이 (가중치)
 */
export function offerSkills(rng: Rng, owned: SkillLevels, equipped: string[], stats: Stats, n = 3, pool: SkillDef[] = SKILLS): SkillDef[] {
  const eq = new Set(equipped);
  const candidates = pool.filter((d) => {
    const lv = owned[d.id] ?? 0;
    if (lv >= d.maxLevel) return false;
    if (lv === 0) return meetsReq(d, owned, stats);
    return d.kind === 'passive' || eq.has(d.id);
  });
  const top = Math.max(1, ...STAT_KEYS.map((k) => stats[k]));
  const result: SkillDef[] = [];
  const left = [...candidates];
  while (result.length < n && left.length > 0) {
    const pick = rng.weighted(left, (d) => {
      const rel = Math.max(...d.family.map((f) => stats[f])) / top; // 0~1
      let w = 0.25 + rel * rel * 2.5;
      if (d.req && !owned[d.id]) w *= 1.6; // 새로 열린 상위 스킬은 눈에 띄게
      if (d.kind === 'passive') w *= 0.6;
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

export function equippedOfKind(equipped: string[], kind: SkillDef['kind']): string[] {
  return equipped.filter((id) => SKILL_BY_ID[id]?.kind === kind);
}

/** 빈칸이 있으면 true (패시브는 항상 true) */
export function hasFreeSlot(equipped: string[], def: SkillDef): boolean {
  if (def.kind === 'passive') return true;
  return equippedOfKind(equipped, def.kind).length < SLOTS[def.kind];
}

/** 장착 (빈칸 없으면 replaceId를 빼고 넣음). 결과 배열 반환 */
export function equipSkill(equipped: string[], id: string, replaceId?: string): string[] {
  const def = SKILL_BY_ID[id];
  if (!def || def.kind === 'passive' || equipped.includes(id)) return equipped;
  let next = [...equipped];
  if (replaceId) next = next.filter((x) => x !== replaceId);
  if (!hasFreeSlot(next, def)) return equipped;
  next.push(id);
  return next;
}

export function unequipSkill(equipped: string[], id: string): string[] {
  return equipped.filter((x) => x !== id);
}

// ───────── 추가 업그레이드 ─────────
export const AUGMENT_CHANCE = 0.08;
export const AUGMENT_PITY = 15;
export const MAX_AUGMENTS = 3;

/** 이번 레벨업에 추가 업그레이드가 뜨는지 (sinceLast: 마지막 발생 이후 레벨업 수) */
export function rollAugment(rng: Rng, sinceLast: number): boolean {
  return sinceLast >= AUGMENT_PITY || rng.chance(AUGMENT_CHANCE);
}

/** 스킬에 붙일 추가 효과 후보 */
export function augmentOptions(rng: Rng, def: SkillDef, current: Augment[] = []): Augment[] {
  if (def.kind === 'passive' || current.length >= MAX_AUGMENTS) return [];
  const others = STAT_KEYS.filter((k) => k !== def.stat);
  const opts: Augment[] = others.map((stat) => ({ type: 'statDamage', stat, coef: def.scaling * 0.5 }));
  opts.push({ type: 'cdOnCast', seconds: Math.round((0.2 + rng.next() * 0.2) * 10) / 10 });
  opts.push({ type: 'hitField', threshold: def.kind === 'body' ? 4 : 5, seconds: 3, power: 0.25 });
  return rng.shuffle(opts).slice(0, 3);
}

/** 같은 효과 중복 시 수치 증가 */
export function addAugment(list: Augment[], a: Augment): Augment[] {
  const out = list.map((x) => ({ ...x }));
  const same = out.find((x) => x.type === a.type && (x.type !== 'statDamage' || (a.type === 'statDamage' && x.stat === a.stat)));
  if (same && same.type === 'hitField' && a.type === 'hitField') {
    same.seconds += 1.5;
    same.power = Math.round((same.power + 0.1) * 100) / 100;
    same.threshold = Math.max(3, same.threshold - 1);
    return out;
  }
  if (same) {
    if (same.type === 'statDamage' && a.type === 'statDamage') same.coef += a.coef;
    if (same.type === 'cdOnCast' && a.type === 'cdOnCast') same.seconds = Math.round((same.seconds + a.seconds) * 10) / 10;
    return out;
  }
  if (out.length >= MAX_AUGMENTS) return out;
  return [...out, a];
}

/** 추가 효과를 반영한 피해 배수 */
export function augmentDamageMult(list: Augment[] | undefined, stats: Stats): number {
  let m = 1;
  for (const a of list ?? []) if (a.type === 'statDamage') m += Math.max(0, stats[a.stat]) * a.coef;
  return m;
}

// ───────── 스킬 판정 도우미 (T045, Phaser 없음) ─────────
export interface Pt {
  x: number;
  y: number;
}

/** 메테오 낙하 지점: 반지름 안에 적이 가장 많이 모인 적의 위치 (동률이면 용사에 가까운 쪽). 적이 없으면 null */
export function densestPoint(points: Pt[], radius: number, origin?: Pt, maxDist = Infinity): Pt | null {
  let best: Pt | null = null;
  let bestN = -1;
  let bestD = Infinity;
  const r2 = radius * radius;
  for (const p of points) {
    const d = origin ? Math.hypot(p.x - origin.x, p.y - origin.y) : 0;
    if (d > maxDist) continue;
    let n = 0;
    for (const q of points) if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= r2) n++;
    if (n > bestN || (n === bestN && d < bestD)) {
      best = p;
      bestN = n;
      bestD = d;
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

/** 대지 가르기 균열 판정: 원점에서 dir(단위 벡터) 방향 length 길이, 폭 halfWidth의 띠 안인지 (적 반지름 포함) */
export function inLineBand(p: Pt, origin: Pt, dir: Pt, length: number, halfWidth: number, radius = 0): boolean {
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  const along = dx * dir.x + dy * dir.y;
  if (along < -radius || along > length + radius) return false;
  const side = Math.abs(dx * -dir.y + dy * dir.x);
  return side <= halfWidth + radius;
}

/** 그림자 칼날 개수: 2개 + 2레벨마다 1개 */
export function shadowBladeCount(lv: number): number {
  return 2 + Math.floor(Math.max(1, lv) / 2);
}

/** 주위를 도는 칼날 n개의 위치 (t초, 초당 회전 rad) */
export function orbitPoints(center: Pt, n: number, radius: number, t: number, speed: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = t * speed + (i / n) * Math.PI * 2;
    out.push({ x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius });
  }
  return out;
}

/** 서리 고리 (T063): 둔화 시간(초)·이동 속도 배율. 보스는 절반만 느려짐 */
export function frostSlow(lv: number, boss = false): { duration: number; factor: number } {
  const l = Math.max(1, lv);
  return { duration: 1.5 + 0.25 * (l - 1), factor: boss ? 0.75 : 0.5 };
}

/** 낙뢰 (T063): 떨어지는 번개 수 — 2개 + 2레벨마다 1개 */
export function thunderCount(lv: number): number {
  return 2 + Math.floor(Math.max(1, lv) / 2);
}

/** 낙뢰 대상: 사거리 안에서 남은 HP가 많은 순으로 n명 (정예·보스를 먼저 노림) */
export function pickStrikeTargets<T extends Pt & { hp: number }>(list: T[], origin: Pt, range: number, n: number): T[] {
  return list
    .filter((e) => e.hp > 0 && Math.hypot(e.x - origin.x, e.y - origin.y) <= range)
    .sort((a, b) => b.hp - a.hp)
    .slice(0, Math.max(0, n));
}
