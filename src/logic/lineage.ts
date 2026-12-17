import type { EquipSlot, Item, ItemEffect } from '../data/equipment';
import { BAG_SIZE, effectSum, equipInto, equipmentTotals, equippedItems, freeSlotFor, type Equipment } from './equipment';
import { IMPLEMENTED_SOUL_KINDS, MAX_TRAIT_LV, TRAIT_BY_ID, traitMult, UPGRADE_BY_ID, UPGRADES, upgradeCost, upgradeValue, type SoulKind } from '../data/traits';
import { SKILL_BY_ID } from '../data/skills';
import { xpForNextLevel } from './stats';
import { generateMap, type FloorMap, type RoomType } from './map';
import type { Augment } from '../data/skills';
import { Rng } from './rng';
import { castSpeedFor, cooldownSpeedFor, evasionFor, maxHpFor, moveSpeedFor, STAT_KEYS, type Stats } from './stats';
import type { SkillLevels } from './skills';

export const SAVE_VERSION = 10;
/** 가보함에서 한 번에 들고 갈 수 있는 수 [제안] */
export const VAULT_CARRY = 2;

export type Gender = 'm' | 'f';
export type GenderPref = 'random' | Gender;
export const BASE_HEIRLOOM_LOSS = 0.4;

export interface Grave {
  name: string;
  generation: number;
  floor: number;
  level: number;
  cause: string;
  /** 마왕을 토벌하고 무사히 귀환 (오너 2026-12-14) */
  victory?: boolean;
  gender?: 'm' | 'f';
}

export interface Legacy {
  version: number;
  familyName: string;
  generation: number;
  souls: number;
  upgrades: Record<string, number>;
  /** 보관 중인 가보 (아이템 id) */
  vault: Item[];
  /** 계승되는 저주·축복 id */
  traits: string[];
  /** 저주·축복 강화 단계 (없으면 1) */
  traitLv?: Record<string, number>;
  graves: Grave[];
  /** 다음 세대가 바로 장착할 가보 */
  pendingHeirloom: Item | null;
  seedCounter: number;
  /** 출발 연출에서 배웅하는 아이의 성별 = 다음 세대 용사 성별 (GDD 2.1) */
  nextHeirGender: Gender | null;
  /** 영혼 트리로 다음 용사에게 넘어갈 것 (스탯·금화·경험치·비전 스킬) */
  carry?: Carry;
  /** 몬스터 도감 (T085): 가문 전체 몹별 처치 수 */
  kills?: Record<string, number>;
  /** 쓰러질 때 잃어버린 가보 (최근 것 최대 5개) — 움직이는 초상화 이벤트로 되찾을 수 있음 (T072) */
  lostHeirlooms?: Item[];
  /** 가문 깃발(T072): 다음 세대가 들고 출발할 금화 — 계승 때 carry.gold에 더해지고 비워짐 */
  bannerGold?: number;
}

export interface Carry {
  stats?: Partial<Stats>;
  gold?: number;
  xp?: number;
  skill?: CarriedSkill | null;
  /** 보존할 스킬 후보 (영혼 '비전 고르기' — 출발 전에 하나 고른다) */
  skillOptions?: CarriedSkill[];
}

/** 보존된 스킬: 레벨·추가 효과(트리) 그대로 (오너 2026-12-13) */
export interface CarriedSkill {
  id: string;
  lv: number;
  augments?: Augment[];
  /** 이번 용사가 배워서 이어받았는지 */
  awakened?: boolean;
}

