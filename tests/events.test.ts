import { describe, expect, it } from 'vitest';
import tileList from '../assets-src/tile_list_v1.7?raw';
import { STORY_EVENTS } from '../src/data/storyEvents';
import { ENEMIES } from '../src/data/enemies';
import { BANNER_MAX, carriedHeirlooms, heirloomUpTarget, hasFork, canReveal, echoSkillTarget, vaultTradeTarget, activeRunMods, addRunMod, discounted, takeShopDiscount, respecStats, ancestorBlessing, applyRewards, rackItems, checkChance, optionDisabled, scaledSouls, fillDesc, ghostAncestor, cleansePrice, isNeutralOption, optionLabel, resolveOption, sureValue, type EventCtx } from '../src/logic/events';
import { LOST_HEIRLOOM_MAX, PACT_DMG, takeFromVault, computeCarry, tickBuffs, deriveHero, heirloomLossChance, newLegacy, newRun, resolveDeath } from '../src/logic/lineage';
import { difficultyAt, waveSize } from '../src/logic/leveling';
import { Rng } from '../src/logic/rng';
import { FORGE_MAX } from '../src/logic/forge';
import { choicesFrom, FINAL_FLOOR, isRevealed, mapForFloor, skipRoom } from '../src/logic/map';
import { generateItem, rarityUpTarget, upgradeRarity } from '../src/logic/equipment';
import { BASE_BY_ID, NAMED_BY_ID } from '../src/data/equipment';
import { TRAIT_BY_ID } from '../src/data/traits';
import { SKILL_BY_ID } from '../src/data/skills';

const TRAITS_KIND = (id: string) => TRAIT_BY_ID[id]?.kind;

const ctx = (seed = 1): EventCtx => {
  const legacy = newLegacy();
  const run = newRun(legacy, seed);
  run.hero.skills = { slash: 2 };
  run.hero.equipped = ['slash'];
  run.hero.hp = 50;
  return { run, legacy, rng: new Rng(seed) };
};

describe('story events (owner 2026-12-12)', () => {
  it('stat check: sure value guarantees, low stat has small chance', () => {
    expect(checkChance(30, 25)).toBe(1);
    expect(checkChance(5, 25)).toBeLessThan(0.3);
    expect(checkChance(24, 25)).toBeLessThanOrEqual(0.6);
    expect(sureValue(25, 3)).toBeGreaterThan(sureValue(25, 1));
  });
  it('label shows sure value and current chance', () => {
    const c = ctx();
    const ev = STORY_EVENTS.find((e) => e.id === 'hidden_demon')!;
    expect(optionLabel(ev.options[2], c)).toMatch(/민첩 \d+ 이상이면 확정 · 지금 \d+%/);
  });
  it('rewards: stat, skill up, new skill, item, xp, buff, blessing, curse, gold', () => {
    const c = ctx(3);
    const h = c.run.hero;
    const str0 = h.base.str;
    const lines = applyRewards(c, [
      { t: 'stat', stat: 'str', n: 2 },
      { t: 'skillUp' },
      { t: 'newSkill' },
      { t: 'item', minRarity: 'epic' },
      { t: 'xp', levels: 0.5 },
      { t: 'buff', id: 'might', battles: 2 },
      { t: 'blessing' },
      { t: 'curse' },
      { t: 'gold', n: 10 },
    ]);
    expect(h.base.str).toBe(str0 + 2);
    expect(h.skills.slash).toBe(3);
    expect(Object.keys(h.skills).length).toBe(2);
    expect((c.run.pendingLoot ?? []).some((i) => i.rarity === 'epic')).toBe(true); // 상점 밖 획득은 장비 획득 화면에서 (오너 2026-12-14)
    expect(h.xp).toBeGreaterThan(0);
    expect(deriveHero(h, c.legacy).damageMult).toBeGreaterThan(1.2);
    expect(c.legacy.traits.length).toBe(2);
    expect(c.run.gold).toBe(10);
    expect(lines.length).toBeGreaterThanOrEqual(9);
  });
  it('top-stat options pick the highest stat branch; battle options return battle', () => {
    const c = ctx(5);
    c.run.hero.base = { str: 1, dex: 1, int: 50 };
    const ev = STORY_EVENTS.find((e) => e.id === 'fallen_paladin')!;
    const r = resolveOption(c, ev.options[0]);
    expect(r.text).toMatch(/봉인/);
    const d = STORY_EVENTS.find((e) => e.id === 'hidden_demon')!;
    expect(resolveOption(c, d.options[1]).battle?.kind).toBe('elite');
  });
  it('all story events are well-formed', () => {
    const ids = new Set<string>();
    for (const e of STORY_EVENTS) {
      expect(ids.has(e.id)).toBe(false);
      ids.add(e.id);
      expect(e.options.length).toBeGreaterThanOrEqual(2);
      for (const o of e.options) {
        expect(!!(o.result || o.success || o.byTopStat)).toBe(true);
        if (o.check) expect(o.success && o.fail).toBeTruthy();
        for (const oc of [o.result, o.success, o.fail, ...Object.values(o.byTopStat ?? {})]) if (oc?.battle?.elite) expect(ENEMIES[oc.battle.elite]).toBeTruthy();
      }
    }
    expect(STORY_EVENTS.filter((e) => e.kind === 'encounter').length).toBeGreaterThanOrEqual(12);
    expect(STORY_EVENTS.filter((e) => e.kind === 'event').length).toBeGreaterThanOrEqual(8);
  });
  it('shop curse cleanse doubles each purchase', () => {
    expect(cleansePrice(1, 1)).toBe(cleansePrice(0, 1) * 2);
    expect(cleansePrice(2, 1)).toBe(cleansePrice(0, 1) * 4);
  });
});

describe('difficulty (owner 2026-12-12)', () => {
  it('enemy hp/dmg and count grow with progress', () => {
    const a = difficultyAt(1, 0), b = difficultyAt(1, 19), c = difficultyAt(3, 19);
    expect(a.hp).toBe(1);
    expect(b.hp).toBeGreaterThan(4);
    expect(c.hp).toBeGreaterThan(b.hp * 3);
    expect(c.dmg).toBeGreaterThan(b.dmg * 2);
    expect(waveSize('battle', 0, 0, 3)).toBeGreaterThan(waveSize('battle', 0, 0, 1));
  });
});

describe('monsters (owner 2026-12-12)', () => {
  it('spawn tables reference real enemies with atlas frames, 7+ kinds per normal floor', async () => {
    const { ENEMIES, FLOOR_SPAWNS } = await import('../src/data/enemies');
    const frames = new Set(tileList.split('\n').map((l: string) => l.split(' ')[0]));
    for (const [f, list] of Object.entries(FLOOR_SPAWNS)) {
      if (Number(f) <= 3) expect(list.length).toBeGreaterThanOrEqual(7);
      for (const [id] of list) {
        const d = ENEMIES[id];
        expect(d).toBeTruthy();
        expect(frames.has(`${d.anim}_idle_anim_f0`) || frames.has(`${d.anim}_anim_f0`) || frames.has(`${d.anim}_anim_f1`)).toBe(true);
      }
    }
  });
});

