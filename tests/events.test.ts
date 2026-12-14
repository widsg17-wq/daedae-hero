import { describe, expect, it } from 'vitest';
import tileList from '../assets-src/tile_list_v1.7?raw';
import { STORY_EVENTS } from '../src/data/storyEvents';
import { ENEMIES } from '../src/data/enemies';
import { applyRewards, checkChance, cleansePrice, isNeutralOption, optionLabel, resolveOption, sureValue, type EventCtx } from '../src/logic/events';
import { deriveHero, newLegacy, newRun } from '../src/logic/lineage';
import { difficultyAt, waveSize } from '../src/logic/leveling';
import { Rng } from '../src/logic/rng';
import { generateItem } from '../src/logic/equipment';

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
