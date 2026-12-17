/**
 * 이야기 이벤트·인카운터 규칙 (오너 2026-12-12)
 * - 스탯 판정: 기준 스탯이 '확정치' 이상이면 100% 성공, 모자라면 낮은 확률 (최대 60%)
 * - 가장 높은 스탯에 따라 결과가 갈리는 선택지
 * - 보상: 금화·HP·스탯·스킬 레벨업·새 스킬·장비·경험치·버프·축복·저주·영혼, 그리고 전투로 이어지는 선택
 */
import { isPct, itemName, RARITY_INFO, type Item, type ItemCategory, type Rarity, type SubStat } from '../data/equipment';
import { ENEMIES } from '../data/enemies';
import { SKILL_BY_ID } from '../data/skills';
import { MAX_TRAIT_LV, TRAIT_BY_ID, TRAITS } from '../data/traits';
import { equippedItems, generateItem, rarityUpTarget, rerollItem, rollRarity, upgradeRarity, wornIds } from './equipment';
import { applyPlus, FORGE_MAX } from './forge';
import { addBuff, awakenLegacySkill, addTrait, BUFFS, deriveHero, PACT_DMG, removeTrait, traitLevel, upgradeTrait, type BuffId, type Grave, type Hero, type Legacy, type Run } from './lineage';
import { choicesFrom, narrowNext, skipAhead } from './map';
import type { Rng } from './rng';
import { equipSkill, hasFreeSlot, offerSkills } from './skills';
import { STAT_KEYS, xpForNextLevel, type StatKey } from './stats';

export type Reward =
  | { t: 'gold'; n: number }
  /** 최대 HP 비율만큼 회복(+) 또는 피해(−). 피해로는 죽지 않음 (최소 1) */
  | { t: 'hp'; ratio: number }
  | { t: 'stat'; stat: StatKey | 'top' | 'random'; n: number }
  | { t: 'skillUp'; n?: number }
  | { t: 'newSkill' }
  | { t: 'item'; rarity?: Rarity; category?: ItemCategory; minRarity?: Rarity }
  /** 다음 레벨 경험치의 비율 */
  | { t: 'xp'; levels: number }
  | { t: 'buff'; id: BuffId; battles: number }
  | { t: 'blessing' }
  | { t: 'curse' }
  /** perGen: 세대마다 더 주는 영혼 (n + perGen × (세대 − 1)) */
  | { t: 'souls'; n: number; perGen?: number }
  | { t: 'removeCurse' }
  /** 저주 하나의 단계 1 감소 (가장 짙은 것부터, 1단계면 사라짐) */
  | { t: 'easeCurse' }
  /** 착용 중인 장비 하나의 옵션을 다시 굴림 (녹슨 모루) */
  | { t: 'reforge' }
  /** 축복 하나가 사라지고 저주 하나가 새겨짐 (저주받은 거울) */
  | { t: 'flipBlessing' }
  /** 가보함 장비 하나 강화 단계 +1, 실패·파괴 없음 (떠돌이 드워프 행상) */
  | { t: 'vaultUp' }
  /** 선대 망령의 축복: 가장 최근에 쓰러진 선조의 사인에 맞는 축복 (ancestorBlessing 참고) */
  | { t: 'ancestorBlessing' }
  /** 지금 가진 금화의 비율만큼 잃음(−) 또는 얻음(+) (마왕의 세리) */
  | { t: 'goldPct'; ratio: number }
  /** 축복 하나가 사라짐 — 가장 옅은 것부터 (저울 상인에게 팔기) */
  | { t: 'loseBlessing' }
  /** 착용 무기 하나의 희귀도 한 단계 상승 — 희귀도 낮은 무기부터 (대장장이 유령) */
  | { t: 'rarityUp' }
  /** 이번 판 최대 HP +n (perGen: 세대마다 더, n + perGen × (세대 − 1)). 늘어난 만큼 HP도 채움 (선조의 석상) */
  | { t: 'maxHp'; n: number; perGen?: number }
  /** 요정을 병에 담음: 다음 사망 1회 방지 (길 잃은 요정) */
  | { t: 'fairy' }
  /** 장비 n개(기본 3)를 늘어놓고 하나만 고르게 함 — 결과 화면 전에 고르기 화면 (무기·갑옷 거치대) */
  | { t: 'pickItem'; group: RackGroup; n?: number; minRarity?: Rarity }
  /** 특정 축복·저주를 새기거나(없으면) 한 단계 짙게 (최대 단계면 다른 같은 종류) */
  | { t: 'trait'; id: string }
  /** 이번 판 동안 유지되는 효과 더하기 (상점 할인·영혼 획득·재사용 대기·가보 보호 — RUN_MODS 참고) */
  | { t: 'runMod'; key: RunModKey; n: number }
  /** 스탯 재분배 (은둔자): focus = 가장 낮은 스탯의 ratio만큼을 가장 높은 스탯으로, balance = 가장 높은 스탯의 ratio만큼을 나머지 둘로 */
  | { t: 'respec'; mode: 'focus' | 'balance'; ratio: number }
  /** 이번 판 최대 HP를 지금 최대 HP의 비율만큼 깎음(−) 또는 늘림(+) (악마 상인) */
  | { t: 'maxHpPct'; ratio: number }
  /** 지도에서 지금 보이는 곳 너머 n열까지 방 종류 공개 — 이번 층만 (점괘 뼈) */
  | { t: 'reveal'; cols: number }
  /** 잃어버린 가보 하나를 되찾음 — 가장 최근 것, 장비 획득 화면으로 (움직이는 초상화) */
  | { t: 'recoverLost' }
  /** 지도에서 연결된 길을 따라 n열 앞으로 건너뜀 — 건너뛴 방의 보상은 없음. 'boss' = 보스 바로 앞 방을 고르는 자리까지 (차원문·문지기 해골) */
  | { t: 'skip'; cols: number | 'boss' }
  /** 축복 하나를 n단계 짙게 — 덜 짙은 것부터, 짙게 할 축복이 없으면 새 축복을 받고 남은 단계만큼 짙게 (사슬에 묶인 천사) */
  | { t: 'blessUp'; n: number }
  /** 마지막으로 고른 스킬(없으면 장착 중 가장 높은 레벨) 레벨 ±1 — 1 아래로는 안 내려감 (메아리 동굴) */
  | { t: 'echoSkill'; d: 1 | -1 }
  /** 가보함에서 가장 값싼 가보를 내주고 한 단계 높은 희귀도 장비, legendaryP 확률로 전설 (도굴꾼) */
  | { t: 'vaultTrade'; legendaryP: number }
  /** 다음 방 선택지가 하나로 좁혀짐 — 이어진 방 중 무작위 하나만 (독 늪·수련 허수아비) */
  | { t: 'narrow' }
  /** 가문 깃발: 다음 세대가 금화 n(층 배율)을 들고 출발 — 쓰러지든 이기든 (BANNER_MAX까지 쌓임) */
  | { t: 'banner'; n: number }
  /** 들고 온 가보 하나 강화 단계 +n (실패·파괴 없음, 최대 단계까지) — 강화 단계 낮은 것부터 (가보의 울림) */
  | { t: 'heirloomUp'; n: number }
  /** 악마의 계약: 이번 판 주는 피해 +50%, 쓰러지면 이번 판 영혼 0 (악마의 계약서) */
  | { t: 'pact' }
  /** 일정 확률로만 주는 보상 (확률은 선택지에 표시) */
  | { t: 'chance'; p: number; yes: Reward[]; no?: Reward[]; yesText?: string; noText?: string };