export interface Hero {
  name: string;
  gender: Gender;
  generation: number;
  base: Stats;
  level: number;
  xp: number;
  hp: number;
  skills: SkillLevels;
  /** 장착 중인 스킬 (패시브 제외) */
  equipped: string[];
  /** 스킬별 추가 업그레이드 */
  augments: Record<string, Augment[]>;
  equipment: Equipment;
  /** 가방 (장착하지 않은 장비) */
  bag?: Item[];
  /** 이번 세대가 물려받은 가보 아이템 id — 장착한 채 사망하면 소실 위험 */
  /** 물려받은 가보의 uid */
  heirloomEquipped: string | null;
  /** 출발 전 가보함에서 꺼내 온 가보 uid — 사망 시 소실 위험, 살아남으면 가보함으로 돌아감 */
  heirlooms?: string[];
  /** 시작 스탯 (레벨업으로 올린 양 계산용 — 영혼 '가문의 기억') */
  startBase?: Stats;
  /**
   * 가문 비전 스킬 (오너 2026-12-13): 지난 용사가 보존한 스킬. 이번 용사가 그 스킬을 배우는(해제하는) 순간
   * 레벨·추가 효과를 이어받는다. 배우기 전엔 없고, 못 배우고 죽으면 사라진다.
   */
  legacySkill?: CarriedSkill | null;
  /** 이벤트 버프/약화: 남은 전투 수만큼 유지 */
  buffs?: Buff[];
  /** 이번 판 최대 HP 추가분 (선조의 석상 등 이벤트, T072). 다음 세대로 안 넘어감 */
  bonusHp?: number;
  /** 병에 담은 요정: 다음 사망 1회 방지 (길 잃은 요정 이벤트, T072) */
  fairy?: boolean;
  /** 이번 판 스킬 재사용 대기 감소 비율 (마력 수정 이벤트, T072) */
  cdBonus?: number;
  /** 악마의 계약서에 서명함: 이번 판 주는 피해 ×PACT_DMG, 쓰러지면 이번 판 영혼 0 (T072) */
  pact?: boolean;
  /** 레벨업에서 마지막으로 고른 스킬 (메아리 동굴 이벤트, T072) */
  lastSkill?: string;
  /** (폐기) 외형 — 용사는 항상 인간 */
  look?: string;
}

export type BuffId = 'might' | 'swift' | 'ward' | 'weak' | 'frail' | 'tipsy' | 'escort' | 'drum' | 'bloodmoon';
export interface Buff {
  id: BuffId;
  battles: number;
}
/** 이벤트 버프 표 (전투 방 N번 동안) */
export const BUFFS: Record<BuffId, { name: string; desc: string; good: boolean; dmg?: number; speed?: number; taken?: number; mobs?: number; xp?: number }> = {
  might: { name: '투지', desc: '주는 피해 +25%', good: true, dmg: 1.25 },
  swift: { name: '신속', desc: '이동 속도 +20%', good: true, speed: 1.2 },
  ward: { name: '가호', desc: '받는 피해 -25%', good: true, taken: 0.75 },
  weak: { name: '쇠약', desc: '주는 피해 -20%', good: false, dmg: 0.8 },
  frail: { name: '상처', desc: '받는 피해 +25%', good: false, taken: 1.25 },
  tipsy: { name: '취기', desc: '이동 속도 -20%', good: false, speed: 0.8 },
  escort: { name: '아이 호위', desc: '받는 피해 +30%', good: false, taken: 1.3 },
  /** 전쟁 북(T072): 몰려오는 적 2배·경험치 2배 — 보스전은 적 수 그대로 */
  drum: { name: '전쟁 북', desc: '적 수 2배 · 경험치 2배', good: true, mobs: 2, xp: 2 },
  /** 핏빛 달(T072): 전투 3번 동안 적 수 1.5배·경험치 1.5배 */
  bloodmoon: { name: '핏빛 달', desc: '적 수 1.5배 · 경험치 1.5배', good: true, mobs: 1.5, xp: 1.5 },
};

/** 악마의 계약서(T072): 주는 피해 배율 */
export const PACT_DMG = 1.5;

export function addBuff(hero: Hero, id: BuffId, battles: number): void {
  const list = (hero.buffs ??= []);
  const b = list.find((x) => x.id === id);
  if (b) b.battles = Math.max(b.battles, battles);
  else list.push({ id, battles });
}

/** 전투 방이 끝날 때 버프 1회 소모 */
export function tickBuffs(hero: Hero): void {
  hero.buffs = (hero.buffs ?? []).map((b) => ({ ...b, battles: b.battles - 1 })).filter((b) => b.battles > 0);
}