describe('T072 인카운터 확장 (12-13)', () => {
  it('새 이벤트 4종이 있다', () => {
    const ids = STORY_EVENTS.map((e) => e.id);
    for (const id of ['gambler_goblin', 'twin_doors', 'bard', 'trapped_hall']) expect(ids).toContain(id);
  });
  it('영혼 보상 perGen: 세대가 많을수록 영혼이 많다', () => {
    const c1 = ctx(3);
    c1.legacy.generation = 1;
    const before1 = c1.run.soulsThisRun;
    applyRewards(c1, [{ t: 'souls', n: 2, perGen: 2 }]);
    const g1 = c1.run.soulsThisRun - before1;
    const c5 = ctx(3);
    c5.legacy.generation = 5;
    const before5 = c5.run.soulsThisRun;
    applyRewards(c5, [{ t: 'souls', n: 2, perGen: 2 }]);
    const g5 = c5.run.soulsThisRun - before5;
    expect(g1).toBe(2);
    expect(g5).toBe(10);
  });
});

describe('인카운터 추가 (T072: 성수·뼈 무덤·사당)', () => {
  it('easeCurse: 가장 짙은 저주 단계 −1, 1단계면 사라짐', () => {
    const c = ctx(5);
    c.legacy.traits = ['heavy_feet', 'near_sight'];
    c.legacy.traitLv = { heavy_feet: 1, near_sight: 2 };
    expect(applyRewards(c, [{ t: 'easeCurse' }])[0]).toContain('2→1');
    expect(c.legacy.traitLv.near_sight).toBe(1);
    applyRewards(c, [{ t: 'easeCurse' }]);
    expect(c.legacy.traits.length).toBe(1);
    expect(applyRewards(ctx(6), [{ t: 'easeCurse' }])).toEqual([]);
  });

  it('성수: 저주가 없으면 씻기 선택지가 숨는다', () => {
    const ev = STORY_EVENTS.find((e) => e.id === 'holy_spring')!;
    const c = ctx(7);
    c.legacy.traits = [];
    expect(ev.options[0].when!(c)).toBe(false);
    c.legacy.traits = ['heavy_feet'];
    expect(ev.options[0].when!(c)).toBe(true);
  });

  it('뼈 무덤: 확률 갈래(장비·습격·꽝)가 대략 표시된 비율로 나온다', () => {
    const ev = STORY_EVENTS.find((e) => e.id === 'bone_pile')!;
    const o = ev.options[0];
    expect(isNeutralOption(o)).toBe(false);
    let item = 0, battle = 0, none = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const c = ctx(seed);
      const r = resolveOption(c, o);
      if (r.battle) battle++;
      else if ((c.run.pendingLoot ?? []).length) item++;
      else none++;
    }
    expect(item / 600).toBeGreaterThan(0.17);
    expect(item / 600).toBeLessThan(0.33);
    expect(battle / 600).toBeGreaterThan(0.27);
    expect(battle / 600).toBeLessThan(0.43);
    expect(none).toBeGreaterThan(0);
  });

  it('사당: 제물은 확정 +3, 기도는 성공하면 +3·실패하면 HP 손해', () => {
    for (const [id, k] of [['shrine_str', 'str'], ['shrine_dex', 'dex'], ['shrine_int', 'int']] as const) {
      const ev = STORY_EVENTS.find((e) => e.id === id)!;
      const c = ctx(11);
      c.run.gold = 999;
      const before = c.run.hero.base[k];
      resolveOption(c, ev.options[1]);
      expect(c.run.hero.base[k]).toBe(before + 3);
      expect(ev.options.some(isNeutralOption)).toBe(true);
    }
  });
});

describe('인카운터 추가 (T072: 행상·거울·서고·모루·금화 더미)', () => {
  const evOf = (id: string) => STORY_EVENTS.find((e) => e.id === id)!;

  it('reforge: 착용 장비 옵션을 다시 굴리고 강화 단계·uid는 유지', () => {
    const c = ctx(21);
    c.run.floor = 3;
    const it = generateItem(new Rng(5), 1, 'rare', { category: 'weapon1h' });
    c.run.hero.equipment = { weapon1: it };
    const uid = it.uid;
    it.plus = 2;
    const lines = applyRewards(c, [{ t: 'reforge' }]);
    expect(lines[0]).toContain('옵션을 다시 굴렸다');
    expect(it.uid).toBe(uid);
    expect(it.plus).toBe(2);
    expect(it.floor).toBe(3);
    expect(it.orig).toBeDefined();
  });

  it('flipBlessing: 축복 하나가 사라지고 저주가 생긴다', () => {
    const c = ctx(22);
    c.legacy.traits = ['dragon_blood'];
    const lines = applyRewards(c, [{ t: 'flipBlessing' }]);
    expect(c.legacy.traits).not.toContain('dragon_blood');
    expect(c.legacy.traits.length).toBe(1);
    expect(lines.length).toBe(2);
    // 축복이 없으면 거울 이벤트는 나오지 않는다
    c.legacy.traits = [];
    expect(evOf('cursed_mirror').when!(c)).toBe(false);
  });

  it('vaultUp: 가보함에서 희귀도 높은 장비를 +1, 가보함이 비면 행상이 안 나온다', () => {
    const c = ctx(23);
    expect(evOf('dwarf_peddler').when!(c)).toBe(false);
    const a = generateItem(new Rng(6), 1, 'common');
    const b = generateItem(new Rng(7), 1, 'rare');
    c.legacy.vault = [a, b];
    expect(evOf('dwarf_peddler').when!(c)).toBe(true);
    applyRewards(c, [{ t: 'vaultUp' }]);
    expect(b.plus).toBe(1);
    expect(a.plus ?? 0).toBe(0);
  });

  it('새 이벤트 5종: 떠나기 선택지가 있고 결과가 비어 있지 않다', () => {
    for (const id of ['dwarf_peddler', 'cursed_mirror', 'library', 'anvil', 'cursed_gold']) {
      const ev = evOf(id);
      expect(ev.options.some(isNeutralOption)).toBe(true);
      const c = ctx(30);
      c.run.gold = 999;
      c.legacy.traits = ['dragon_blood'];
      c.legacy.vault = [generateItem(new Rng(8), 1, 'epic')];
      c.run.hero.equipment = { weapon1: generateItem(new Rng(9), 1, 'legendary') };
      for (const o of ev.options) expect(resolveOption(c, o).text.length).toBeGreaterThan(0);
    }
  });

  it('금화 더미: 몽땅 담으면 금화와 저주 확정', () => {
    const c = ctx(31);
    c.legacy.traits = [];
    const g = c.run.gold;
    resolveOption(c, evOf('cursed_gold').options[0]);
    expect(c.run.gold).toBeGreaterThan(g);
    expect(c.legacy.traits.length).toBe(1);
  });
});