export type RackGroup = 'weapon' | 'armor';

/**
 * 이번 판 효과 (T072 run 상태 묶음). 값은 비율(0.3 = 30%).
 * shopDiscount: 다음 상점 한 번 모든 상품 할인 (갇힌 포로) — 겹치면 큰 쪽
 * soulBonus: 전투에서 줍는 영혼 +% (영혼 등불) — 더해짐
 * cdBonus: 스킬 재사용 대기 −% (마력 수정) — 더해짐
 * heirloomGuard: 사망 시 가보 소실 확률 −%p (멈춘 드워프 수레) — 더해짐
 */
export type RunModKey = 'shopDiscount' | 'soulBonus' | 'cdBonus' | 'heirloomGuard';
export const RUN_MODS: Record<RunModKey, { name: string; cap: number; desc: (n: number) => string; stack: boolean }> = {
  shopDiscount: { name: '상점 할인', cap: 0.5, stack: false, desc: (n) => `다음 상점 ${pct(n)}% 할인` },
  soulBonus: { name: '영혼 등불', cap: 1, stack: true, desc: (n) => `전투에서 얻는 영혼 +${pct(n)}% (이번 판)` },
  cdBonus: { name: '마력 공명', cap: 0.3, stack: true, desc: (n) => `스킬 재사용 대기 −${pct(n)}% (이번 판)` },
  heirloomGuard: { name: '가보 보호', cap: 0.3, stack: true, desc: (n) => `쓰러질 때 가보 소실 확률 −${pct(n)}%p (이번 판)` },
};
const pct = (n: number) => Math.round(n * 100);

export function getRunMod(run: Run, key: RunModKey): number {
  return key === 'cdBonus' ? (run.hero.cdBonus ?? 0) : (run.mods?.[key] ?? 0);
}

/** 이번 판 효과 더하기 → 적용된 값 */
export function addRunMod(run: Run, key: RunModKey, n: number): number {
  const def = RUN_MODS[key];
  const cur = getRunMod(run, key);
  const v = Math.min(def.cap, def.stack ? cur + n : Math.max(cur, n));
  if (key === 'cdBonus') run.hero.cdBonus = v;
  else (run.mods ??= {})[key] = v;
  return v;
}

/** HUD에 보일 이번 판 효과 목록 */
export function activeRunMods(run: Run): Array<{ key: RunModKey; name: string; value: number; desc: string }> {
  return (Object.keys(RUN_MODS) as RunModKey[])
    .map((key) => ({ key, value: getRunMod(run, key) }))
    .filter((m) => m.value > 0)
    .map((m) => ({ ...m, name: RUN_MODS[m.key].name, desc: RUN_MODS[m.key].desc(m.value) }));
}

/** 상점에 들어갈 때 할인을 꺼내 씀 (한 번만) */
export function takeShopDiscount(run: Run): number {
  const d = run.mods?.shopDiscount ?? 0;
  if (run.mods) delete run.mods.shopDiscount;
  return d;
}

export const discounted = (price: number, d: number) => (d > 0 ? Math.max(1, Math.round(price * (1 - d))) : price);

/**
 * 스탯 재분배 (은둔자 #106). startBase도 같이 옮겨 '가문의 기억'(레벨업으로 올린 양 계승)이 부풀지 않게 한다.
 * 어떤 스탯도 1 아래로 내려가지 않는다. 옮긴 양 표시용 변화를 돌려줌.
 */