export interface Run {
  hero: Hero;
  floor: number;
  map: FloorMap;
  currentNode: string | null;
  gold: number;
  soulsThisRun: number;
  roomsCleared: number;
  /** 마지막 추가 업그레이드 이후 레벨업 수 */
  augmentSince: number;
  /** 시작 스킬을 골랐는지 */
  starterChosen: boolean;
  /** 출발 전 가보함을 확인했는지 */
  vaultChecked?: boolean;
  /** 이번 판에서 본 이야기 이벤트 (중복 방지) */
  seenEvents?: string[];
  /** 상점 저주 해주 구매 횟수 (살 때마다 비싸짐) */
  cleanses?: number;
  /** 마왕 토벌 보상: 고른 장비·스킬 (오너 2026-12-14) */
  victoryPick?: { itemUid?: string; skill?: CarriedSkill };
  /** 이벤트로 얻었지만 같은 부위가 차 있어 교체 여부를 물어야 하는 장비 (오너 2026-12-13) */
  pendingLoot?: Item[];
  /** 고르기 화면에 늘어놓을 장비 (무기·갑옷 거치대 — 하나 고르면 pendingLoot로) */
  pendingChoice?: Item[];
  /** 이번 판 효과 (이벤트 — events.ts RUN_MODS): 상점 할인·영혼 등불·가보 보호 */
  mods?: { shopDiscount?: number; soulBonus?: number; heirloomGuard?: number };
  /** 들어갔지만 아직 끝내지 않은 방 (T016: 이어하기 시 그 방부터 다시) */
  pendingRoom?: RoomType | null;
}

const GIVEN_M = ['철수', '돌쇠', '길동', '복남', '몽룡', '덕배', '만수', '칠복', '갑돌', '귀동', '만복', '용팔'];
const GIVEN_F = ['영희', '말순', '춘향', '순자', '옥분', '을순', '귀남', '점순', '복순', '향단', '분이', '꽃님'];

export function newLegacy(familyName = '용씨'): Legacy {
  return { version: SAVE_VERSION, familyName, generation: 1, souls: 0, upgrades: {}, vault: [], traits: [], graves: [], pendingHeirloom: null, seedCounter: 1, nextHeirGender: null };
}

export function heroName(legacy: Legacy, rng: Rng, gender: Gender = 'm'): string {
  const sur = legacy.familyName.replace(/씨$|가문$/, '') || '용';
  return `${sur}${rng.pick(gender === 'm' ? GIVEN_M : GIVEN_F)}`;
}

export function rollGender(rng: Rng, pref: GenderPref): Gender {
  return pref === 'random' ? (rng.chance(0.5) ? 'm' : 'f') : pref;
}

export const opposite = (g: Gender): Gender => (g === 'm' ? 'f' : 'm');

/** 새 세대 용사 생성. 성별은 지난 출발 때 배웅한 아이(nextHeirGender) → 없으면 설정/랜덤 */
export function createHeir(legacy: Legacy, rng: Rng, pref: GenderPref = 'random'): Hero {
  const base: Stats = { str: 5, dex: 5, int: 5 };
  // 자손마다 조금씩 다른 재능
  base[rng.pick(STAT_KEYS)] += 3;
  const all = soulValue(legacy, 'statAll');
  for (const k of STAT_KEYS) base[k] += all;
  const startBase = { ...base };
  // 영혼 '가문의 기억': 지난 용사가 올린 스탯 일부
  for (const k of STAT_KEYS) base[k] += legacy.carry?.stats?.[k] ?? 0;
  const gender: Gender = pref !== 'random' ? pref : (legacy.nextHeirGender ?? rollGender(rng, 'random'));
  // 오너 2026-12-12: 처음엔 장비 없음 (녹슨 검 지급 폐지)
  const equipment: Equipment = {};
  let heirloomEquipped: string | null = null;
  if (legacy.pendingHeirloom) {
    equipInto(equipment, legacy.pendingHeirloom);
    heirloomEquipped = legacy.pendingHeirloom.uid;
  }
  const legacySkill = legacy.carry?.skill && SKILL_BY_ID[legacy.carry.skill.id] ? { ...legacy.carry.skill, awakened: false } : null;
  const hero: Hero = { name: heroName(legacy, rng, gender), gender, generation: legacy.generation, base, startBase, level: 1, xp: legacy.carry?.xp ?? 0, hp: 0, skills: {}, equipped: [], augments: {}, equipment, bag: [], heirloomEquipped, legacySkill };
  hero.hp = deriveHero(hero, legacy).maxHp;
  return hero;
}

