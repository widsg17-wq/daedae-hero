import type { StatKey } from '../logic/stats';

/** 발동 방식 (GDD 4.1.1): 몸 기술은 큐, 주문은 캐스팅, 오라는 주기 피해, 패시브는 상시 */
export type SkillKind = 'body' | 'spell' | 'aura' | 'passive';

/** 실제 동작 구현 (Battle 씬) */
export type SkillBehavior = 'slash' | 'spin' | 'flameSlash' | 'dagger' | 'daggerStorm' | 'fireball' | 'chain' | 'aura' | 'passive';

export const KIND_NAME: Record<SkillKind, string> = { body: '몸 기술', spell: '주문', aura: '오라', passive: '패시브' };

/** 위력 배율: 몸 기술 > 주문 > 오라 (오너) */
export const KIND_POWER: Record<SkillKind, number> = { body: 1.6, spell: 1.0, aura: 0.45, passive: 0 };

/** 장착 칸 수 (제안, GDD 4.2) — 패시브는 칸 없이 상시 적용 */
export const SLOTS: Record<Exclude<SkillKind, 'passive'>, number> = { body: 3, spell: 3, aura: 2 };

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

export const SKILLS: SkillDef[] = [
  // ── 힘 계열: 좁고 느리고 강함 ──
  { id: 'slash', name: '검기 베기', desc: '바라보는 방향을 크게 벤다.', kind: 'body', behavior: 'slash', stat: 'str', scaling: 0.04, base: 11, cooldown: 1.3, castTime: 0.45, maxLevel: 5, starter: true, icon: 'weapon_rusty_sword', family: ['str'] },
  { id: 'spin', name: '회전베기', desc: '주변의 모든 적을 벤다.', kind: 'body', behavior: 'spin', stat: 'str', scaling: 0.045, base: 13, cooldown: 2.6, castTime: 0.7, maxLevel: 5, req: { skills: { slash: 3 } }, icon: 'weapon_knight_sword', family: ['str'] },
  // ── 민첩 계열: 중간 범위, 빠름, 다단 히트 ──
  { id: 'dagger', name: '투척 단검', desc: '가까운 적에게 단검을 연달아 던진다.', kind: 'spell', behavior: 'dagger', stat: 'dex', scaling: 0.035, base: 5, cooldown: 0.9, castTime: 0.15, maxLevel: 5, starter: true, icon: 'weapon_knife', family: ['dex'] },
  { id: 'daggerStorm', name: '단검 난무', desc: '사방으로 단검을 흩뿌린다.', kind: 'spell', behavior: 'daggerStorm', stat: 'dex', scaling: 0.035, base: 5, cooldown: 2.4, castTime: 0.3, maxLevel: 5, req: { skills: { dagger: 3 } }, icon: 'weapon_throwing_axe', family: ['dex'] },
  // ── 지능 계열: 넓은 범위, 중간 속도 ──
  { id: 'fireball', name: '화염구', desc: '적에게 날아가 넓게 폭발한다.', kind: 'spell', behavior: 'fireball', stat: 'int', scaling: 0.04, base: 12, cooldown: 2.0, castTime: 0.4, maxLevel: 5, starter: true, icon: 'weapon_red_magic_staff', family: ['int'] },
  { id: 'chain', name: '연쇄 번개', desc: '번개가 적 사이를 튀어 다닌다. 민첩이 높으면 두 번 시전될 수 있다.', kind: 'spell', behavior: 'chain', stat: 'int', scaling: 0.035, base: 9, cooldown: 2.2, castTime: 0.35, maxLevel: 5, req: { skills: { fireball: 2 } }, secondary: [{ stat: 'dex', effect: 'doubleCast', per: 0.004, max: 0.5 }], icon: 'weapon_green_magic_staff', family: ['int', 'dex'] },
  { id: 'aura', name: '성광 오라', desc: '주기적으로 주변을 성스러운 빛으로 태운다.', kind: 'aura', behavior: 'aura', stat: 'int', scaling: 0.03, base: 8, cooldown: 1.2, castTime: 0, maxLevel: 5, icon: 'flask_big_yellow', family: ['int'] },
  // ── 복합: 선행 스킬 계열 상속 (힘 피해 + 지능 범위) ──
  { id: 'flameSlash', name: '불꽃 검기', desc: '불을 머금은 검기. 지능이 높을수록 범위가 넓어진다.', kind: 'body', behavior: 'flameSlash', stat: 'str', scaling: 0.05, base: 16, cooldown: 1.8, castTime: 0.55, maxLevel: 5, req: { skills: { slash: 3, fireball: 3 } }, secondary: [{ stat: 'int', effect: 'range', per: 0.006 }], icon: 'weapon_lavish_sword', family: ['str', 'int'] },
  // ── 패시브 (칸 없음) ──
  { id: 'gale', name: '질풍', desc: '이동 속도 +8% (레벨당)', kind: 'passive', behavior: 'passive', stat: 'dex', scaling: 0, base: 0, cooldown: 0, castTime: 0, maxLevel: 3, icon: 'flask_green', family: ['dex'] },
  { id: 'iron', name: '강철 피부', desc: '받는 피해 -5% (레벨당)', kind: 'passive', behavior: 'passive', stat: 'str', scaling: 0, base: 0, cooldown: 0, castTime: 0, maxLevel: 3, icon: 'flask_blue', family: ['str'] },
  { id: 'magnet', name: '자석', desc: '보석 흡수 범위 +40% (레벨당)', kind: 'passive', behavior: 'passive', stat: 'int', scaling: 0, base: 0, cooldown: 0, castTime: 0, maxLevel: 3, icon: 'flask_yellow', family: ['int'] },
  // ── 조건부 치료 (GDD 4.0) ──
  { id: 'bloodOath', name: '피의 맹세', desc: '정예·보스를 쓰러뜨리면 최대 HP의 4% 회복 (레벨당)', kind: 'passive', behavior: 'passive', stat: 'str', scaling: 0, base: 0, cooldown: 0, castTime: 0, maxLevel: 3, req: { skills: { slash: 2 } }, icon: 'flask_big_red', family: ['str'] },
  { id: 'lastPrayer', name: '최후의 기도', desc: '방마다 한 번, HP 30% 이하가 되면 최대 HP의 10% 회복 (레벨당 +5%)', kind: 'passive', behavior: 'passive', stat: 'int', scaling: 0, base: 0, cooldown: 0, castTime: 0, maxLevel: 3, req: { stats: { int: 15 } }, icon: 'flask_red', family: ['int'] },
];

export const SKILL_BY_ID: Record<string, SkillDef> = Object.fromEntries(SKILLS.map((s) => [s.id, s]));

/** 추가 업그레이드 (GDD 4.2) */
export type Augment = { type: 'statDamage'; stat: StatKey; coef: number } | { type: 'cdOnCast'; seconds: number };

export function augmentText(a: Augment): string {
  const names: Record<StatKey, string> = { str: '힘', dex: '민첩', int: '지능' };
  if (a.type === 'statDamage') return `${names[a.stat]} 비례 피해 추가 (${names[a.stat]} 1당 +${(a.coef * 100).toFixed(1)}%)`;
  return `시전 시 다른 스킬 쿨다운 -${a.seconds.toFixed(1)}초`;
}