export function respecStats(hero: Hero, mode: 'focus' | 'balance', ratio: number): Partial<Record<StatKey, number>> {
  const b = hero.base;
  const keys = [...STAT_KEYS];
  const top = keys.reduce((a, k) => (b[k] > b[a] ? k : a), keys[0]);
  const low = keys.reduce((a, k) => (b[k] < b[a] ? k : a), keys[0]);
  const delta: Partial<Record<StatKey, number>> = {};
  const move = (from: StatKey, to: StatKey, n: number) => {
    if (n <= 0) return;
    b[from] -= n;
    b[to] += n;
    if (hero.startBase) {
      hero.startBase[from] -= n;
      hero.startBase[to] += n;
    }
    delta[from] = (delta[from] ?? 0) - n;
    delta[to] = (delta[to] ?? 0) + n;
  };
  if (top === low) return delta;
  if (mode === 'focus') move(low, top, Math.min(b[low] - 1, Math.max(1, Math.floor(b[low] * ratio))));
  else {
    const n = Math.min(b[top] - 1, Math.max(2, Math.floor(b[top] * ratio)));
    const others = keys.filter((k) => k !== top).sort((x, y) => b[x] - b[y]);
    const half = Math.ceil(n / 2);
    move(top, others[0], half);
    move(top, others[1], n - half);
  }
  return delta;
}
const RACK_CATEGORIES: Record<RackGroup, ItemCategory[]> = {
  weapon: ['weapon1h', 'weapon2h'],
  armor: ['helmet', 'chest', 'legs', 'gloves', 'boots'],
};

/**
 * 거치대에 걸린 장비 n개: 서로 다른 장비(가능하면 다른 부위), 착용 중인 것은 빼고, 희귀도는 보통 굴림(최소 minRarity)
 */
export function rackItems(rng: Rng, floor: number, group: RackGroup, exclude: string[], n = 3, minRarity?: Rarity): Item[] {
  const order: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
  const cats = rng.shuffle([...RACK_CATEGORIES[group]]);
  const out: Item[] = [];
  const ex = [...exclude];
  for (let i = 0; i < n; i++) {
    let rarity = rollRarity(rng);
    if (minRarity && order.indexOf(rarity) < order.indexOf(minRarity)) rarity = minRarity;
    const it = generateItem(rng, floor, rarity, { category: cats[i % cats.length], exclude: ex });
    ex.push(it.base);
    out.push(it);
  }
  return out;
}

/** 선택지가 전투로 이어질 때 */
export interface EventBattle {
  kind: 'battle' | 'elite';
  /** 이 전투에 나오는 몹 id (오너: 해당하는 몹만 나오고 다 잡아야 끝남, 시간 제한 없음). 비우면 그 층 출현표 */
  mobs?: string[];
  /** 몹 수 (기본: 층·방 위치에 따라) */
  count?: number;
  /** 정예로 나올 적 id (기본 오거) */
  elite?: string;
  /** 이기면 받는 보상 */
  reward: Reward[];
  winText: string;
}

export interface Outcome {
  text: string;
  rewards?: Reward[];
  battle?: EventBattle;
}

export interface EventOption {
  label: string;
  /** 선택 비용 (금화가 모자라면 선택 불가, 1층 기준 — 층마다 커짐) */
  gold?: number;
  /** 선택 비용: 이번 판에 모은 영혼 (모자라면 선택 불가, 1층 기준 — 층마다 커짐) */
  souls?: number;
  /** 스탯 판정 (확정치는 1층 기준, 층마다 커짐) */
  check?: { stat: StatKey; sure: number; text?: string };
  success?: Outcome;
  fail?: Outcome;
  /** 판정 없는 결과 (roll이 있으면 어느 갈래에도 안 걸렸을 때) */
  result?: Outcome;
  /** 확률 갈래: 위에서부터 p씩 차지, 남은 확률은 result (확률은 선택지 이름에 표시) */
  roll?: Array<Outcome & { p: number }>;
  /** 가장 높은 스탯에 따라 다른 결과 */
  byTopStat?: Partial<Record<StatKey, Outcome>>;
  /** 보일 조건 */
  when?: (ctx: EventCtx) => boolean;
}

export interface StoryEvent {
  id: string;
  kind: 'encounter' | 'event';
  title: string;
  sprite: string;
  desc: string;
  options: EventOption[];
  /** 등장 조건 */
  when?: (ctx: EventCtx) => boolean;
  /** 이 층부터 */
  minFloor?: number;
  /** '그냥 지나간다' 자동 추가 안 함 — 비용 없이 항상 고를 수 있는 선택지가 떠나기를 대신할 때 (마왕의 세리: 세금을 낸다) */
  noLeave?: boolean;
}

export interface EventCtx {
  run: Run;
  legacy: Legacy;
  rng: Rng;
}

export const STAT_NAME: Record<StatKey, string> = { str: '힘', dex: '민첩', int: '지능' };

/** 확정치: 1층 기준값 × (1 + 1.2 × (층 − 1)) — 레벨업으로 스탯이 크게 오르므로 층마다 키움 */
export function sureValue(base: number, floor: number): number {
  return Math.round(base * (1 + 1.2 * (Math.max(1, Math.min(floor, 4)) - 1)));
}

/** 성공 확률: 확정치 이상이면 100%, 아니면 10% + (스탯/확정치) × 50% (최대 60%) */
export function checkChance(stat: number, sure: number): number {
  if (stat >= sure) return 1;
  return Math.min(0.6, 0.1 + 0.5 * Math.max(0, stat / sure));
}

export function topStat(stats: Record<StatKey, number>): StatKey {
  return STAT_KEYS.reduce((a, k) => (stats[k] > stats[a] ? k : a), STAT_KEYS[0]);
}

/** 금화·영혼·경험치 보상은 층에 따라 커짐 */
const floorScale = (floor: number) => 1 + 0.6 * (Math.max(1, floor) - 1);