export function newRun(legacy: Legacy, seed: number, pref: GenderPref = 'random'): Run {
  const rng = new Rng(seed);
  const hero = createHeir(legacy, rng, pref);
  // 이번 출발에서 배웅하는 아이 = 다음 세대 용사
  legacy.nextHeirGender = rollGender(rng, pref);
  const gold = legacy.carry?.gold ?? 0;
  legacy.carry = {};
  return { hero, floor: 1, map: generateMap(seed ^ 0x9e3779b9, 1), currentNode: null, gold, soulsThisRun: 0, roomsCleared: 0, augmentSince: 0, starterChosen: false };
}

export interface Derived {
  stats: Stats;
  maxHp: number;
  speed: number;
  /** 방어력: 받는 피해를 한 대당 절대치로 감소 (장비) */
  def: number;
  /** 피해 감소 곱연산 결과: 받는 피해 배율 (장비) */
  takenMult: number;
  /** 공격력: 스킬 피해 계산에서 주스탯에 더해짐 (장비) */
  atk: number;
  goldMult: number;
  soulMult: number;
  /** 몰려오는 적 수 배율 (전쟁 북 버프) */
  enemyCountMult: number;
  /** 얻는 경험치 배율 (전쟁 북 버프) */
  xpMult: number;
  enemyHpMult: number;
  damageMult: number;
  sight: number;
  evasion: number;
  castSpeed: number;
  cdSpeed: number;
  /** 장비 고유 효과 */
  effects: ItemEffect[];
}

/** 장비·축복·저주·업그레이드·패시브를 합친 최종 수치 */
export function deriveHero(hero: Hero, legacy: Legacy): Derived {
  // 장비는 힘·민첩·지능을 직접 주지 않는다 — 세부 능력치만 (오너)
  const stats = { ...hero.base };
  const tot = equipmentTotals(hero.equipment);
  const hpFlat = soulValue(legacy, 'hpFlat') + tot.hp + (hero.bonusHp ?? 0);
  let hpMult = 1, speedMult = 1, goldMult = 1, soulMult = 1, enemyHpMult = 1, damageMult = 1, sight = 3;
  for (const tid of legacy.traits) {
    const t = TRAIT_BY_ID[tid];
    if (!t) continue;
    const lv = traitLevel(legacy, tid);
    hpMult *= traitMult(t, 'maxHpMult', lv);
    speedMult *= traitMult(t, 'speedMult', lv);
    goldMult *= traitMult(t, 'goldMult', lv);
    soulMult *= traitMult(t, 'soulMult', lv);
    enemyHpMult *= traitMult(t, 'enemyHpMult', lv);
    damageMult *= traitMult(t, 'damageMult', lv);
    sight += (t.sightDelta ?? 0) * lv;
  }
  let bDmg = 1, bSpeed = 1, bTaken = 1, bMobs = 1, bXp = 1;
  for (const b of hero.buffs ?? []) {
    const d = BUFFS[b.id];
    if (!d) continue;
    bDmg *= d.dmg ?? 1;
    bSpeed *= d.speed ?? 1;
    bTaken *= d.taken ?? 1;
    bMobs *= d.mobs ?? 1;
    bXp *= d.xp ?? 1;
  }
  return {
    stats,
    maxHp: maxHpFor(stats, hpFlat, hpMult),
    speed: moveSpeedFor(stats, speedMult) * (1 + tot.moveSpd) * bSpeed,
    def: tot.def,
    takenMult: tot.dmgRedKeep * bTaken,
    atk: tot.atk,
    goldMult,
    soulMult,
    enemyCountMult: bMobs,
    xpMult: bXp,
    enemyHpMult,
    damageMult: damageMult * tot.dmgMult * bDmg * (hero.pact ? PACT_DMG : 1),
    sight: Math.max(1, sight),
    evasion: Math.min(0.75, 1 - (1 - evasionFor(stats)) * tot.evadeKeep),
    castSpeed: castSpeedFor(stats) / tot.castKeep,
    cdSpeed: cooldownSpeedFor(stats) / tot.cdrKeep / (1 - Math.min(0.3, hero.cdBonus ?? 0)),
    effects: tot.effects,
  };
}

