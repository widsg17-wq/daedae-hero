import type { StatKey } from '../logic/stats';

export type SkillKind =
  | 'slash' // 바라보는 방향 부채꼴 베기
  | 'spin' // 주변 전체 베기
  | 'dagger' // 가장 가까운 적에게 투척
  | 'fireball' // 투사체 + 착탄 폭발
  | 'aura' // 주기적 주변 피해
  | 'passive';

export interface SkillReq {
  /** 이 스킬들의 레벨 하한 */
  skills?: Record<string, number>;
  /** 스탯 하한 */
  stats?: Partial<Record<StatKey, number>>;
}

export interface SkillDef {
  id: string;
  name: string;
  desc: string;
  stat: StatKey;
  kind: SkillKind;
  maxLevel: number;
  /** 기본 피해 (passive는 0) */
  base: number;
  /** 기본 쿨다운(초) */
  cooldown: number;
  /** 숨겨진 트리 선행 조건 — 유저에게 보이지 않음 */
  req?: SkillReq;
  /** 아이콘으로 쓸 아틀라스 프레임 */
  icon: string;
}

export const SKILLS: SkillDef[] = [
  { id: 'slash', name: '검기 베기', desc: '바라보는 방향을 크게 벤다.', stat: 'str', kind: 'slash', maxLevel: 5, base: 9, cooldown: 1.0, icon: 'weapon_rusty_sword' },
  { id: 'spin', name: '회전베기', desc: '주변의 모든 적을 벤다.', stat: 'str', kind: 'spin', maxLevel: 5, base: 11, cooldown: 2.2, icon: 'weapon_knight_sword', req: { skills: { slash: 3 } } },
  { id: 'dagger', name: '투척 단검', desc: '가장 가까운 적에게 단검을 던진다.', stat: 'dex', kind: 'dagger', maxLevel: 5, base: 6, cooldown: 0.8, icon: 'weapon_knife' },
  { id: 'fireball', name: '화염구', desc: '적에게 날아가 폭발한다.', stat: 'int', kind: 'fireball', maxLevel: 5, base: 12, cooldown: 1.8, icon: 'weapon_red_magic_staff' },
  { id: 'aura', name: '성광 오라', desc: '주기적으로 주변을 성스러운 빛으로 태운다.', stat: 'fai', kind: 'aura', maxLevel: 5, base: 5, cooldown: 1.2, icon: 'flask_big_yellow' },
  { id: 'gale', name: '질풍', desc: '이동 속도 +10% (레벨당)', stat: 'dex', kind: 'passive', maxLevel: 3, base: 0, cooldown: 0, icon: 'flask_green' },
  { id: 'iron', name: '강철 피부', desc: '받는 피해 -6% (레벨당)', stat: 'vit', kind: 'passive', maxLevel: 3, base: 0, cooldown: 0, icon: 'flask_blue' },
  { id: 'magnet', name: '자석', desc: '보석 흡수 범위 +40% (레벨당)', stat: 'int', kind: 'passive', maxLevel: 3, base: 0, cooldown: 0, icon: 'flask_yellow' },
];

export const SKILL_BY_ID: Record<string, SkillDef> = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