/** 선택지 라벨 뒤에 붙는 설명: 비용·판정 확률 */
export function optionLabel(o: EventOption, ctx: EventCtx): string {
  const parts: string[] = [];
  if (o.gold) parts.push(`금화 ${scaledGold(o.gold, ctx.run.floor)}`);
  if (o.souls) parts.push(`영혼 ${scaledSouls(o.souls, ctx.run.floor)}`);
  if (o.check) {
    const d = deriveHero(ctx.run.hero, ctx.legacy);
    const sure = sureValue(o.check.sure, ctx.run.floor);
    const p = checkChance(d.stats[o.check.stat], sure);
    parts.push(p >= 1 ? `${STAT_NAME[o.check.stat]} ${sure} 이상 — 확정` : `${STAT_NAME[o.check.stat]} ${sure} 이상이면 확정 · 지금 ${Math.round(p * 100)}%`);
  }
  if (o.byTopStat) parts.push('가장 높은 스탯에 따라 결과가 다름');
  return parts.length ? `${o.label}  (${parts.join(' · ')})` : o.label;
}

export const scaledGold = (n: number, floor: number) => Math.round(n * floorScale(floor));
export const scaledSouls = (n: number, floor: number) => Math.round(n * floorScale(floor));

/** 새 축복·저주. 더 얻을 게 없으면 가진 것 하나가 강화 */
export function gainTrait(legacy: Legacy, rng: Rng, kind: 'blessing' | 'curse'): string {
  const word = kind === 'curse' ? '저주' : '축복';
  const fresh = TRAITS.filter((t) => t.kind === kind && !legacy.traits.includes(t.id));
  if (fresh.length) {
    const t = rng.pick(fresh);
    addTrait(legacy, t.id);
    return `${word} [${t.name}]이(가) 가문의 피에 새겨졌다.`;
  }
  const up = TRAITS.filter((t) => t.kind === kind && legacy.traits.includes(t.id) && traitLevel(legacy, t.id) < MAX_TRAIT_LV);
  if (up.length) {
    const t = rng.pick(up);
    upgradeTrait(legacy, t.id);
    return `${word} [${t.name}]이(가) 더 짙어졌다.`;
  }
  return '';
}