/** 잃어버린 가보 기억 개수 (움직이는 초상화) */
export const LOST_HEIRLOOM_MAX = 5;

/** guard: 이번 판 가보 보호 (멈춘 드워프 수레 이벤트) */
export function heirloomLossChance(legacy: Legacy, guard = 0): number {
  return Math.max(0.05, BASE_HEIRLOOM_LOSS - soulValue(legacy, 'heirloomSafe') - guard);
}

export interface DeathOutcome {
  /** 장착 가보가 소실되었는지 */
  heirloomLost: Item | null;
  /** 가보함에서 꺼내 온 가보 중 소실된 것 (heirloomLost 포함) */
  heirloomsLost: Item[];
  /** 살아남아 가보함으로 돌아간 가보 */
  heirloomsReturned: Item[];
  /** 자식에게 넘어갈 장비 — 장착+가방 중 랜덤 1개 (GDD 6.2, 오너) */
  inherited: Item | null;
  /** 영혼 '유품 고르기': 후보 여러 개 중 하나 선택 (inherited = 첫 후보) */
  candidates: Item[];
  /** 영혼 '두 번째 유품': 추가로 가보함에 들어간 장비 */
  extra: Item | null;
}

/** 사망 처리: 영혼 정산, 묘비 추가, 장착 가보 소실 판정, 계승 장비 랜덤 선택 */
export function resolveDeath(legacy: Legacy, run: Run, cause: string, rng: Rng, victory = false): DeathOutcome {
  const hero = run.hero;
  // 악마의 계약서: 쓰러지면 이번 판 영혼을 모두 빼앗김 (승리하면 그대로)
  if (!victory && hero.pact) run.soulsThisRun = 0;
  legacy.souls += run.soulsThisRun;
  legacy.graves.push({ name: hero.name, generation: hero.generation, floor: run.floor, level: hero.level, cause, ...(victory ? { victory: true } : {}), gender: hero.gender });
  let heirloomLost: Item | null = null;
  const heirloomsLost: Item[] = [];
  const heirloomsReturned: Item[] = [];
  const remove = (it: Item) => {
    for (const s of Object.keys(hero.equipment) as EquipSlot[]) if (hero.equipment[s]?.uid === it.uid) delete hero.equipment[s];
    hero.bag = (hero.bag ?? []).filter((x) => x.uid !== it.uid);
  };
  // 물려받아 장착한 가보 (계승 화면에서 '장착' 선택)
  const worn = equippedItems(hero.equipment);
  const heir = worn.find((it) => it.uid === hero.heirloomEquipped);
  if (!victory && heir && rng.chance(heirloomLossChance(legacy, run.mods?.heirloomGuard ?? 0))) {
    heirloomLost = heir;
    heirloomsLost.push(heir);
    remove(heir);
  }
  // 가보함에서 꺼내 온 가보: 소실 판정, 살아남으면 드워프가 가보함으로 되돌린다
  const carried = new Set(hero.heirlooms ?? []);
  for (const it of [...equippedItems(hero.equipment), ...(hero.bag ?? [])]) {
    if (!carried.has(it.uid)) continue;
    remove(it);
    if (!victory && rng.chance(heirloomLossChance(legacy, run.mods?.heirloomGuard ?? 0))) heirloomsLost.push(it);
    else {
      legacy.vault.push(it);
      heirloomsReturned.push(it);
    }
  }
  // 시작 장비(녹슨 검)는 물려줄 대상이 아님 — 장비를 얻기 전에 죽으면 아무것도 없다 (오너)
  const all = [...equippedItems(hero.equipment), ...(hero.bag ?? [])].filter((x) => !isStarterItem(x));
  const pickN = Math.max(1, soulValue(legacy, 'heirChoice'));
  // 마왕 토벌: 고른 장비가 확정 유품 (오너 2026-12-14)
  const vp = victory ? all.find((x) => x.uid === run.victoryPick?.itemUid) : undefined;
  const candidates = vp ? [vp] : rng.shuffle([...all]).slice(0, pickN);
  let extra: Item | null = null;
  const rest = all.filter((x) => !candidates.includes(x));
  if (!vp && rest.length && rng.chance(soulValue(legacy, 'extraHeir'))) {
    extra = rng.pick(rest);
    legacy.vault.push(extra);
  }
  if (heirloomsLost.length) legacy.lostHeirlooms = [...(legacy.lostHeirlooms ?? []), ...heirloomsLost].slice(-LOST_HEIRLOOM_MAX);
  return { heirloomLost, heirloomsLost, heirloomsReturned, inherited: candidates[0] ?? null, candidates, extra };
}