describe('인카운터 추가 (T072: 망령·약초꾼·소원 우물·버섯·예배당·잠든 오거)', () => {
  const evOf = (id: string) => STORY_EVENTS.find((e) => e.id === id)!;
  const grave = (cause: string, extra: Partial<{ victory: boolean; floor: number }> = {}) => ({ name: '철수', generation: 1, floor: extra.floor ?? 2, level: 5, cause, ...extra });

  it('망령: 토벌 못 하고 쓰러진 선조가 있어야 나오고, 가장 최근 선조를 고른다', () => {
    const c = ctx(40);
    const ev = evOf('ghost_knight');
    expect(ev.when!(c)).toBe(false);
    c.legacy.graves = [grave('마왕 토벌 후 은퇴', { victory: true })];
    expect(ev.when!(c)).toBe(false);
    c.legacy.graves = [grave('해골병'), { ...grave('스스로 여정을 포기'), name: '영희', generation: 2 }, grave('마왕 토벌 후 은퇴', { victory: true })];
    expect(ghostAncestor(c.legacy)!.name).toBe('영희');
    expect(fillDesc(ev.desc, c)).toContain('2대 영희');
    expect(fillDesc(ev.desc, c)).toContain('스스로 여정을 포기');
    c.legacy.graves = [grave('해골병')];
    expect(fillDesc(ev.desc, c)).toContain('해골병에게 쓰러졌지');
  });

  it('망령 축복: 보스 → 영웅의 기백, 포기 → 매의 눈, 잡몹 → 용의 피 (있으면 단계 +1)', () => {
    const boss = Object.values(ENEMIES).find((e) => e.id.startsWith('boss'))!;
    expect(ancestorBlessing(grave(boss.name))).toBe('hero_spirit');
    expect(ancestorBlessing(grave('스스로 여정을 포기'))).toBe('far_sight');
    expect(ancestorBlessing(grave('해골병'))).toBe('dragon_blood');
    const c = ctx(41);
    c.legacy.traits = [];
    c.legacy.graves = [grave('해골병')];
    applyRewards(c, [{ t: 'ancestorBlessing' }]);
    expect(c.legacy.traits).toEqual(['dragon_blood']);
    applyRewards(c, [{ t: 'ancestorBlessing' }]);
    expect(c.legacy.traitLv?.dragon_blood).toBe(2);
  });

  it('예배당: 저주가 있을 때만 나오고, 헌금 기도는 대부분 저주를 지운다', () => {
    const ev = evOf('chapel');
    const c0 = ctx(42);
    c0.legacy.traits = [];
    expect(ev.when!(c0)).toBe(false);
    let removed = 0;
    for (let i = 0; i < 200; i++) {
      const c = ctx(100 + i);
      c.legacy.traits = ['frail'];
      c.run.gold = 999;
      resolveOption(c, ev.options[1]);
      if (!c.legacy.traits.includes('frail')) removed++;
    }
    expect(removed / 200).toBeGreaterThan(0.65);
    expect(removed / 200).toBeLessThan(0.93);
  });

  it('소원 우물: 많이 바칠수록 축복 확률이 높다', () => {
    const ev = evOf('wishing_well');
    const rate = (k: number) => {
      let n = 0;
      for (let i = 0; i < 300; i++) {
        const c = ctx(500 + i);
        c.legacy.traits = [];
        c.run.gold = 999;
        resolveOption(c, ev.options[k]);
        if (c.legacy.traits.length) n++;
      }
      return n / 300;
    };
    const [a, b, d] = [rate(0), rate(1), rate(2)];
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(d);
  });

  it('새 이벤트 6종: 떠나기 선택지가 있고 결과가 비어 있지 않다', () => {
    for (const id of ['ghost_knight', 'herbalist', 'wishing_well', 'mushroom', 'chapel', 'sleeping_ogre']) {
      const ev = evOf(id);
      expect(ev.options.some(isNeutralOption)).toBe(true);
      const c = ctx(60);
      c.run.gold = 999;
      c.legacy.traits = ['frail'];
      c.legacy.graves = [grave('해골병')];
      for (const o of ev.options) {
        const r = resolveOption(c, o);
        expect(r.text.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('T072 이벤트 (12-14 밤): 쌍둥이 마녀·거미 둥지·떠도는 영혼·저울 상인·요리사·세리', () => {
  const ev = (id: string) => STORY_EVENTS.find((e) => e.id === id)!;
  it('6종 모두 있고, 세리 말고는 떠나기 선택지가 있다', () => {
    for (const id of ['twin_witches', 'spider_nest', 'wandering_soul', 'scale_merchant', 'cook']) expect(ev(id).options.some(isNeutralOption)).toBe(true);
    // 세리는 떠나기 대신 '세금을 낸다'(비용·판정 없음, 항상 가능)
    const tax = ev('tax_collector');
    expect(tax.noLeave).toBe(true);
    expect(tax.options[0].gold ?? tax.options[0].souls ?? tax.options[0].check).toBeUndefined();
  });
  it('영혼 비용: 모자라면 선택 불가, 고르면 영혼이 빠진다', () => {
    const c = ctx(3);
    const o = ev('wandering_soul').options[0];
    c.run.soulsThisRun = 0;
    expect(optionDisabled(o, c)).toBe(true);
    expect(optionLabel(o, c)).toContain('영혼');
    c.run.soulsThisRun = 20;
    expect(optionDisabled(o, c)).toBe(false);
    c.legacy.traits = [];
    resolveOption(c, o);
    expect(c.run.soulsThisRun).toBe(20 - scaledSouls(6, c.run.floor));
    expect(c.legacy.traits.length).toBe(1);
    expect(isNeutralOption(o)).toBe(false);
  });
  it('goldPct: 세금은 가진 금화의 절반', () => {
    const c = ctx(4);
    c.run.gold = 81;
    resolveOption(c, ev('tax_collector').options[0]);
    expect(c.run.gold).toBe(40);
    expect(ev('tax_collector').options[2].result?.battle?.kind).toBe('elite');
  });
  it('loseBlessing: 가장 옅은 축복부터 한 단계 내주고 영혼을 받는다', () => {
    const c = ctx(5);
    c.legacy.traits = ['dragon_blood', 'hero_spirit'];
    c.legacy.traitLv = { dragon_blood: 2, hero_spirit: 1 };
    const sell = ev('scale_merchant').options[0];
    expect(sell.when!(c)).toBe(true);
    const before = c.run.soulsThisRun;
    resolveOption(c, sell);
    expect(c.legacy.traits).toEqual(['dragon_blood']);
    expect(c.run.soulsThisRun).toBeGreaterThan(before);
    resolveOption(c, sell);
    expect(c.legacy.traitLv?.dragon_blood).toBe(1);
    c.legacy.traits = [];
    expect(sell.when!(c)).toBe(false);
  });
  it('쌍둥이 마녀: 축복·저주가 반반쯤, 지능 확정이면 축복', () => {
    let bless = 0;
    for (let i = 0; i < 200; i++) {
      const c = ctx(700 + i);
      c.legacy.traits = [];
      resolveOption(c, ev('twin_witches').options[0]);
      if (TRAITS_KIND(c.legacy.traits[0]) === 'blessing') bless++;
    }
    expect(bless).toBeGreaterThan(70);
    expect(bless).toBeLessThan(130);
    const c = ctx(9);
    c.legacy.traits = [];
    c.run.hero.base.int = 999;
    resolveOption(c, ev('twin_witches').options[2]);
    expect(TRAITS_KIND(c.legacy.traits[0])).toBe('blessing');
  });
  it('모든 선택지가 결과 문장을 낸다', () => {
    for (const id of ['twin_witches', 'spider_nest', 'wandering_soul', 'scale_merchant', 'cook', 'tax_collector']) {
      for (const o of ev(id).options) {
        const c = ctx(77);
        c.run.gold = 999;
        c.run.soulsThisRun = 99;
        c.legacy.traits = ['dragon_blood'];
        expect(resolveOption(c, o).text.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('T072 이벤트 (12-15 새벽): 소매치기·결투·피의 제단·대장장이 유령', () => {
  const ev = (id: string) => STORY_EVENTS.find((e) => e.id === id)!;
  it('upgradeRarity: 한 단계씩, 부위·uid·강화 유지, 전설은 멈춤', () => {
    const rng = new Rng(11);
    const it = generateItem(rng, 1, 'common', { category: 'weapon2h' });
    it.plus = 2;
    const uid = it.uid;
    const base0 = it.base;
    expect(upgradeRarity(rng, it, 2)).toBe(true);
    expect(it.rarity).toBe('rare');
    expect(it.base).toBe(base0);
    expect(it.floor).toBe(2);
    expect(upgradeRarity(rng, it, 1)).toBe(true);
    expect(it.rarity).toBe('epic');
    expect(BASE_BY_ID[it.base].category).toBe('weapon2h');
    expect(upgradeRarity(rng, it, 1)).toBe(true);
    expect(it.rarity).toBe('legendary');
    expect(BASE_BY_ID[it.base].category).toBe('weapon2h');
    expect(it.uid).toBe(uid);
    expect(it.plus).toBe(2);
    expect(upgradeRarity(rng, it, 1)).toBe(false);
  });
  it('대장장이 유령: 희귀도 낮은 무기부터, 영혼 대가, 전설뿐이면 안 나옴', () => {
    const c = ctx(21);
    const rng = new Rng(3);
    const w1 = generateItem(rng, 1, 'rare', { category: 'weapon1h' });
    const w2 = generateItem(rng, 1, 'common', { category: 'weapon1h' });
    c.run.hero.equipment = { weapon1: w1, weapon2: w2 };
    expect(rarityUpTarget(c.run.hero.equipment)).toBe(w2);
    expect(ev('blacksmith_ghost').when!(c)).toBe(true);
    const o = ev('blacksmith_ghost').options[0];
    c.run.soulsThisRun = 5;
    expect(optionDisabled(o, c)).toBe(true);
    c.run.soulsThisRun = 20;
    const lines = resolveOption(c, o).lines;
    expect(w2.rarity).toBe('rare');
    expect(c.run.soulsThisRun).toBe(8);
    expect(lines.join()).toMatch(/일반→희귀/);
    w1.rarity = 'legendary';
    w2.rarity = 'legendary';
    expect(ev('blacksmith_ghost').when!(c)).toBe(false);
    c.run.hero.equipment = {};
    expect(ev('blacksmith_ghost').when!(c)).toBe(false);
  });
  it('피의 제단: HP를 바치고 스킬 레벨이 오름', () => {
    const c = ctx(22);
    c.run.hero.hp = deriveHero(c.run.hero, c.legacy).maxHp;
    const hp0 = c.run.hero.hp;
    resolveOption(c, ev('blood_altar').options[1]);
    expect(c.run.hero.skills.slash).toBe(4);
    expect(c.run.hero.hp).toBeLessThan(hp0);
    expect(c.run.hero.hp).toBeGreaterThanOrEqual(1);
  });
  it('소매치기: 금화 있을 때만, 놓아주면 30% 잃음, 쫓아가면 고블린 전투', () => {
    const c = ctx(23);
    c.run.gold = 5;
    expect(ev('thief').when!(c)).toBe(false);
    c.run.gold = 100;
    expect(ev('thief').when!(c)).toBe(true);
    resolveOption(c, ev('thief').options[2]);
    expect(c.run.gold).toBe(70);
    const b = resolveOption(c, ev('thief').options[0]).battle!;
    expect(b.mobs).toEqual(['goblin']);
    expect(ev('thief').noLeave).toBe(true);
    expect(ev('thief').options.some((o) => !o.gold && !o.souls && !o.check && !o.when)).toBe(true);
  });
  it('결투 신청: 판돈 결투는 에픽 이상, 실패하면 피해 뒤 결투', () => {
    expect(ev('knight_duel').options[1].result?.battle?.reward).toContainEqual({ t: 'item', minRarity: 'epic' });
    const c = ctx(24);
    c.run.hero.base.dex = 0;
    c.rng.chance = () => false;
    const r = resolveOption(c, ev('knight_duel').options[2]);
    expect(r.battle?.kind).toBe('elite');
    expect(ENEMIES[r.battle!.elite!]).toBeTruthy();
  });
  it('모든 선택지가 결과 문장을 낸다', () => {
    for (const id of ['thief', 'knight_duel', 'blood_altar', 'blacksmith_ghost']) {
      for (const o of ev(id).options) {
        const c = ctx(78);
        c.run.gold = 999;
        c.run.soulsThisRun = 99;
        c.run.hero.equipment = { weapon1: generateItem(new Rng(1), 1, 'common', { category: 'weapon1h' }) };
        expect(resolveOption(c, o).text.length).toBeGreaterThan(0);
      }
    }
  });
  it('선조의 석상: 세대가 많을수록 최대 HP가 더 늘고 이번 판에만', () => {
    const c = ctx(31);
    const m0 = deriveHero(c.run.hero, c.legacy).maxHp;
    resolveOption(c, ev('ancestor_statue').options[0]);
    expect(deriveHero(c.run.hero, c.legacy).maxHp).toBe(m0 + 6);
    const c3 = ctx(32);
    c3.legacy.generation = 3;
    const m3 = deriveHero(c3.run.hero, c3.legacy).maxHp;
    resolveOption(c3, ev('ancestor_statue').options[0]);
    expect(deriveHero(c3.run.hero, c3.legacy).maxHp).toBe(m3 + 14);
    expect(c3.run.hero.bonusHp).toBe(14);
  });
  it('길 잃은 요정: 병에 담으면 요정 표시, 두 번째는 회복으로', () => {
    const c = ctx(33);
    resolveOption(c, ev('lost_fairy').options[0]);
    expect(c.run.hero.fairy).toBe(true);
    c.run.hero.hp = 1;
    const lines = resolveOption(c, ev('lost_fairy').options[0]).lines;
    expect(lines.join()).toMatch(/이미 요정/);
    expect(c.run.hero.hp).toBeGreaterThan(1);
  });
  it('체스 유령: 영혼을 걸면 먼저 내고, 이기면 세 배', () => {
    const c = ctx(34);
    const o = ev('chess_ghost').options[1];
    c.run.soulsThisRun = 2;
    expect(optionDisabled(o, c)).toBe(true);
    c.run.soulsThisRun = 10;
    c.rng.chance = () => true;
    resolveOption(c, o);
    expect(c.run.soulsThisRun).toBe(10 - 5 + 15);
    c.rng.chance = () => false;
    resolveOption(c, o);
    expect(c.run.soulsThisRun).toBe(15);
  });
  it('미믹 왕·쥐떼: 확률은 이름에 표시, 전투 몹이 실제로 있음', () => {
    expect(ev('mimic_king').options[0].label).toMatch(/33%/);
    expect(ev('mimic_king').options[0].roll![0].p).toBeCloseTo(1 / 3);
    const c = ctx(35);
    for (const id of ['rat_swarm', 'mimic_king', 'chess_ghost']) {
      for (const o of ev(id).options) {
        const b = o.result?.battle;
        if (b?.mobs) for (const m of b.mobs) expect(ENEMIES[m]).toBeTruthy();
        if (b?.elite) expect(ENEMIES[b.elite]).toBeTruthy();
      }
    }
    c.run.gold = 100;
    resolveOption(c, ev('rat_swarm').options[0]);
    expect(c.run.gold).toBe(80);
  });
  it('새 이벤트 5종: 모든 선택지가 결과 문장을 낸다', () => {
    for (const id of ['rat_swarm', 'mimic_king', 'chess_ghost', 'ancestor_statue', 'lost_fairy']) {
      for (const o of ev(id).options) {
        const c = ctx(79);
        c.run.gold = 999;
        c.run.soulsThisRun = 99;
        expect(resolveOption(c, o).text.length).toBeGreaterThan(0);
      }
    }
  });
  it('무기·갑옷 거치대: 서로 다른 장비 3개를 늘어놓고, 착용 중인 것은 빼고, 최소 희귀도 지킴', () => {
    const c = ctx(41);
    resolveOption(c, ev('weapon_rack').options[0]);
    const ws = c.run.pendingChoice!;
    expect(ws).toHaveLength(3);
    expect(new Set(ws.map((i) => i.base)).size).toBe(3);
    for (const it of ws) expect(['weapon1h', 'weapon2h']).toContain(BASE_BY_ID[it.base].category);
    const worn = c.run.hero.equipment.weapon1?.base;
    if (worn) expect(ws.map((i) => i.base)).not.toContain(worn);
    for (let seed = 0; seed < 20; seed++) {
      const items = rackItems(new Rng(seed), 2, 'armor', [], 3, 'rare');
      expect(new Set(items.map((i) => BASE_BY_ID[i.base].category)).size).toBe(3);
      for (const it of items) {
        expect(['helmet', 'chest', 'legs', 'gloves', 'boots']).toContain(BASE_BY_ID[it.base].category);
        expect(it.rarity).not.toBe('common');
      }
    }
  });
  it('행운의 고양이: [행운의 손]을 새기고, 있으면 한 단계 짙게', () => {
    const c = ctx(42);
    applyRewards(c, [{ t: 'trait', id: 'lucky_hand' }]);
    expect(c.legacy.traits).toContain('lucky_hand');
    const lines = applyRewards(c, [{ t: 'trait', id: 'lucky_hand' }]);
    expect(lines.join()).toMatch(/짙어졌다/);
    expect(ev('lucky_cat').options[0].label).toMatch(/40%/);
  });
  it('드워프 선술집: 한잔하면 회복 + 취기(이동 속도 감소)', () => {
    const c = ctx(43);
    c.run.gold = 50;
    const s0 = deriveHero(c.run.hero, c.legacy).speed;
    resolveOption(c, ev('dwarf_tavern').options[0]);
    expect(c.run.hero.buffs?.some((b) => b.id === 'tipsy')).toBe(true);
    expect(deriveHero(c.run.hero, c.legacy).speed).toBeLessThan(s0);
  });
  it('떠도는 수녀: 저주가 있을 때만, 헌금하면 저주 단계 −1', () => {
    const c = ctx(44);
    expect(ev('nun').when!(c)).toBe(false);
    const curse = Object.values(TRAIT_BY_ID).find((t) => t.kind === 'curse')!;
    c.legacy.traits.push(curse.id);
    expect(ev('nun').when!(c)).toBe(true);
    c.run.gold = 100;
    resolveOption(c, ev('nun').options[0]);
    expect(c.legacy.traits).not.toContain(curse.id);
  });
  it('새 이벤트 5종(거치대·수녀·고양이·선술집): 모든 선택지가 결과 문장을 내고 전투 몹이 있음', () => {
    for (const id of ['weapon_rack', 'armor_rack', 'nun', 'lucky_cat', 'dwarf_tavern']) {
      for (const o of ev(id).options) {
        for (const b of [o.result?.battle, o.fail?.battle, ...(o.roll ?? []).map((r) => r.battle)]) {
          if (b?.mobs) for (const m of b.mobs) expect(ENEMIES[m]).toBeTruthy();
          if (b?.elite) expect(ENEMIES[b.elite]).toBeTruthy();
        }
        const c = ctx(80);
        c.run.gold = 999;
        c.run.soulsThisRun = 99;
        c.legacy.traits.push(Object.values(TRAIT_BY_ID).find((t) => t.kind === 'curse')!.id);
        expect(resolveOption(c, o).text.length).toBeGreaterThan(0);
      }
    }
  });
  it('이번 판 효과: 할인은 큰 쪽·한 번 쓰면 사라짐, 나머지는 더해지고 상한', () => {
    const c = ctx(90);
    addRunMod(c.run, 'shopDiscount', 0.3);
    addRunMod(c.run, 'shopDiscount', 0.2);
    expect(c.run.mods?.shopDiscount).toBe(0.3);
    expect(discounted(100, 0.3)).toBe(70);
    expect(discounted(1, 0.5)).toBe(1);
    expect(takeShopDiscount(c.run)).toBe(0.3);
    expect(takeShopDiscount(c.run)).toBe(0);
    for (let i = 0; i < 5; i++) addRunMod(c.run, 'cdBonus', 0.1);
    expect(c.run.hero.cdBonus).toBeCloseTo(0.3);
    addRunMod(c.run, 'soulBonus', 0.3);
    expect(activeRunMods(c.run).map((m) => m.key).sort()).toEqual(['cdBonus', 'soulBonus']);
  });
  it('마력 수정: 재사용 대기 감소가 cdSpeed를 올림', () => {
    const c = ctx(91);
    const before = deriveHero(c.run.hero, c.legacy).cdSpeed;
    addRunMod(c.run, 'cdBonus', 0.1);
    expect(deriveHero(c.run.hero, c.legacy).cdSpeed).toBeCloseTo(before / 0.9);
  });
  it('드워프 수레: 가보 보호가 소실 확률을 낮추고, 가보가 있을 때만 나옴', () => {
    const c = ctx(92);
    expect(ev('dwarf_cart').when!(c)).toBe(false);
    c.run.hero.heirlooms = ['x'];
    expect(ev('dwarf_cart').when!(c)).toBe(true);
    expect(heirloomLossChance(c.legacy, 0.2)).toBeCloseTo(heirloomLossChance(c.legacy) - 0.2);
    expect(heirloomLossChance(c.legacy, 0.9)).toBe(0.05);
    // 보호 최대면 소실 5% — 100번 중 대부분 살아남음
    let lost = 0;
    for (let i = 0; i < 100; i++) {
      const L = newLegacy();
      const run = newRun(L, 200 + i);
      const it = generateItem(new Rng(i), 1, 'rare');
      run.hero.equipment.chest = it;
      run.hero.heirlooms = [it.uid];
      run.mods = { heirloomGuard: 0.3 };
      lost += resolveDeath(L, run, '고블린', new Rng(i)).heirloomsLost.length;
    }
    expect(lost).toBeLessThan(25);
  });
  it('은둔자: 재분배해도 합계 그대로, 1 아래로 안 내려가고 startBase도 같이 옮김', () => {
    const c = ctx(93);
    const h = c.run.hero;
    h.base = { str: 20, dex: 10, int: 5 };
    h.startBase = { ...h.base };
    respecStats(h, 'focus', 0.4);
    expect(h.base).toEqual({ str: 22, dex: 10, int: 3 });
    expect(h.startBase).toEqual(h.base);
    h.base = { str: 20, dex: 10, int: 5 };
    respecStats(h, 'balance', 0.2);
    expect(h.base.str + h.base.dex + h.base.int).toBe(35);
    expect(h.base.str).toBe(16);
    expect(h.base.int).toBe(7);
    h.base = { str: 5, dex: 1, int: 1 };
    respecStats(h, 'focus', 0.4);
    expect(Math.min(h.base.str, h.base.dex, h.base.int)).toBeGreaterThanOrEqual(1);
  });
  it('새 이벤트 6종(포로·수레·수정·등불·다리·은둔자): 모든 선택지가 결과 문장을 내고 전투 몹이 있음', () => {
    for (const id of ['prisoner', 'dwarf_cart', 'mana_crystal', 'soul_lantern', 'collapsed_bridge', 'hermit']) {
      expect(ev(id).options.some(isNeutralOption)).toBe(true);
      for (const o of ev(id).options) {
        for (const b of [o.result?.battle, o.fail?.battle, ...(o.roll ?? []).map((r) => r.battle)]) {
          if (b?.mobs) for (const m of b.mobs) expect(ENEMIES[m]).toBeTruthy();
          if (b?.elite) expect(ENEMIES[b.elite]).toBeTruthy();
        }
        const c = ctx(81);
        c.run.gold = 999;
        c.run.soulsThisRun = 99;
        c.run.hero.heirlooms = ['x'];
        const r = resolveOption(c, o);
        expect(r.text.length).toBeGreaterThan(0);
        expect(applyRewards(c, []).length).toBe(0);
      }
    }
  });

  it('악마 상인: 이번 판 최대 HP −20% 대가로 전설 장비, HP는 새 최대치를 넘지 않음', () => {
    const c = ctx(101);
    const h = c.run.hero;
    const max0 = deriveHero(h, c.legacy).maxHp;
    h.hp = max0;
    const lines = resolveOption(c, ev('demon_merchant').options[0]).lines;
    const max1 = deriveHero(h, c.legacy).maxHp;
    expect(max1).toBe(max0 - Math.round(max0 * 0.2));
    expect(h.hp).toBeLessThanOrEqual(max1);
    expect(c.run.pendingLoot?.[0].rarity).toBe('legendary');
    expect(lines.join(' ')).toMatch(/최대 HP -\d+ \(이번 판\)/);
  });
  it('길 잃은 아이: 축복 확정 + 아이 호위(받는 피해 +30%)', () => {
    const c = ctx(102);
    const taken0 = deriveHero(c.run.hero, c.legacy).takenMult;
    resolveOption(c, ev('lost_child').options[0]);
    expect(c.legacy.traits.some((t) => TRAITS_KIND(t) === 'blessing')).toBe(true);
    expect(deriveHero(c.run.hero, c.legacy).takenMult).toBeCloseTo(taken0 * 1.3);
  });
  it('점괘 뼈: 시야 너머 열까지 공개(보스 앞까지만), 다 보이면 안 나옴', () => {
    const c = ctx(103);
    const map = c.run.map;
    const sight = deriveHero(c.run.hero, c.legacy).sight;
    expect(canReveal(c.run, sight)).toBe(true);
    applyRewards(c, [{ t: 'reveal', cols: 3 }]);
    expect(map.revealTo).toBe(Math.min(map.cols - 1, sight + 3));
    const far = Object.values(map.nodes).find((n) => n.col === map.revealTo && n.type !== 'boss')!;
    expect(isRevealed(map, far, 0, sight)).toBe(true);
    applyRewards(c, [{ t: 'reveal', cols: 99 }]);
    expect(map.revealTo).toBe(map.cols - 1);
    expect(canReveal(c.run, sight)).toBe(false);
  });
  it('마왕의 메아리: 표식 저주 + 영혼, 이미 있으면 단계가 짙어짐', () => {
    const c = ctx(104);
    c.run.floor = 2;
    resolveOption(c, ev('throne_echo').options[0]);
    expect(c.legacy.traits).toContain('demon_mark');
    expect(c.run.soulsThisRun).toBeGreaterThan(14);
    resolveOption(c, ev('throne_echo').options[0]);
    expect(c.legacy.traitLv?.demon_mark).toBe(2);
  });
  it('움직이는 초상화: 쓰러질 때 잃은 가보를 기억하고 되찾으면 장비 획득 대기열로', () => {
    const L = newLegacy();
    let lostTotal = 0;
    for (let i = 0; i < 40 && lostTotal < 7; i++) {
      const run = newRun(L, 300 + i);
      const it = generateItem(new Rng(i), 1, 'rare');
      run.hero.equipment.chest = it;
      run.hero.heirlooms = [it.uid];
      lostTotal += resolveDeath(L, run, '고블린', new Rng(i)).heirloomsLost.length;
    }
    expect(lostTotal).toBeGreaterThan(0);
    expect(L.lostHeirlooms!.length).toBe(Math.min(lostTotal, LOST_HEIRLOOM_MAX));
    const run = newRun(L, 999);
    const c: EventCtx = { run, legacy: L, rng: new Rng(5) };
    expect(ev('painting').when!(c)).toBe(true);
    const last = L.lostHeirlooms![L.lostHeirlooms!.length - 1];
    const lines = applyRewards(c, [{ t: 'recoverLost' }]);
    expect(run.pendingLoot?.[0].uid).toBe(last.uid);
    expect(lines[0]).toMatch(/되찾았다/);
    L.lostHeirlooms = [];
    expect(ev('painting').when!(c)).toBe(false);
    expect(applyRewards(c, [{ t: 'recoverLost' }]).length).toBe(0);
  });
  it('새 이벤트 5종(악마 상인·아이·점괘·메아리·초상화): 모든 선택지가 결과 문장을 내고 전투 몹이 있음', () => {
    for (const id of ['demon_merchant', 'lost_child', 'oracle_bones', 'throne_echo', 'painting']) {
      expect(ev(id).options.some(isNeutralOption)).toBe(true);
      for (const o of ev(id).options) {
        for (const b of [o.result?.battle, o.fail?.battle, ...(o.roll ?? []).map((r) => r.battle)]) {
          if (b?.mobs) for (const m of b.mobs) expect(ENEMIES[m]).toBeTruthy();
          if (b?.elite) expect(ENEMIES[b.elite]).toBeTruthy();
        }
        const c = ctx(82);
        c.run.gold = 999;
        c.run.soulsThisRun = 99;
        c.legacy.lostHeirlooms = [generateItem(new Rng(1), 1, 'epic')];
        const r = resolveOption(c, o);
        expect(r.text.length).toBeGreaterThan(0);
      }
    }
  });
  it('건너뛰기: 연결된 길로만 가고 보스 앞 방을 고르는 자리(cols−3)에서 멈춤, 보상 없음', () => {
    const c = ctx(110);
    const map = c.run.map;
    const start = map.columns[2][0];
    c.run.currentNode = start;
    expect(skipRoom(map, start)).toBe(map.cols - 3 - 2);
    const gold0 = c.run.gold;
    const lines = applyRewards(c, [{ t: 'skip', cols: 3 }]);
    expect(map.nodes[c.run.currentNode!].col).toBe(5);
    expect(lines[0]).toMatch(/방 3개를 건너뛰었다/);
    expect(c.run.gold).toBe(gold0);
    // 길을 따라 이어졌는지: 5열 노드가 2열에서 닿을 수 있어야 함
    const reach = new Set([start]);
    for (let col = 2; col < 5; col++) for (const id of [...reach]) if (map.nodes[id].col === col) map.nodes[id].next.forEach((n) => reach.add(n));
    expect(reach.has(c.run.currentNode!)).toBe(true);
    applyRewards(c, [{ t: 'skip', cols: 'boss' }]);
    const at = map.nodes[c.run.currentNode!];
    expect(at.col).toBe(map.cols - 3);
    expect(choicesFrom(map, at.id).every((n) => n.col === map.cols - 2 && n.type !== 'boss')).toBe(true);
    expect(skipRoom(map, at.id)).toBe(0);
    expect(applyRewards(c, [{ t: 'skip', cols: 3 }]).length).toBe(0);
    c.run.map = mapForFloor(1, FINAL_FLOOR);
    expect(skipRoom(c.run.map, null)).toBe(0);
  });
  it('문지기·차원문은 건너뛸 방이 충분할 때만, 낡은 지도는 더 볼 곳이 있을 때만 나옴', () => {
    const c = ctx(111);
    const map = c.run.map;
    c.run.currentNode = map.columns[3][0];
    expect(ev('gatekeeper').when!(c)).toBe(true);
    expect(ev('portal').when!(c)).toBe(true);
    expect(ev('old_map').when!(c)).toBe(true);
    c.run.currentNode = map.columns[map.cols - 6][0];
    expect(ev('gatekeeper').when!(c)).toBe(false);
    expect(ev('portal').when!(c)).toBe(true);
    c.run.currentNode = map.columns[map.cols - 5][0];
    expect(ev('portal').when!(c)).toBe(false);
    c.run.currentNode = map.columns[3][0];
    resolveOption(c, ev('old_map').options[0]);
    expect(map.revealTo).toBe(map.cols - 1);
    expect(ev('old_map').when!(c)).toBe(false);
  });
  it('문지기 통행료: 금화를 내고 보스 바로 앞까지', () => {
    const c = ctx(112);
    c.run.currentNode = c.run.map.columns[1][0];
    c.run.gold = 100;
    const lines = resolveOption(c, ev('gatekeeper').options[1]).lines;
    expect(c.run.gold).toBe(65);
    expect(c.run.map.nodes[c.run.currentNode!].col).toBe(c.run.map.cols - 3);
    expect(lines.join(' ')).toMatch(/보스 앞/);
  });
  it('라이벌 가문 협력: 투지를 받고 함께 전투, 이기면 금화·경험치', () => {
    const c = ctx(113);
    const r = resolveOption(c, ev('rival_family').options[0]);
    expect(c.run.hero.buffs?.some((b) => b.id === 'might')).toBe(true);
    expect(r.battle?.kind).toBe('battle');
    expect(r.battle?.reward.some((x) => x.t === 'gold')).toBe(true);
  });
  it('새 이벤트 4종(낡은 지도·문지기·라이벌·차원문): 모든 선택지가 결과 문장을 내고 전투 몹이 있음', () => {
    for (const id of ['old_map', 'gatekeeper', 'rival_family', 'portal']) {
      expect(ev(id).options.some(isNeutralOption)).toBe(true);
      for (const o of ev(id).options) {
        for (const b of [o.result?.battle, o.fail?.battle, ...(o.roll ?? []).map((r) => r.battle)]) {
          if (b?.mobs) for (const m of b.mobs) expect(ENEMIES[m]).toBeTruthy();
          if (b?.elite) expect(ENEMIES[b.elite]).toBeTruthy();
        }
        const c = ctx(83);
        c.run.gold = 999;
        c.run.currentNode = c.run.map.columns[2][0];
        const r = resolveOption(c, o);
        expect(r.text.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('T072 이벤트 (12-17 아침): 사슬에 묶인 천사·메아리 동굴·도굴꾼·검은 마도서', () => {
  const ev = (id: string) => STORY_EVENTS.find((e) => e.id === id)!;
  it('네 이벤트가 있고 모두 떠나기 선택지가 있음', () => {
    for (const id of ['chained_angel', 'echo_cave', 'grave_robber', 'dark_tome']) {
      expect(ev(id)).toBeTruthy();
      expect(ev(id).options.some(isNeutralOption)).toBe(true);
    }
  });
  it('blessUp: 축복이 없으면 새 축복 2단계, 있으면 덜 짙은 것부터 짙게, 최대 단계에서 멈춤', () => {
    const c = ctx(5);
    c.legacy.traits = [];
    const l1 = applyRewards(c, [{ t: 'blessUp', n: 2 }]);
    const bl = c.legacy.traits.filter((id) => TRAITS_KIND(id) === 'blessing');
    expect(bl.length).toBe(1);
    expect(c.legacy.traitLv?.[bl[0]]).toBe(2);
    expect(l1[0]).toMatch(/새겨졌다 \(2단계\)/);
    const l2 = applyRewards(c, [{ t: 'blessUp', n: 2 }]);
    expect(c.legacy.traitLv?.[bl[0]]).toBe(3);
    expect(l2[0]).toMatch(/2→3단계/);
    // 저주는 건드리지 않음
    c.legacy.traits.push('demon_mark');
    applyRewards(c, [{ t: 'blessUp', n: 1 }]);
    expect(c.legacy.traitLv?.demon_mark ?? 1).toBe(1);
  });
  it('echoSkill: 마지막으로 고른 스킬을 ±1, 1 아래로는 안 내려감', () => {
    const c = ctx(6);
    const h = c.run.hero;
    h.skills = { slash: 3, fireball: 1 };
    h.equipped = ['slash', 'fireball'];
    expect(echoSkillTarget(h, 1)).toBe('slash');
    h.lastSkill = 'fireball';
    expect(echoSkillTarget(h, 1)).toBe('fireball');
    expect(echoSkillTarget(h, -1)).toBeNull();
    expect(applyRewards(c, [{ t: 'echoSkill', d: -1 }]).length).toBe(0);
    expect(h.skills.fireball).toBe(1);
    applyRewards(c, [{ t: 'echoSkill', d: 1 }]);
    expect(h.skills.fireball).toBe(2);
    applyRewards(c, [{ t: 'echoSkill', d: -1 }]);
    expect(h.skills.fireball).toBe(1);
    h.skills.fireball = SKILL_BY_ID.fireball.maxLevel;
    expect(echoSkillTarget(h, 1)).toBeNull();
    expect(ev('echo_cave').when!(c)).toBe(false);
  });
  it('vaultTrade: 가장 값싼 가보를 내주고 한 단계 높은 장비(또는 전설)를 장비 획득 화면으로', () => {
    const c = ctx(7);
    expect(ev('grave_robber').when!(c)).toBe(false);
    const rng = new Rng(3);
    const cheap = generateItem(rng, 1, 'common');
    const epic = generateItem(rng, 1, 'epic');
    c.legacy.vault = [epic, cheap];
    expect(vaultTradeTarget(c.legacy)).toBe(cheap);
    expect(ev('grave_robber').when!(c)).toBe(true);
    applyRewards(c, [{ t: 'vaultTrade', legendaryP: 0 }]);
    expect(c.legacy.vault).toEqual([epic]);
    expect(c.run.pendingLoot?.[0].rarity).toBe('rare');
    applyRewards(c, [{ t: 'vaultTrade', legendaryP: 1 }]);
    expect(c.legacy.vault.length).toBe(0);
    expect(c.run.pendingLoot?.[1].rarity).toBe('legendary');
  });
  it('검은 마도서: 끝까지 읽으면 새 스킬과 저주', () => {
    const c = ctx(8);
    c.legacy.traits = [];
    const before = Object.keys(c.run.hero.skills).length;
    resolveOption(c, ev('dark_tome').options[0]);
    expect(Object.keys(c.run.hero.skills).length).toBe(before + 1);
    expect(c.legacy.traits.some((id) => TRAITS_KIND(id) === 'curse')).toBe(true);
  });
});

describe('T072 이벤트 (12-17 낮): 독 늪·수련 허수아비·가문 깃발·전쟁 북·바위에 꽂힌 검', () => {
  const ev = (id: string) => STORY_EVENTS.find((e) => e.id === id)!;
  it('다섯 이벤트가 있고 떠나기(또는 비용 없는 돌아가기)가 있음', () => {
    for (const id of ['training_dummy', 'banner', 'war_drum', 'ancestral_sword']) expect(ev(id).options.some(isNeutralOption)).toBe(true);
    // 독 늪: '돌아간다'가 비용·판정 없이 항상 고를 수 있는 떠나기 역할
    expect(ev('swamp').noLeave).toBe(true);
    expect(ev('swamp').options.some((o) => !o.gold && !o.souls && !o.check && !o.roll && !o.result?.battle && o.result?.rewards?.every((r) => r.t === 'narrow'))).toBe(true);
  });
  it('narrow: 다음 방 선택지가 하나로, 그 하나는 원래 이어진 방', () => {
    const c = ctx(4);
    c.run.currentNode = null;
    const before = choicesFrom(c.run.map, null).map((n) => n.id);
    expect(before.length).toBeGreaterThanOrEqual(2);
    expect(hasFork(c.run)).toBe(true);
    const lines = applyRewards(c, [{ t: 'narrow' }]);
    expect(lines[0]).toMatch(/좁혀졌다/);
    const after = choicesFrom(c.run.map, null);
    expect(after.length).toBe(1);
    expect(before).toContain(after[0].id);
    expect(hasFork(c.run)).toBe(false);
    // 다음 방으로 가면 다시 원래대로 고름
    c.run.currentNode = after[0].id;
    expect(choicesFrom(c.run.map, after[0].id).map((n) => n.id)).toEqual(c.run.map.nodes[after[0].id].next);
  });
  it('banner: 다음 세대 금화로 모이고(상한), 계승 때 carry.gold에 더해진 뒤 비워짐', () => {
    const c = ctx(5);
    applyRewards(c, [{ t: 'banner', n: 25 }]);
    expect(c.legacy.bannerGold).toBe(25);
    for (let i = 0; i < 10; i++) applyRewards(c, [{ t: 'banner', n: 60 }]);
    expect(c.legacy.bannerGold).toBe(BANNER_MAX);
    const carry = computeCarry(c.legacy, c.run, new Rng(1));
    expect(carry.gold).toBe(BANNER_MAX);
    expect(c.legacy.bannerGold).toBeUndefined();
    c.legacy.carry = carry;
    const next = newRun(c.legacy, 9);
    expect(next.gold).toBe(BANNER_MAX);
  });
  it('전쟁 북: 다음 전투 적 수·경험치 2배, 한 전투 뒤 사라짐', () => {
    const c = ctx(6);
    expect(deriveHero(c.run.hero, c.legacy).enemyCountMult).toBe(1);
    resolveOption(c, ev('war_drum').options[0]);
    const d = deriveHero(c.run.hero, c.legacy);
    expect(d.enemyCountMult).toBe(2);
    expect(d.xpMult).toBe(2);
    tickBuffs(c.run.hero);
    expect(deriveHero(c.run.hero, c.legacy).xpMult).toBe(1);
  });
  it('바위에 꽂힌 검: 힘이 충분하면 전설 한손 무기', () => {
    const c = ctx(7);
    c.run.hero.base.str = 99;
    resolveOption(c, ev('ancestral_sword').options[0]);
    const it = c.run.pendingLoot?.[0];
    expect(it?.rarity).toBe('legendary');
    expect((BASE_BY_ID[it!.base] ?? NAMED_BY_ID[it!.base])?.category).toBe('weapon1h');
  });
});

describe('T072 이벤트 (12-17 오후): 가보의 울림·핏빛 달·역병 의사·악마의 계약서', () => {
  const ev = (id: string) => STORY_EVENTS.find((e) => e.id === id)!;
  const withHeirloom = (seed: number) => {
    const c = ctx(seed);
    const it = generateItem(new Rng(seed), 1, 'rare');
    c.legacy.vault.push(it);
    expect(takeFromVault(c.legacy, c.run.hero, it.uid)).toBe(true);
    return { c, it };
  };
  it('네 이벤트 모두 떠나기 선택지가 있음(역병 의사는 자동 추가)', () => {
    for (const id of ['heirloom_echo', 'blood_moon', 'demon_contract']) expect(ev(id).options.some(isNeutralOption)).toBe(true);
    expect(ev('plague_doctor').noLeave).toBeFalsy();
  });
  it('가보의 울림: 들고 온 가보가 있을 때만, 강화 +n (최대 단계에서 멈춤)', () => {
    const c0 = ctx(11);
    expect(heirloomUpTarget(c0.run.hero)).toBeNull();
    expect(ev('heirloom_echo').when!(c0)).toBe(false);
    const { c, it } = withHeirloom(12);
    expect(carriedHeirlooms(c.run.hero).map((x) => x.uid)).toEqual([it.uid]);
    expect(ev('heirloom_echo').when!(c)).toBe(true);
    const before = { ...it.opts };
    const lines = applyRewards(c, [{ t: 'heirloomUp', n: 2 }]);
    expect(it.plus).toBe(2);
    expect(lines[0]).toMatch(/\+0 → \+2/);
    for (const k of Object.keys(before) as (keyof typeof before)[]) expect(it.opts[k]!).toBeGreaterThanOrEqual(before[k]!);
    for (let i = 0; i < 20; i++) applyRewards(c, [{ t: 'heirloomUp', n: 2 }]);
    expect(it.plus).toBe(FORGE_MAX);
    expect(ev('heirloom_echo').when!(c)).toBe(false);
  });
  it('핏빛 달: 전투 3번 동안 적 수·경험치 1.5배', () => {
    const c = ctx(13);
    resolveOption(c, ev('blood_moon').options[0]);
    const d = deriveHero(c.run.hero, c.legacy);
    expect(d.enemyCountMult).toBe(1.5);
    expect(d.xpMult).toBe(1.5);
    tickBuffs(c.run.hero);
    tickBuffs(c.run.hero);
    expect(deriveHero(c.run.hero, c.legacy).xpMult).toBe(1.5);
    tickBuffs(c.run.hero);
    expect(deriveHero(c.run.hero, c.legacy).xpMult).toBe(1);
  });
  it('역병 의사: 저주가 있을 때만, 시술은 저주를 없애거나(65%) 다른 저주로(35%)', () => {
    const c = ctx(14);
    c.legacy.traits = c.legacy.traits.filter((id) => TRAITS_KIND(id) !== 'curse');
    expect(ev('plague_doctor').when!(c)).toBe(false);
    const curse = Object.values(TRAIT_BY_ID).find((t) => t.kind === 'curse')!.id;
    let removed = 0, swapped = 0;
    for (let s = 0; s < 200; s++) {
      const k = ctx(100 + s);
      k.legacy.traits = [curse];
      k.run.gold = 999;
      expect(ev('plague_doctor').when!(k)).toBe(true);
      resolveOption(k, ev('plague_doctor').options[0]);
      const left = k.legacy.traits.filter((id) => TRAITS_KIND(id) === 'curse');
      if (!left.length) removed++;
      else swapped++;
    }
    expect(removed).toBeGreaterThan(100);
    expect(swapped).toBeGreaterThan(40);
  });
  it('악마의 계약서: 피해 +50%, 쓰러지면 영혼 0 · 승리하면 그대로, 서명 후엔 안 나옴', () => {
    const c = ctx(15);
    const base = deriveHero(c.run.hero, c.legacy).damageMult;
    resolveOption(c, ev('demon_contract').options[0]);
    expect(c.run.hero.pact).toBe(true);
    expect(deriveHero(c.run.hero, c.legacy).damageMult).toBeCloseTo(base * PACT_DMG);
    expect(ev('demon_contract').when!(c)).toBe(false);
    c.run.soulsThisRun = 30;
    const souls = c.legacy.souls;
    resolveDeath(c.legacy, c.run, '해골병', new Rng(1));
    expect(c.legacy.souls).toBe(souls);
    const v = ctx(16);
    applyRewards(v, [{ t: 'pact' }]);
    v.run.soulsThisRun = 30;
    const s2 = v.legacy.souls;
    resolveDeath(v.legacy, v.run, '마왕', new Rng(1), true);
    expect(v.legacy.souls).toBe(s2 + 30);
  });
});