/** 보상 적용 → 결과 문장들 */
export function applyRewards(ctx: EventCtx, rewards: Reward[]): string[] {
  const { run, legacy, rng } = ctx;
  const h = run.hero;
  const out: string[] = [];
  for (const r of rewards) {
    switch (r.t) {
      case 'gold': {
        const n = scaledGold(Math.abs(r.n), run.floor) * Math.sign(r.n);
        run.gold = Math.max(0, run.gold + n);
        out.push(n >= 0 ? `금화 +${n}` : `금화 ${n}`);
        break;
      }
      case 'hp': {
        const max = deriveHero(h, legacy).maxHp;
        const before = h.hp;
        h.hp = Math.max(1, Math.min(max, h.hp + max * r.ratio));
        const d = Math.round(h.hp - before);
        out.push(d >= 0 ? `HP +${d}` : `HP ${d}`);
        break;
      }
      case 'stat': {
        const d = deriveHero(h, legacy);
        const k = r.stat === 'top' ? topStat(d.stats) : r.stat === 'random' ? rng.pick(STAT_KEYS) : r.stat;
        h.base[k] += r.n;
        out.push(`${STAT_NAME[k]} ${r.n > 0 ? '+' : ''}${r.n}`);
        break;
      }
      case 'skillUp': {
        const owned = Object.keys(h.skills).filter((id) => SKILL_BY_ID[id] && h.skills[id] < SKILL_BY_ID[id].maxLevel);
        const pref = owned.filter((id) => h.equipped.includes(id));
        const pool = pref.length ? pref : owned;
        if (!pool.length) {
          out.push('더 강해질 스킬이 없다 — 경험치로 대신 받았다');
          out.push(...applyRewards(ctx, [{ t: 'xp', levels: 0.8 }]));
          break;
        }
        const id = rng.pick(pool);
        h.skills[id] = Math.min(SKILL_BY_ID[id].maxLevel, h.skills[id] + (r.n ?? 1));
        awakenLegacySkill(h);
        out.push(`[${SKILL_BY_ID[id].name}] Lv.${h.skills[id]}`);
        break;
      }
      case 'newSkill': {
        const d = deriveHero(h, legacy);
        const cands = offerSkills(rng, h.skills, h.equipped, d.stats, 3).filter((s) => !(h.skills[s.id] > 0));
        if (!cands.length) {
          out.push(...applyRewards(ctx, [{ t: 'skillUp' }]));
          break;
        }
        const s = cands[0];
        h.skills[s.id] = 1;
        awakenLegacySkill(h);
        if (s.kind !== 'passive' && hasFreeSlot(h.equipped, s)) h.equipped = equipSkill(h.equipped, s.id);
        out.push(`새 스킬 [${s.name}]${s.kind !== 'passive' && !h.equipped.includes(s.id) ? ' (칸이 가득 차 보관 — 스킬 트리에서 장착)' : ''}`);
        break;
      }
      case 'item': {
        let rarity = r.rarity ?? rollRarity(rng);
        if (r.minRarity) {
          const order: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
          if (order.indexOf(rarity) < order.indexOf(r.minRarity)) rarity = r.minRarity;
        }
        const it = generateItem(rng, run.floor, rarity, { category: r.category, exclude: wornIds(h.equipment) });
        // 상점 밖 획득은 결과 뒤 '장비 획득' 화면에서 크게 보여 주고 교체 여부를 묻는다 (오너 2026-12-14)
        (run.pendingLoot ??= []).push(it);
        out.push(`장비 획득: [${RARITY_INFO[it.rarity].name}] ${itemName(it)}`);
        break;
      }
      case 'xp': {
        const n = Math.max(1, Math.round(xpForNextLevel(h.level) * r.levels));
        h.xp += n;
        out.push(`경험치 +${n}${h.xp >= xpForNextLevel(h.level) ? ' (다음 전투에서 레벨업)' : ''}`);
        break;
      }
      case 'buff':
        addBuff(h, r.id, r.battles);
        out.push(`${BUFFS[r.id].good ? '버프' : '약화'} [${BUFFS[r.id].name}] ${BUFFS[r.id].desc} (전투 ${r.battles}번)`);
        break;
      case 'blessing':
      case 'curse': {
        const t = gainTrait(legacy, rng, r.t);
        if (t) out.push(t);
        break;
      }
      case 'souls': {
        const n = Math.round((r.n + (r.perGen ?? 0) * Math.max(0, legacy.generation - 1)) * floorScale(run.floor));
        run.soulsThisRun = Math.max(0, run.soulsThisRun + n);
        out.push(n >= 0 ? `영혼 +${n}` : `영혼 ${n}`);
        break;
      }
      case 'removeCurse': {
        const curses = legacy.traits.filter((id) => TRAIT_BY_ID[id]?.kind === 'curse');
        if (!curses.length) break;
        const id = rng.pick(curses);
        removeTrait(legacy, id);
        out.push(`저주 [${TRAIT_BY_ID[id].name}]이(가) 사라졌다`);
        break;
      }
      case 'easeCurse': {
        const curses = legacy.traits.filter((id) => TRAIT_BY_ID[id]?.kind === 'curse');
        if (!curses.length) break;
        const id = curses.reduce((a, b) => (traitLevel(legacy, b) > traitLevel(legacy, a) ? b : a));
        const lv = traitLevel(legacy, id);
        if (lv <= 1) {
          removeTrait(legacy, id);
          out.push(`저주 [${TRAIT_BY_ID[id].name}]이(가) 씻겨 나갔다`);
        } else {
          (legacy.traitLv ??= {})[id] = lv - 1;
          out.push(`저주 [${TRAIT_BY_ID[id].name}]이(가) 옅어졌다 (${lv}→${lv - 1}단계)`);
        }
        break;
      }
      case 'reforge': {
        const items = equippedItems(h.equipment);
        if (!items.length) break;
        const it = rng.pick(items);
        const before = optTotal(it);
        rerollItem(rng, it, run.floor);
        if (it.plus) applyPlus(it, it.plus);
        const after = optTotal(it);
        out.push(`[${itemName(it)}] 옵션을 다시 굴렸다${after > before ? ' — 더 좋아졌다!' : after < before ? ' — 조금 아쉽다' : ''}`);
        break;
      }
      case 'rarityUp': {
        const it = rarityUpTarget(h.equipment);
        if (!it) break;
        const before = itemName(it);
        const from = RARITY_INFO[it.rarity].name;
        if (!upgradeRarity(rng, it, run.floor)) break;
        if (it.plus) applyPlus(it, it.plus);
        out.push(`[${before}] → [${RARITY_INFO[it.rarity].name}] ${itemName(it)} (${from}→${RARITY_INFO[it.rarity].name})`);
        break;
      }
      case 'flipBlessing': {
        const bl = legacy.traits.filter((id) => TRAIT_BY_ID[id]?.kind === 'blessing');
        if (!bl.length) break;
        const id = rng.pick(bl);
        removeTrait(legacy, id);
        out.push(`축복 [${TRAIT_BY_ID[id].name}]이(가) 검게 물들어 사라졌다`);
        const t = gainTrait(legacy, rng, 'curse');
        if (t) out.push(t);
        break;
      }
      case 'vaultUp': {
        const it = vaultUpTarget(legacy);
        if (!it) break;
        applyPlus(it, (it.plus ?? 0) + 1);
        out.push(`가보함의 [${itemName(it)}]이(가) 단단해졌다 (+${it.plus})`);
        break;
      }
      case 'ancestorBlessing': {
        const g = ghostAncestor(legacy);
        if (!g) {
          const t = gainTrait(legacy, rng, 'blessing');
          if (t) out.push(t);
          break;
        }
        const id = ancestorBlessing(g);
        const name = TRAIT_BY_ID[id].name;
        if (!legacy.traits.includes(id)) {
          addTrait(legacy, id);
          out.push(`축복 [${name}]이(가) 가문의 피에 새겨졌다.`);
        } else if (upgradeTrait(legacy, id)) out.push(`축복 [${name}]이(가) 더 짙어졌다.`);
        else {
          const t = gainTrait(legacy, rng, 'blessing');
          if (t) out.push(t);
        }
        break;
      }
      case 'goldPct': {
        const n = Math.round(run.gold * Math.abs(r.ratio)) * Math.sign(r.ratio);
        run.gold = Math.max(0, run.gold + n);
        out.push(n >= 0 ? `금화 +${n}` : `금화 ${n}`);
        break;
      }
      case 'loseBlessing': {
        const bl = legacy.traits.filter((id) => TRAIT_BY_ID[id]?.kind === 'blessing');
        if (!bl.length) break;
        const id = bl.reduce((a, b) => (traitLevel(legacy, b) < traitLevel(legacy, a) ? b : a));
        const lv = traitLevel(legacy, id);
        if (lv <= 1) {
          removeTrait(legacy, id);
          out.push(`축복 [${TRAIT_BY_ID[id].name}]을(를) 내주었다`);
        } else {
          (legacy.traitLv ??= {})[id] = lv - 1;
          out.push(`축복 [${TRAIT_BY_ID[id].name}]이(가) 옅어졌다 (${lv}→${lv - 1}단계)`);
        }
        break;
      }
      case 'maxHp': {
        const n = r.n + (r.perGen ?? 0) * Math.max(0, legacy.generation - 1);
        if (n <= 0) break;
        h.bonusHp = (h.bonusHp ?? 0) + n;
        h.hp = Math.min(deriveHero(h, legacy).maxHp, h.hp + n);
        out.push(`최대 HP +${n} (이번 판)`);
        break;
      }
      case 'fairy': {
        if (h.fairy) {
          out.push('병에는 이미 요정이 있다 — 요정이 고마워하며 상처를 돌봐 주었다');
          out.push(...applyRewards(ctx, [{ t: 'hp', ratio: 0.3 }]));
          break;
        }
        h.fairy = true;
        out.push('요정의 병: 쓰러질 때 한 번 되살아남');
        break;
      }
      case 'pickItem': {
        run.pendingChoice = rackItems(rng, run.floor, r.group, wornIds(h.equipment), r.n ?? 3, r.minRarity);
        out.push(`${r.group === 'weapon' ? '무기' : '방어구'} ${run.pendingChoice.length}개 중 하나를 고른다`);
        break;
      }
      case 'trait': {
        const t = TRAIT_BY_ID[r.id];
        if (!t) break;
        const word = t.kind === 'curse' ? '저주' : '축복';
        if (!legacy.traits.includes(r.id)) {
          addTrait(legacy, r.id);
          out.push(`${word} [${t.name}]이(가) 가문의 피에 새겨졌다.`);
        } else if (upgradeTrait(legacy, r.id)) out.push(`${word} [${t.name}]이(가) 더 짙어졌다.`);
        else {
          const g = gainTrait(legacy, rng, t.kind);
          if (g) out.push(g);
        }
        break;
      }
      case 'runMod': {
        const v = addRunMod(run, r.key, r.n);
        out.push(`${RUN_MODS[r.key].name}: ${RUN_MODS[r.key].desc(v)}`);
        break;
      }
      case 'respec': {
        const delta = respecStats(h, r.mode, r.ratio);
        const parts = (Object.entries(delta) as [StatKey, number][]).map(([k, v]) => `${STAT_NAME[k]} ${v > 0 ? '+' : ''}${v}`);
        out.push(parts.length ? `스탯 재분배: ${parts.join(', ')}` : '옮길 스탯이 없었다');
        break;
      }
      case 'maxHpPct': {
        const max = deriveHero(h, legacy).maxHp;
        const n = Math.round(max * r.ratio);
        if (!n) break;
        h.bonusHp = (h.bonusHp ?? 0) + n;
        const nmax = deriveHero(h, legacy).maxHp;
        h.hp = Math.max(1, Math.min(nmax, h.hp + Math.max(0, n)));
        out.push(`최대 HP ${n > 0 ? '+' : ''}${n} (이번 판)`);
        break;
      }
      case 'reveal': {
        const map = run.map;
        const cur = run.currentNode ? (map.nodes[run.currentNode]?.col ?? -1) : -1;
        const to = Math.min(map.cols - 1, Math.max(0, cur) + deriveHero(h, legacy).sight + r.cols);
        map.revealTo = Math.max(map.revealTo ?? -1, to);
        out.push(`지도: 앞으로 ${Math.max(0, to - cur)}칸까지 방 종류가 보인다 (이번 층)`);
        break;
      }
      case 'recoverLost': {
        const it = legacy.lostHeirlooms?.pop();
        if (!it) break;
        (run.pendingLoot ??= []).push(it);
        out.push(`잃어버린 가보를 되찾았다: [${RARITY_INFO[it.rarity].name}] ${itemName(it)}${it.plus ? ` +${it.plus}` : ''}`);
        break;
      }
      case 'skip': {
        const to = skipAhead(run.map, run.currentNode, r.cols === 'boss' ? Infinity : r.cols, rng);
        if (!to) break;
        run.currentNode = to.id;
        out.push(r.cols === 'boss' ? `지도: 방 ${to.skipped}개를 건너뛰어 보스 앞에 다다랐다` : `지도: 방 ${to.skipped}개를 건너뛰었다`);
        break;
      }
      case 'blessUp': {
        let left = r.n;
        const ups = legacy.traits.filter((id) => TRAIT_BY_ID[id]?.kind === 'blessing' && traitLevel(legacy, id) < MAX_TRAIT_LV);
        let id: string | undefined;
        if (ups.length) {
          const low = Math.min(...ups.map((x) => traitLevel(legacy, x)));
          id = rng.pick(ups.filter((x) => traitLevel(legacy, x) === low));
        } else {
          const fresh = TRAITS.filter((t) => t.kind === 'blessing' && !legacy.traits.includes(t.id));
          if (!fresh.length) {
            out.push('더 짙어질 축복이 없다 — 대신 상처가 아물었다');
            out.push(...applyRewards(ctx, [{ t: 'hp', ratio: 0.5 }]));
            break;
          }
          id = rng.pick(fresh).id;
          addTrait(legacy, id);
          left--;
        }
        const isNew = !ups.length;
        const from = traitLevel(legacy, id);
        while (left-- > 0 && upgradeTrait(legacy, id));
        const to = traitLevel(legacy, id);
        const name = TRAIT_BY_ID[id].name;
        out.push(isNew ? `축복 [${name}]이(가) 가문의 피에 새겨졌다 (${to}단계)` : `축복 [${name}]이(가) 더 짙어졌다 (${from}→${to}단계)`);
        break;
      }
      case 'echoSkill': {
        const id = echoSkillTarget(h, r.d);
        if (!id) break;
        const lv = h.skills[id];
        h.skills[id] = Math.max(1, Math.min(SKILL_BY_ID[id].maxLevel, lv + r.d));
        if (r.d > 0) awakenLegacySkill(h);
        out.push(`[${SKILL_BY_ID[id].name}] Lv.${lv}→${h.skills[id]}`);
        break;
      }
      case 'vaultTrade': {
        const it = vaultTradeTarget(legacy);
        if (!it) break;
        legacy.vault = legacy.vault.filter((x) => x !== it);
        out.push(`가보함의 [${RARITY_INFO[it.rarity].name}] ${itemName(it)}${it.plus ? ` +${it.plus}` : ''}을(를) 내주었다`);
        const order: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
        const up = order[Math.min(3, order.indexOf(it.rarity) + 1)];
        out.push(...applyRewards(ctx, [{ t: 'item', rarity: rng.chance(r.legendaryP) ? 'legendary' : up }]));
        break;
      }
      case 'narrow': {
        if (narrowNext(run.map, run.currentNode, rng)) out.push('앞길이 하나로 좁혀졌다 (다음 방은 고를 수 없음)');
        break;
      }
      case 'banner': {
        const before = legacy.bannerGold ?? 0;
        legacy.bannerGold = Math.min(BANNER_MAX, before + scaledGold(r.n, run.floor));
        const add = legacy.bannerGold - before;
        out.push(add > 0 ? `다음 세대가 금화 +${add}을(를) 들고 출발한다 (모아 둔 금화 ${legacy.bannerGold})` : `깃발 아래 금화가 이미 가득하다 (최대 ${BANNER_MAX})`);
        break;
      }
      case 'heirloomUp': {
        const it = heirloomUpTarget(h);
        if (!it) break;
        const before = it.plus ?? 0;
        applyPlus(it, Math.min(FORGE_MAX, before + r.n));
        out.push(`가보 [${itemName(it)}]이(가) 울림에 답했다 (+${before} → +${it.plus})`);
        break;
      }
      case 'pact': {
        if (h.pact) {
          out.push('이미 계약서에 이름이 있다 — 잉크가 한 번 더 번졌을 뿐');
          break;
        }
        h.pact = true;
        out.push(`악마의 계약: 주는 피해 +${Math.round((PACT_DMG - 1) * 100)}% · 쓰러지면 이번 판 영혼 0 (이번 판)`);
        break;
      }
      case 'chance': {
        const ok = rng.chance(r.p);
        if (ok && r.yesText) out.push(r.yesText);
        if (!ok && r.noText) out.push(r.noText);
        out.push(...applyRewards(ctx, ok ? r.yes : (r.no ?? [])));
        break;
      }
    }
  }
  return out.filter(Boolean);
}