/** 영혼 노드 수치 (효과 종류별 합) */
export function soulValue(legacy: Legacy, kind: SoulKind): number {
  let v = 0;
  for (const u of UPGRADES) if (u.kind === kind) v += upgradeValue(u, legacy.upgrades[u.id] ?? 0);
  return v;
}

/** 영혼 트리 보존: 스탯·금화·경험치·비전 스킬 */
export function computeCarry(legacy: Legacy, run: Run, rng: Rng): Carry {
  const hero = run.hero;
  const carry: Carry = {};
  const keep = soulValue(legacy, 'statKeep');
  if (keep > 0 && hero.startBase) {
    carry.stats = {};
    for (const k of STAT_KEYS) carry.stats[k] = Math.floor(Math.max(0, hero.base[k] - hero.startBase[k]) * keep);
  }
  const gk = soulValue(legacy, 'goldKeep');
  if (gk > 0) carry.gold = Math.floor(run.gold * gk);
  // 가문 깃발: 이 세대가 꽂아 둔 금화
  if (legacy.bannerGold) {
    carry.gold = (carry.gold ?? 0) + legacy.bannerGold;
    delete legacy.bannerGold;
  }
  const xk = soulValue(legacy, 'xpKeep');
  if (xk > 0) {
    let total = hero.xp;
    for (let l = 1; l < hero.level; l++) total += xpForNextLevel(l);
    carry.xp = Math.floor(total * xk);
  }
  // 비전 전수 (오너 2026-12-13): 배운 스킬 중 하나를 레벨·추가 효과 그대로 보존. '비전 고르기'면 N개 중 고른다
  // 마왕 토벌: 고른 스킬은 확정 보존 (오너 2026-12-14)
  if (run.victoryPick?.skill && SKILL_BY_ID[run.victoryPick.skill.id]) {
    carry.skill = run.victoryPick.skill;
    return carry;
  }
  const sk = soulValue(legacy, 'skillKeep');
  const pool = Object.keys(hero.skills).filter((id) => SKILL_BY_ID[id] && (hero.skills[id] ?? 0) > 0);
  if (sk > 0 && pool.length && rng.chance(sk)) {
    const n = Math.max(1, soulValue(legacy, 'skillChoice'));
    const opts = rng.shuffle([...pool]).slice(0, n).map((id) => ({ id, lv: hero.skills[id], augments: (hero.augments[id] ?? []).map((a) => ({ ...a })) }));
    if (opts.length === 1) carry.skill = opts[0];
    else carry.skillOptions = opts;
  }
  return carry;
}

/**
 * 보존된 스킬 깨우기: 이번 용사가 그 스킬을 배웠으면 레벨·추가 효과를 이어받는다. 스킬을 배울 때마다 부른다.
 * 반환: 이번에 깨웠으면 그 스킬
 */
export function awakenLegacySkill(hero: Hero): CarriedSkill | null {
  const ls = hero.legacySkill;
  if (!ls || ls.awakened || !((hero.skills[ls.id] ?? 0) > 0)) return null;
  hero.skills[ls.id] = Math.max(hero.skills[ls.id], ls.lv);
  if ((ls.augments?.length ?? 0) > (hero.augments[ls.id]?.length ?? 0)) hero.augments[ls.id] = ls.augments!.map((a) => ({ ...a }));
  ls.awakened = true;
  return ls;
}

