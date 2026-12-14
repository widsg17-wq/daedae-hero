import type { StatKey } from '../logic/stats';

/**
 * 발동 방식 (GDD 4.1.1). 내부 키 → 화면 표기(오너 지정):
 * body=액션 스킬(큐), spell=자동 시전 스킬(캐스팅), passive=조건부 스킬(칸 없음)
 * 오라(패시브 스킬)는 오너 결정으로 삭제 — '여러 명 적중 시 주변 지속 피해'는 추가 업그레이드·장비 효과로 대체
 */
export type SkillKind = 'body' | 'spell' | 'passive';

/** 실제 동작 구현 (Battle 씬) */
export type SkillBehavior = 'slash' | 'spin' | 'flameSlash' | 'dagger' | 'daggerStorm' | 'fireball' | 'chain' | 'earthSplit' | 'bladeWhirl' | 'shadowBlade' | 'meteor' | 'frostNova' | 'thunder' | 'passive';

import design from './design/skills.json';

export const KIND_NAME: Record<SkillKind, string> = { body: design.kinds.body.name, spell: design.kinds.spell.name, passive: design.kinds.passive.name };

/** 위력 배율: 액션 > 자동 시전 (오너) — 기획 data/SKILLS.md */
export const KIND_POWER: Record<SkillKind, number> = { body: design.kinds.body.power, spell: design.kinds.spell.power, passive: 0 };

/** 장착 칸 수 — 조건부 스킬은 칸 없이 상시 적용 */
export const SLOTS: Record<Exclude<SkillKind, 'passive'>, number> = { body: design.kinds.body.slots, spell: design.kinds.spell.slots };

/** 코드에 구현된 동작. md에 새 동작 이름이 오면 그 스킬은 구현 전까지 게임에 나오지 않는다 */
export const IMPLEMENTED_BEHAVIORS = ['slash', 'spin', 'flameSlash', 'dagger', 'daggerStorm', 'fireball', 'chain', 'earthSplit', 'bladeWhirl', 'shadowBlade', 'meteor', 'frostNova', 'thunder', 'passive'] as const;

export interface SecondaryEffect {
  stat: StatKey;
  /** range: 범위 배수 +per×스탯 / doubleCast: 두 번 시전 확률 per×스탯 (max까지) */
  effect: 'range' | 'doubleCast';
  per: number;
  max?: number;
}

export interface SkillReq {
  /** 이 스킬들의 레벨 하한 (여러 개면 모두 충족) */
  skills?: Record<string, number>;
  stats?: Partial<Record<StatKey, number>>;
}

export interface SkillDef {
  id: string;
  name: string;
  desc: string;
  kind: SkillKind;
  behavior: SkillBehavior;
  /** 피해 계산 주스탯 */
  stat: StatKey;
  /** 주스탯 1당 피해 계수 (스킬마다 다름, 오너) */
  scaling: number;
  base: number;
  /** 기본 쿨다운(초) */
  cooldown: number;
  /** 몸 기술: 동작 시간 / 주문: 캐스팅 시간 (초) */
  castTime: number;
  maxLevel: number;
  secondary?: SecondaryEffect[];
  req?: SkillReq;
  /** 판 시작 시 3지선다 후보 */
  starter?: boolean;
  icon: string;
  /** 계열 표시 (복합 스킬은 선행 스킬 계열 상속) */
  family: StatKey[];
}

/** 기획 저장소 data/SKILLS.md → npm run sync-design → design/skills.json */
export const ALL_SKILLS = design.skills as unknown as (Omit<SkillDef, 'behavior'> & { behavior: string })[];
export const SKILLS: SkillDef[] = ALL_SKILLS.filter((s) => (IMPLEMENTED_BEHAVIORS as readonly string[]).includes(s.behavior)) as SkillDef[];

export const SKILL_BY_ID: Record<string, SkillDef> = Object.fromEntries(SKILLS.map((s) => [s.id, s]));

/** 추가 업그레이드 (GDD 4.2) */
export type Augment =
  | { type: 'statDamage'; stat: StatKey; coef: number }
  | { type: 'cdOnCast'; seconds: number }
  /** 한 번 시전으로 threshold명 이상 적중하면 seconds초 동안 주변 적에게 지속 피해 (스킬 피해의 power배/초) */
  | { type: 'hitField'; threshold: number; seconds: number; power: number };

export function augmentText(a: Augment): string {
  const names: Record<StatKey, string> = { str: '힘', dex: '민첩', int: '지능' };
  if (a.type === 'statDamage') return `${names[a.stat]} 비례 피해 추가 (${names[a.stat]} 1당 +${(a.coef * 100).toFixed(1)}%)`;
  if (a.type === 'hitField') return `한 번에 ${a.threshold}명 이상 적중 시 ${a.seconds.toFixed(1)}초간 주변 지속 피해 (초당 스킬 피해의 ${Math.round(a.power * 100)}%)`;
  return `시전 시 다른 스킬 쿨다운 -${a.seconds.toFixed(1)}초`;
}