/** 이번 판에 들고 온 가보 (장착 가보 + 가보함에서 꺼낸 것) */
export function carriedHeirlooms(hero: Hero): Item[] {
  const ids = new Set([...(hero.heirloomEquipped ? [hero.heirloomEquipped] : []), ...(hero.heirlooms ?? [])]);
  return [...equippedItems(hero.equipment), ...(hero.bag ?? [])].filter((it) => ids.has(it.uid));
}

/** 가보의 울림이 강화할 가보 — 아직 최대 단계가 아닌 것 중 강화 단계가 가장 낮은 것, 같으면 희귀도 높은 것 */
export function heirloomUpTarget(hero: Hero): Item | null {
  const order = ['common', 'rare', 'epic', 'legendary'];
  const cands = carriedHeirlooms(hero).filter((it) => (it.plus ?? 0) < FORGE_MAX);
  if (!cands.length) return null;
  return cands.reduce((a, b) => {
    const pa = a.plus ?? 0, pb = b.plus ?? 0;
    if (pa !== pb) return pb < pa ? b : a;
    return order.indexOf(b.rarity) > order.indexOf(a.rarity) ? b : a;
  });
}

/** 가문 깃발로 다음 세대에 모아 둘 수 있는 금화 상한 */
export const BANNER_MAX = 150;