/** 가문 비전 표시 (T083): 'dormant' 아직 못 배움(배우면 이어받음) / 'awakened' 이어받아 쓰는 중 / null 비전 아님 */
export function legacySkillState(hero: Hero, id: string): 'dormant' | 'awakened' | null {
  const ls = hero.legacySkill;
  if (!ls || ls.id !== id) return null;
  return ls.awakened ? 'awakened' : 'dormant';
}

/** 계승 결정: 아이템 하나를 보관 또는 다음 세대 장착 */
/**
 * 유품은 항상 가보함에 저장된다 (오너 2026-12-12): 사망 → "가보함에 저장됨" 알림 → 출발 전 가보함에서 골라 들고 감.
 * mode 'equip'은 옛 방식 호환용 (지금은 쓰지 않음)
 */
export function bequeath(legacy: Legacy, item: Item | null, mode: 'vault' | 'equip' = 'vault'): void {
  legacy.pendingHeirloom = null;
  if (!item) return;
  if (mode === 'vault') legacy.vault.push(item);
  else legacy.pendingHeirloom = item;
}

/** 시작 장비 (녹슨 검 일반) */
export function isStarterItem(it: Item): boolean {
  return it.base === 'rusty_sword' && it.rarity === 'common';
}

export function nextGeneration(legacy: Legacy): void {
  legacy.generation += 1;
}

export function buyUpgrade(legacy: Legacy, id: string): boolean {
  const def = UPGRADE_BY_ID[id];
  if (!def || !upgradeUnlocked(legacy, id)) return false;
  const lv = legacy.upgrades[id] ?? 0;
  if (lv >= def.maxLevel) return false;
  const cost = upgradeCost(def, lv);
  if (legacy.souls < cost) return false;
  legacy.souls -= cost;
  legacy.upgrades[id] = lv + 1;
  return true;
}

/** 영혼 노드가 열렸는지: 선행 노드 레벨 충족 + 효과 구현됨 (이미 찍은 노드는 항상 열림) */
export function upgradeUnlocked(legacy: Legacy, id: string): boolean {
  const def = UPGRADE_BY_ID[id];
  if (!def || !IMPLEMENTED_SOUL_KINDS.includes(def.kind)) return false;
  if ((legacy.upgrades[id] ?? 0) > 0) return true;
  return Object.entries(def.req).every(([k, lv]) => (legacy.upgrades[k] ?? 0) >= lv);
}

/** 축복/저주 추가 (중복이면 무시) */
export function addTrait(legacy: Legacy, id: string): void {
  if (TRAIT_BY_ID[id] && !legacy.traits.includes(id)) legacy.traits.push(id);
}

export function traitLevel(legacy: Legacy, id: string): number {
  return legacy.traits.includes(id) ? (legacy.traitLv?.[id] ?? 1) : 0;
}

/** 저주·축복 제거 */
export function removeTrait(legacy: Legacy, id: string): void {
  legacy.traits = legacy.traits.filter((t) => t !== id);
  if (legacy.traitLv) delete legacy.traitLv[id];
}

/** 저주·축복 강화 (최대 단계면 false) */
export function upgradeTrait(legacy: Legacy, id: string): boolean {
  const lv = traitLevel(legacy, id);
  if (lv <= 0 || lv >= MAX_TRAIT_LV) return false;
  (legacy.traitLv ??= {})[id] = lv + 1;
  return true;
}

/** 가보함에서 꺼내 이번 용사가 들고 간다 (바로 장착, 원래 장비는 가방으로) */
export function takeFromVault(legacy: Legacy, hero: Hero, uid: string): boolean {
  const it = legacy.vault.find((x) => x.uid === uid);
  if (!it || (hero.heirlooms ?? []).length >= VAULT_CARRY) return false;
  legacy.vault = legacy.vault.filter((x) => x.uid !== uid);
  (hero.heirlooms ??= []).push(uid);
  // 가보는 바로 장착. 같은 칸에 있던 가보는 가보함으로 되돌림 (오너 2026-12-13: 장비창/창고 방식)
  const out = equipInto(hero.equipment, it);
  for (const x of out) {
    if ((hero.heirlooms ?? []).includes(x.uid)) {
      hero.heirlooms = hero.heirlooms!.filter((u) => u !== x.uid);
      legacy.vault.push(x);
    } else (hero.bag ??= []).push(x);
  }
  return true;
}