/** 다음 방을 고를 수 있는지 (좁혀질 갈림길이 있는지) — 독 늪·수련 허수아비 등장 조건 */
export const hasFork = (run: Run) => !run.map.final && choicesFrom(run.map, run.currentNode).length >= 2;

/** 옵션 비교용 대략 합계 (퍼센트 옵션은 ×100) */
function optTotal(it: Item): number {
  return (Object.entries(it.opts) as [SubStat, number][]).reduce((a, [k, v]) => a + (isPct(k) ? v * 100 : v), 0);
}

/**
 * 메아리 동굴이 울릴 스킬: 마지막으로 고른 스킬(가지고 있으면), 아니면 장착 중 가장 높은 레벨 스킬.
 * d=+1이면 최대 레벨 미만만, d=−1이면 레벨 2 이상만 (스킬을 잃지는 않음)
 */
export function echoSkillTarget(hero: Hero, d: 1 | -1 = 1): string | null {
  const ok = (id: string) => {
    const def = SKILL_BY_ID[id];
    const lv = hero.skills[id] ?? 0;
    return !!def && lv > 0 && (d > 0 ? lv < def.maxLevel : lv > 1);
  };
  if (hero.lastSkill && (hero.skills[hero.lastSkill] ?? 0) > 0) return ok(hero.lastSkill) ? hero.lastSkill : null;
  const eq = hero.equipped.filter((id) => (hero.skills[id] ?? 0) > 0);
  if (!eq.length) return null;
  const top = eq.reduce((a, b) => (hero.skills[b] > hero.skills[a] ? b : a));
  return ok(top) ? top : null;
}

/** 도굴꾼에게 내줄 가보: 희귀도 낮은 것 → 강화 단계 낮은 것 */
export function vaultTradeTarget(legacy: Legacy): Item | null {
  const order = ['common', 'rare', 'epic', 'legendary'];
  if (!legacy.vault.length) return null;
  return legacy.vault.reduce((a, b) => {
    const ra = order.indexOf(a.rarity), rb = order.indexOf(b.rarity);
    if (rb !== ra) return rb < ra ? b : a;
    return (b.plus ?? 0) < (a.plus ?? 0) ? b : a;
  });
}

/** 행상이 강화해 줄 가보: 최대 단계 미만 중 희귀도 높은 것 → 단계 낮은 것 */
export function vaultUpTarget(legacy: Legacy): Item | null {
  const order = ['common', 'rare', 'epic', 'legendary'];
  const cands = legacy.vault.filter((it) => (it.plus ?? 0) < FORGE_MAX);
  if (!cands.length) return null;
  return cands.reduce((a, b) => {
    const ra = order.indexOf(a.rarity), rb = order.indexOf(b.rarity);
    if (rb !== ra) return rb > ra ? b : a;
    return (b.plus ?? 0) < (a.plus ?? 0) ? b : a;
  });
}

/** 점괘 뼈가 새로 보여 줄 열이 남았는지 (마지막 열까지 이미 보이면 안 나옴) */
export function canReveal(run: Run, sight: number): boolean {
  const map = run.map;
  if (map.final) return false;
  const cur = run.currentNode ? (map.nodes[run.currentNode]?.col ?? -1) : -1;
  return Math.max(cur + sight, map.revealTo ?? -1) < map.cols - 2;
}

/** 선대 용사의 망령(T072 #38)으로 나타날 선조: 토벌하지 못하고 쓰러진 가장 최근 선조 */
export function ghostAncestor(legacy: Legacy): Grave | null {
  const fallen = legacy.graves.filter((g) => !g.victory);
  return fallen.length ? fallen[fallen.length - 1] : null;
}

const ENEMY_NAMES = new Set(Object.values(ENEMIES).map((e) => e.name));
const BOSS_NAMES = new Set(Object.values(ENEMIES).filter((e) => e.id.startsWith('boss')).map((e) => e.name));

/**
 * 사인에 맞는 축복: 보스에게 쓰러짐 → 영웅의 기백(피해 +, 원수를 갚아라),
 * 스스로 포기 → 매의 눈(길을 잃지 마라), 그 밖(잡몹에게 쓰러짐) → 용의 피(살아남아라)
 */
export function ancestorBlessing(g: Grave): string {
  if (BOSS_NAMES.has(g.cause)) return 'hero_spirit';
  if (g.cause.includes('포기')) return 'far_sight';
  return 'dragon_blood';
}

/** 이벤트 본문 자리표시자: {family} {hero} {ancestor}(선조 이름) {cause}(선조 사인) {afloor}(선조가 쓰러진 층) */
export function fillDesc(desc: string, ctx: EventCtx): string {
  const g = ghostAncestor(ctx.legacy);
  return desc
    .replaceAll('{family}', ctx.legacy.familyName)
    .replaceAll('{hero}', ctx.run.hero.name)
    .replaceAll('{ancestor}', g ? `${g.generation}대 ${g.name}` : '이름 모를 선조')
    .replaceAll('{cause}', g ? (ENEMY_NAMES.has(g.cause) ? `${g.cause}에게 쓰러졌지` : g.cause) : '알 수 없는 이유로')
    .replaceAll('{afloor}', String(g?.floor ?? 1));
}

/** 선택지 실행 → 결과 (전투로 이어지면 battle 포함) */
export function resolveOption(ctx: EventCtx, o: EventOption): { text: string; lines: string[]; battle?: EventBattle } {
  let oc: Outcome | undefined;
  if (o.gold) ctx.run.gold = Math.max(0, ctx.run.gold - scaledGold(o.gold, ctx.run.floor));
  if (o.souls) ctx.run.soulsThisRun = Math.max(0, ctx.run.soulsThisRun - scaledSouls(o.souls, ctx.run.floor));
  if (o.byTopStat) {
    const k = topStat(deriveHero(ctx.run.hero, ctx.legacy).stats);
    oc = o.byTopStat[k] ?? Object.values(o.byTopStat)[0];
  } else if (o.check) {
    const d = deriveHero(ctx.run.hero, ctx.legacy);
    const ok = ctx.rng.chance(checkChance(d.stats[o.check.stat], sureValue(o.check.sure, ctx.run.floor)));
    oc = ok ? o.success : o.fail;
  } else if (o.roll) {
    let r = ctx.rng.next();
    oc = o.result;
    for (const b of o.roll) {
      if (r < b.p) {
        oc = b;
        break;
      }
      r -= b.p;
    }
  } else oc = o.result;
  if (!oc) return { text: '', lines: [] };
  const lines = applyRewards(ctx, oc.rewards ?? []);
  return { text: oc.text, lines, battle: oc.battle };
}

/** 상점 저주 해주 가격: 40 × 2^(이번 판 구매 횟수) × 층 배율 (오너: 살 때마다 비싸짐) */
export function cleansePrice(bought: number, floor: number): number {
  return scaledGold(40 * 2 ** bought, floor);
}

/** 아무것도 걸지 않는 선택지 (떠나기) */
export function isNeutralOption(o: EventOption): boolean {
  return !o.gold && !o.souls && !o.check && !o.byTopStat && !o.roll && !!o.result && !o.result.battle && !(o.result.rewards ?? []).length;
}

/** 선택 가능 여부 (금화 부족 등) */
export function optionDisabled(o: EventOption, ctx: EventCtx): boolean {
  return (!!o.gold && ctx.run.gold < scaledGold(o.gold, ctx.run.floor)) || (!!o.souls && ctx.run.soulsThisRun < scaledSouls(o.souls, ctx.run.floor));
}

/** 이 방에 나올 수 있는 이야기 이벤트 */
export function availableEvents(all: StoryEvent[], kind: 'encounter' | 'event', ctx: EventCtx, seen: string[] = []): StoryEvent[] {
  const list = all.filter((e) => e.kind === kind && (e.minFloor ?? 1) <= ctx.run.floor && (!e.when || e.when(ctx)));
  const fresh = list.filter((e) => !seen.includes(e.id));
  return fresh.length ? fresh : list;
}