/** 가보함으로 되돌린다 (출발 전에만) */
export function returnToVault(legacy: Legacy, hero: Hero, uid: string): boolean {
  if (!(hero.heirlooms ?? []).includes(uid)) return false;
  const it = [...equippedItems(hero.equipment), ...(hero.bag ?? [])].find((x) => x.uid === uid);
  if (!it) return false;
  for (const s of Object.keys(hero.equipment) as EquipSlot[]) if (hero.equipment[s]?.uid === uid) delete hero.equipment[s];
  hero.bag = (hero.bag ?? []).filter((x) => x.uid !== uid);
  hero.heirlooms = hero.heirlooms!.filter((x) => x !== uid);
  legacy.vault.push(it);
  return true;
}

export { BAG_SIZE };

/** 장착. 원래 끼고 있던 것은 가방으로 (가방에서 꺼낸 경우 그 자리는 빠짐) */
export function equipItem(hero: Hero, item: Item, target?: EquipSlot): Item[] {
  hero.bag = (hero.bag ?? []).filter((x) => x.uid !== item.uid);
  const out = equipInto(hero.equipment, item, target);
  hero.bag.push(...out);
  return out;
}

export function unequipItem(hero: Hero, slot: EquipSlot): boolean {
  const it = hero.equipment[slot];
  hero.bag = hero.bag ?? [];
  if (!it || hero.bag.length >= BAG_SIZE) return false;
  delete hero.equipment[slot];
  hero.bag.push(it);
  return true;
}

/**
 * 장비 획득 (오너): 빈 칸이 있으면 바로 장착('equipped'), 같은 부위에 장비가 있으면 'occupied' — 교체할지 묻는다.
 */
export function pickUpItem(hero: Hero, item: Item): 'equipped' | 'occupied' {
  const slot = freeSlotFor(hero.equipment, item);
  if (slot) {
    equipItem(hero, item, slot);
    return 'equipped';
  }
  return 'occupied';
}

/**
 * 교체 (오너 2026-12-13): 새 장비를 끼우고 이전 장비는 버린다.
 * 들고 온 가보는 버리지 않고 가보함으로 되돌린다. 버려진(되돌린) 장비 목록 반환.
 */
export function replaceItem(legacy: Legacy, hero: Hero, item: Item, target?: EquipSlot): Item[] {
  hero.bag = (hero.bag ?? []).filter((x) => x.uid !== item.uid);
  const out = equipInto(hero.equipment, item, target);
  for (const x of out) {
    if ((hero.heirlooms ?? []).includes(x.uid)) {
      hero.heirlooms = hero.heirlooms!.filter((u) => u !== x.uid);
      legacy.vault.push(x);
    }
    if (hero.heirloomEquipped === x.uid) hero.heirloomEquipped = null;
  }
  return out;
}

export function addToBag(hero: Hero, item: Item): boolean {
  hero.bag = hero.bag ?? [];
  if (hero.bag.length >= BAG_SIZE) return false;
  hero.bag.push(item);
  return true;
}

/** 강화 파괴 (오너 2026-12-13): 장착 장비를 없앤다. 들고 온 가보도 사라진다 */
export function destroyEquipped(hero: Hero, uid: string): void {
  for (const k of Object.keys(hero.equipment) as EquipSlot[]) if (hero.equipment[k]?.uid === uid) delete hero.equipment[k];
  hero.heirlooms = (hero.heirlooms ?? []).filter((u) => u !== uid);
  if (hero.heirloomEquipped === uid) hero.heirloomEquipped = null;
  discardItem(hero, uid);
}

export function discardItem(hero: Hero, uid: string): void {
  hero.bag = (hero.bag ?? []).filter((x) => x.uid !== uid);
}

/** 방 클리어 시 아이템 회복 (GDD 4.0 — 자동 회복은 없음). 회복량 반환 */
export function applyRoomClearHeal(hero: Hero, d: Derived): number {
  const amount = d.maxHp * effectSum(d.effects, 'clearHeal');
  if (amount <= 0) return 0;
  const before = hero.hp;
  hero.hp = Math.min(d.maxHp, hero.hp + amount);
  return Math.round(hero.hp - before);
}
