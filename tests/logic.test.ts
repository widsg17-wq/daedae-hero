import { describe, expect, it } from 'vitest';
import { Rng } from '../src/logic/rng';
import { choicesFrom, generateFinalMap, generateMap, isRevealed, mapForFloor, ROOMS_PER_FLOOR } from '../src/logic/map';
import { addAugment, augmentOptions, equipSkill, hasFreeSlot, learnSkill, meetsReq, offerSkills, rollAugment, AUGMENT_PITY } from '../src/logic/skills';
import { SKILL_BY_ID, SKILLS } from '../src/data/skills';
import { castSpeedFor, cooldownSpeedFor, evasionFor, maxHpFor, moveSpeedFor, skillDamage, type Stats } from '../src/logic/stats';
import { awakenLegacySkill, legacySkillState, computeCarry, removeTrait, returnToVault, takeFromVault, traitLevel, upgradeTrait, VAULT_CARRY, SAVE_VERSION, addTrait, applyRoomClearHeal, bequeath, buyUpgrade, createHeir, deriveHero, equipItem, newLegacy, newRun, resolveDeath } from '../src/logic/lineage';
import { clearSave, isRecovered, loadSave, migrate, resumeTarget, slotSummary, writeSave } from '../src/logic/save';
import { SUB_STATS, equipInto, generateItem, isTwoHanded, itemPrice, rollRarity, type Equipment } from '../src/logic/equipment';
import { CastSystem } from '../src/logic/castQueue';
import { itemName, NAMED_BY_ID, NAMED_ITEMS } from '../src/data/equipment';

const S = (o: Partial<Stats> = {}): Stats => ({ str: 5, dex: 5, int: 5, ...o });

describe('rng', () => {
  it('is deterministic', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
  });
});

describe('stats (GDD 4.1, 엔드게임 200 기준)', () => {
  it('move speed: 완만한 로그 곡선, 30에서 약 +28%', () => {
    expect(moveSpeedFor(S({ dex: 0 }))).toBeCloseTo(80);
    expect(moveSpeedFor(S({ dex: 30 })) / 80 - 1).toBeCloseTo(0.277, 2);
    const g1 = moveSpeedFor(S({ dex: 20 })) - moveSpeedFor(S({ dex: 10 }));
    const g2 = moveSpeedFor(S({ dex: 110 })) - moveSpeedFor(S({ dex: 100 }));
    expect(g2).toBeLessThan(g1);
  });
  it('evasion converges below 50%', () => {
    expect(evasionFor(S({ dex: 200 }))).toBeLessThan(0.5);
    expect(evasionFor(S({ dex: 1000 }))).toBeLessThan(0.5);
    expect(evasionFor(S({ dex: 30 }))).toBeCloseTo(0.156, 2);
  });
  it('cast speed and cooldown speed are 3x at 200', () => {
    expect(castSpeedFor(S({ dex: 200 }))).toBeCloseTo(3);
    expect(cooldownSpeedFor(S({ int: 200 }))).toBeCloseTo(3);
    expect(castSpeedFor(S({ dex: 30 }))).toBeCloseTo(1.3);
  });
  it('max hp = 60 + str*5', () => {
    expect(maxHpFor(S({ str: 200 }))).toBe(1060);
  });
  it('skill damage uses per-skill scaling', () => {
    expect(skillDamage(10, 100, 0.04, 1)).toBeCloseTo(50);
    expect(skillDamage(10, 100, 0.02, 1)).toBeCloseTo(30);
  });
});

describe('map (GDD 5: 20방 + 보스, 3층 후 최종 구간)', () => {
  for (let seed = 1; seed <= 120; seed++) {
    it(`seed ${seed} is well-formed`, () => {
      const m = generateMap(seed, 1);
      expect(m.cols).toBe(ROOMS_PER_FLOOR + 1);
      const last = m.columns[m.cols - 1];
      expect(last).toHaveLength(1);
      expect(m.nodes[last[0]].type).toBe('boss');
      for (let c = 0; c < m.cols - 1; c++) {
        for (const id of m.columns[c]) {
          const n = m.nodes[id];
          expect(n.next.length).toBeGreaterThanOrEqual(1);
          expect(n.next.length).toBeLessThanOrEqual(3);
        }
        for (const id of m.columns[c + 1]) expect(m.columns[c].some((p) => m.nodes[p].next.includes(id))).toBe(true);
      }
    });
  }
  it('final map is linear and fully revealed', () => {
    const f = generateFinalMap(1);
    expect(f.final).toBe(true);
    expect(f.columns.map((c) => f.nodes[c[0]].type)).toEqual(['elite', 'elite', 'shop', 'elite', 'boss']);
    expect(isRevealed(f, f.nodes[f.columns[4][0]], 0, 1)).toBe(true);
    expect(mapForFloor(1, 4).final).toBe(true);
    expect(mapForFloor(1, 3).final).toBeFalsy();
  });
  it('choices', () => {
    const m = generateMap(7);
    expect(choicesFrom(m, null).length).toBe(m.columns[0].length);
  });
});

describe('skills (GDD 4.2)', () => {
  it('tree: multi-skill requirement', () => {
    const fs = SKILL_BY_ID.flameSlash;
    expect(meetsReq(fs, { slash: 3, fireball: 2 }, S())).toBe(false);
    expect(meetsReq(fs, { slash: 3, fireball: 3 }, S())).toBe(true);
  });
  it('3 starter skills, one per stat', () => {
    const st = SKILLS.filter((s) => s.starter);
    expect(st.map((s) => s.stat).sort()).toEqual(['dex', 'int', 'str']);
  });
  it('unequipped skills are not offered as upgrades', () => {
    const rng = new Rng(1);
    for (let i = 0; i < 300; i++) {
      const ids = offerSkills(rng, { slash: 2, fireball: 1 }, ['fireball'], S()).map((d) => d.id);
      expect(ids).not.toContain('slash');
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it('higher stat → more related offers', () => {
    const rng = new Rng(9);
    let str = 0;
    for (let i = 0; i < 2000; i++) if (offerSkills(rng, {}, [], S({ str: 80, dex: 10, int: 10 }), 1)[0].family.includes('str')) str++;
    expect(str / 2000).toBeGreaterThan(0.5);
  });
  it('slots: auto-equip when free, refuse when full unless replacing', () => {
    const eq: string[] = ['slash', 'spin', 'flameSlash'];
    expect(hasFreeSlot(eq, SKILL_BY_ID.slash)).toBe(false);
    expect(equipSkill(eq, 'fireball')).toContain('fireball');
    expect(learnSkill({}, 'x').x).toBe(1);
  });
  it('simple stat passives are removed (owner)', () => {
    for (const id of ['gale', 'magnet', 'iron']) expect(SKILL_BY_ID[id]).toBeUndefined();
  });
  it('aura skills are removed; hit-field augment offered instead (owner)', () => {
    expect(SKILLS.some((x) => (x.kind as string) === 'aura')).toBe(false);
    const rng = new Rng(3);
    let seen = false;
    for (let i = 0; i < 50; i++) if (augmentOptions(rng, SKILL_BY_ID.slash).some((a) => a.type === 'hitField')) seen = true;
    expect(seen).toBe(true);
    let f = addAugment([], { type: 'hitField', threshold: 4, seconds: 3, power: 0.25 });
    f = addAugment(f, { type: 'hitField', threshold: 4, seconds: 3, power: 0.25 });
    expect(f[0]).toEqual({ type: 'hitField', threshold: 3, seconds: 4.5, power: 0.35 });
    expect(rollAugment(rng, AUGMENT_PITY)).toBe(true);
    let list = addAugment([], { type: 'cdOnCast', seconds: 0.3 });
    list = addAugment(list, { type: 'cdOnCast', seconds: 0.2 });
    expect(list).toHaveLength(1);
    expect(list[0]).toEqual({ type: 'cdOnCast', seconds: 0.5 });
  });
});

describe('cast queue (GDD 4.1.1)', () => {
  const body = (id: string, cd = 1, cast = 0.5) => ({ ...SKILL_BY_ID.slash, id, cooldown: cd, castTime: cast });
  it('body skills fire one at a time in order', () => {
    const c = new CastSystem();
    const skills = [body('a'), body('b')];
    const f1 = c.update(0.01, skills, 1, 1);
    expect(f1).toEqual(['a']);
    expect(c.queue).toEqual(['b']);
    expect(c.update(0.3, skills, 1, 1)).toEqual([]);
    expect(c.update(0.25, skills, 1, 1)).toEqual(['b']);
  });
  it('higher cast speed → more body casts per second', () => {
    const count = (castSpeed: number) => {
      const c = new CastSystem();
      const skills = [body('a', 0.2, 0.6), body('b', 0.2, 0.6), body('c', 0.2, 0.6)];
      let n = 0;
      for (let t = 0; t < 10; t += 0.05) n += c.update(0.05, skills, castSpeed, 1).length;
      return n;
    };
    expect(count(3)).toBeGreaterThan(count(1) * 2);
  });
  it('spell fires after cast time', () => {
    const c = new CastSystem();
    const sp = { ...SKILL_BY_ID.fireball, castTime: 0.4 };
    expect(c.update(0.01, [sp], 1, 1)).toEqual([]);
    expect(c.update(0.2, [sp], 1, 1)).toEqual([]);
    expect(c.update(0.25, [sp], 1, 1)).toContain('fireball');
  });
});

const gen = (rarity: 'common' | 'rare' | 'epic' | 'legendary', baseId = 'longsword', seed = 1) => generateItem(new Rng(seed), 1, rarity, { baseId });

describe('equipment (GDD 6.4)', () => {
  it('rarity distribution ~50/30/15/5, boss epic+ only', () => {
    const rng = new Rng(11);
    const c: Record<string, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
    for (let i = 0; i < 20000; i++) c[rollRarity(rng)]++;
    expect(c.common / 20000).toBeCloseTo(0.5, 1);
    expect(c.rare / 20000).toBeCloseTo(0.3, 1);
    expect(c.epic / 20000).toBeCloseTo(0.15, 1);
    expect(c.legendary / 20000).toBeCloseTo(0.05, 1);
    for (let i = 0; i < 500; i++) expect(['epic', 'legendary']).toContain(rollRarity(rng, true));
  });
  it('elite room drop is rare+ (T014), boss source by name', () => {
    const rng = new Rng(12);
    const c: Record<string, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
    for (let i = 0; i < 10000; i++) c[rollRarity(rng, 'elite')]++;
    expect(c.common).toBe(0);
    expect(c.rare / 10000).toBeGreaterThan(0.4);
    expect(c.epic + c.legendary).toBeGreaterThan(c.rare * 0.4);
    for (let i = 0; i < 300; i++) expect(['epic', 'legendary']).toContain(rollRarity(rng, 'boss'));
  });
  it('common/rare have no effects; epic 1, legendary 2', () => {
    expect(gen('common').effects).toHaveLength(0);
    expect(gen('rare').effects).toHaveLength(0);
    expect(gen('epic').effects).toHaveLength(1);
    expect(gen('legendary').effects).toHaveLength(2);
  });
  it('price doubles per rarity', () => {
    expect(itemPrice(gen('rare'))).toBe(itemPrice(gen('common')) * 2);
    expect(itemPrice(gen('legendary'))).toBe(itemPrice(gen('common')) * 8);
  });
  it('two-handed weapon occupies both weapon slots', () => {
    const eq: Equipment = {};
    equipInto(eq, gen('common', 'dagger', 1));
    equipInto(eq, gen('common', 'longsword', 2));
    expect(eq.weapon1 && eq.weapon2).toBeTruthy();
    const out = equipInto(eq, gen('common', 'greatsword', 3));
    expect(out).toHaveLength(2);
    expect(isTwoHanded(eq.weapon1)).toBe(true);
    expect(eq.weapon2).toBeUndefined();
    const out2 = equipInto(eq, gen('common', 'dagger', 4));
    expect(out2).toHaveLength(1);
    expect(isTwoHanded(eq.weapon1)).toBe(false);
  });
});

describe('equipment sub-stats (owner)', () => {
  it('no str/dex/int on items; common has slot base option, rare +1 random', () => {
    const rng = new Rng(4);
    for (let i = 0; i < 40; i++) {
      const it = generateItem(rng, 1 + (i % 4));
      expect(Object.keys(it.opts).every((k) => SUB_STATS.includes(k as never))).toBe(true);
      expect((it as unknown as { stats?: unknown }).stats).toBeUndefined();
    }
    expect(Object.keys(generateItem(rng, 1, 'common', { baseId: 'longsword' }).opts)).toEqual(['atk']);
    expect(Object.keys(generateItem(rng, 1, 'rare', { baseId: 'longsword' }).opts).length).toBe(2);
  });
  it('epic/legendary are named items of the slot, 5 each per slot', () => {
    const cats = ['weapon1h', 'weapon2h', 'helmet', 'chest', 'legs', 'gloves', 'boots', 'ring', 'necklace'] as const;
    for (const c of cats) for (const r of ['epic', 'legendary'] as const) expect(NAMED_ITEMS.filter((n) => n.category === c && n.rarity === r).length).toBe(5);
    const it = generateItem(new Rng(2), 2, 'legendary', { category: 'boots' });
    expect(NAMED_BY_ID[it.base]?.category).toBe('boots');
    expect(it.effects.length).toBe(2);
  });
  it('multiplicative evade / damage, flat def, atk adds to skill stat', () => {
    const L = newLegacy();
    const run = newRun(L, 5);
    const h = run.hero;
    const d0 = deriveHero(h, L);
    const ev = (v: number, uid: string, base: string) => ({ uid, base, rarity: 'rare' as const, floor: 1, opts: { evade: v, dmgPct: 0.1, def: 2 }, effects: [] });
    equipItem(h, ev(0.1, 'a', 'leather_pants'));
    equipItem(h, ev(0.1, 'b', 'leather_boots'));
    const d = deriveHero(h, L);
    expect(d.evasion).toBeCloseTo(1 - (1 - d0.evasion) * 0.9 * 0.9, 5);
    expect(d.damageMult / d0.damageMult).toBeCloseTo(1.21, 5);
    expect(d.def).toBe(4);
    expect(d.stats).toEqual(d0.stats);
  });
  it('save v4 → v5 converts old stat items', () => {
    const old = { uid: 'x', base: 'ring_str', rarity: 'rare', floor: 1, stats: { str: 6 }, armor: 0.02, maxHp: 10, effects: [{ id: 'auraSurge', value: 3 }, { id: 'echo', value: 0.2 }] };
    const m = migrate({ legacy: { version: 4, vault: [old] }, run: null })!;
    const it = m.legacy.vault[0];
    expect(it.opts).toEqual({ atk: 3, hp: 10, dmgRed: 0.02 });
    expect(it.effects.map((e) => e.id)).toEqual(['echo']);
    expect(itemName(it)).toBe('반지');
  });
});

describe('traits & vault (owner)', () => {
  it('traits upgrade to max 3 and scale; removal clears level', () => {
    const L = newLegacy();
    addTrait(L, 'dragon_blood');
    const h = createHeir(L, new Rng(2));
    const hp1 = deriveHero(h, L).maxHp;
    expect(upgradeTrait(L, 'dragon_blood')).toBe(true);
    expect(upgradeTrait(L, 'dragon_blood')).toBe(true);
    expect(upgradeTrait(L, 'dragon_blood')).toBe(false);
    expect(traitLevel(L, 'dragon_blood')).toBe(3);
    expect(deriveHero(h, L).maxHp).toBeGreaterThan(hp1);
    removeTrait(L, 'dragon_blood');
    expect(traitLevel(L, 'dragon_blood')).toBe(0);
    expect(upgradeTrait(L, 'dragon_blood')).toBe(false);
  });
  it('take heirlooms from vault (max carry), return them, survivors go back on death', () => {
    const L = newLegacy();
    const items = [gen('rare', 'greatsword'), gen('epic', 'leather_cap'), gen('legendary', 'leather_vest')];
    L.vault.push(...items);
    const run = newRun(L, 9);
    expect(takeFromVault(L, run.hero, items[0].uid)).toBe(true);
    expect(run.hero.equipment.weapon1?.uid).toBe(items[0].uid);
    expect(takeFromVault(L, run.hero, items[1].uid)).toBe(true);
    expect(takeFromVault(L, run.hero, items[2].uid)).toBe(VAULT_CARRY > 2);
    expect(returnToVault(L, run.hero, items[1].uid)).toBe(true);
    expect(L.vault.map((x) => x.uid)).toContain(items[1].uid);
    // 승리 시 소실 없음 → 들고 간 가보는 전부 가보함으로
    const o = resolveDeath(L, run, '테스트', new Rng(1), true);
    expect(o.heirloomsLost).toEqual([]);
    expect(o.heirloomsReturned.map((x) => x.uid)).toEqual([items[0].uid]);
    expect(L.vault.map((x) => x.uid)).toContain(items[0].uid);
    expect(o.inherited?.uid).not.toBe(items[0].uid);
  });
  it('cast system tracks queue wait for HUD', () => {
    const c = new CastSystem();
    const a = { ...SKILL_BY_ID.slash, castTime: 1, cooldown: 5 };
    const b = { ...SKILL_BY_ID.spin, castTime: 1, cooldown: 5 };
    c.update(0.01, [a, b], 1, 1);
    c.update(0.5, [a, b], 1, 1);
    expect(c.waited[c.queue[0]]).toBeGreaterThan(0.4);
    expect(c.cdTotal[c.action!.id]).toBe(5);
  });
});

describe('lineage', () => {
  it('heir inherits pending heirloom and child gender', () => {
    const L = newLegacy();
    const sword = gen('epic', 'greatsword');
    bequeath(L, sword, 'equip');
    addTrait(L, 'dragon_blood');
    L.nextHeirGender = 'f';
    const h = createHeir(L, new Rng(5));
    expect(h.gender).toBe('f');
    expect(h.equipment.weapon1?.uid).toBe(sword.uid);
    expect(h.heirloomEquipped).toBe(sword.uid);
    expect(h.skills).toEqual({});
  });
  it('gender setting overrides', () => {
    const L = newLegacy();
    L.nextHeirGender = 'f';
    expect(createHeir(L, new Rng(1), 'm').gender).toBe('m');
    const run = newRun(L, 3, 'f');
    expect(L.nextHeirGender).toBe('f');
    expect(run.starterChosen).toBe(false);
  });
  it('no auto heal; room-clear heal only from item effect', () => {
    const L = newLegacy();
    const h = createHeir(L, new Rng(2));
    h.hp = 10;
    expect(applyRoomClearHeal(h, deriveHero(h, L))).toBe(0);
    const ring = gen('common', 'ring_str');
    ring.effects = [{ id: 'clearHeal', value: 0.1 }];
    equipItem(h, ring);
    expect(applyRoomClearHeal(h, deriveHero(h, L))).toBeGreaterThan(0);
  });
  it('death: heirloom loss ~40%, one random inherited item; victory never loses', () => {
    let lost = 0;
    for (let s = 1; s <= 400; s++) {
      const L = newLegacy();
      L.pendingHeirloom = gen('rare', 'greatsword', s);
      const run = newRun(L, s);
      run.soulsThisRun = 7;
      const out = resolveDeath(L, run, '해골병', new Rng(s));
      expect(L.souls).toBe(7);
      if (out.heirloomLost) lost++;
      const L2 = newLegacy();
      L2.pendingHeirloom = gen('rare', 'greatsword', s);
      expect(resolveDeath(L2, newRun(L2, s), '승리', new Rng(s), true).heirloomLost).toBeNull();
    }
    expect(lost / 400).toBeGreaterThan(0.3);
    expect(lost / 400).toBeLessThan(0.5);
  });
  it('inherited item is picked randomly from equipped + bag', () => {
    const seen = new Set<string>();
    for (let s = 1; s <= 60; s++) {
      const L = newLegacy();
      const run = newRun(L, s);
      const b = gen('common', 'iron_helm', s);
      equipItem(run.hero, b);
      const bagItem = gen('rare', 'band_ring', s + 100);
      run.hero.bag!.push(bagItem);
      const out = resolveDeath(L, run, 'x', new Rng(s));
      seen.add(out.inherited!.base);
    }
    expect(seen.has('band_ring')).toBe(true);
    expect(seen.has('iron_helm')).toBe(true);
    // 시작 장비(녹슨 검)는 유품 대상 아님 (오너)
    expect(seen.has('rusty_sword')).toBe(false);
  });
  it('dying before finding gear leaves no heirloom; inherited goes to vault', () => {
    const L = newLegacy();
    const run = newRun(L, 3);
    const out = resolveDeath(L, run, 'x', new Rng(1));
    expect(out.inherited).toBeNull();
    const L2 = newLegacy();
    const r2 = newRun(L2, 4);
    run.hero.bag = [];
    const ring = gen('rare', 'band_ring', 9);
    r2.hero.bag!.push(ring);
    const o2 = resolveDeath(L2, r2, 'x', new Rng(2));
    bequeath(L2, o2.inherited);
    expect(L2.vault.map((x) => x.uid)).toContain(ring.uid);
    expect(L2.pendingHeirloom).toBeNull();
  });
  it('soul tree: prerequisites gate nodes, costs souls (owner)', () => {
    const L = newLegacy();
    L.souls = 100;
    expect(buyUpgrade(L, 'bloodline')).toBe(false); // 가문의 기억 1 필요
    expect(buyUpgrade(L, 'memory')).toBe(true);
    expect(L.souls).toBe(85);
    expect(buyUpgrade(L, 'bloodline')).toBe(true);
    expect(L.souls).toBe(75);
  });
  it('soul tree carry: stats %, gold, skill, heir choice', () => {
    const L = newLegacy();
    L.upgrades = { memory: 1, coffer: 1, secret_art: 4, keepsake: 1 };
    const run = newRun(L, 7);
    run.hero.base.str += 40;
    run.gold = 100;
    run.hero.skills = { slash: 3 };
    run.hero.equipped = ['slash'];
    run.hero.bag = [gen('rare', 'band_ring', 3), gen('common', 'iron_helm', 4)];
    let skillSeen = false;
    for (let s = 1; s < 20; s++) if (computeCarry(L, run, new Rng(s)).skill?.lv === 3) skillSeen = true;
    expect(skillSeen).toBe(true);
    const c = computeCarry(L, run, new Rng(1));
    expect(c.stats?.str).toBe(4);
    expect(c.gold).toBe(20);
    L.carry = c;
    const next = newRun(L, 8);
    expect(next.gold).toBe(20);
    expect(next.hero.base.str).toBeGreaterThanOrEqual(9);
    expect(L.carry).toEqual({});
    const out = resolveDeath(L, run, 'x', new Rng(2));
    expect(out.candidates.length).toBe(2);
  });
  it('preserved skill (owner 2026-12-13): keeps level+augments, dormant until learned, lost if never learned', () => {
    const L = newLegacy();
    L.upgrades = { memory: 2, secret_art: 4, secret_choice: 2 };
    const run = newRun(L, 7);
    run.hero.skills = { slash: 4, dagger: 2, fireball: 1 };
    run.hero.augments = { slash: [{ type: 'cdOnCast', seconds: 0.5 }] };
    let c = computeCarry(L, run, new Rng(1));
    for (let s = 2; !c.skillOptions && s < 50; s++) c = computeCarry(L, run, new Rng(s));
    expect(c.skillOptions?.length).toBe(3); // 비전 고르기 2레벨 = 3개 중 하나
    L.carry = { skill: { id: 'slash', lv: 4, augments: run.hero.augments.slash } };
    const next = newRun(L, 9);
    const h = next.hero;
    expect(h.skills.slash ?? 0).toBe(0); // 배우기 전엔 없음
    expect(awakenLegacySkill(h)).toBeNull();
    expect(legacySkillState(h, 'slash')).toBe('dormant');
    expect(legacySkillState(h, 'dagger')).toBeNull();
    h.skills.slash = 1; // 배움(해제)
    expect(awakenLegacySkill(h)?.id).toBe('slash');
    expect(legacySkillState(h, 'slash')).toBe('awakened');
    expect(h.skills.slash).toBe(4);
    expect(h.augments.slash?.length).toBe(1);
    expect(awakenLegacySkill(h)).toBeNull(); // 한 번만
    // 못 배우고 죽으면: 보존 후보에 없음 → 사라짐
    const L2 = newLegacy();
    L2.upgrades = { memory: 2, secret_art: 4 };
    L2.carry = { skill: { id: 'fireball', lv: 5 } };
    const r2 = newRun(L2, 3);
    r2.hero.skills = { dagger: 1 };
    for (let s = 1; s < 30; s++) expect(computeCarry(L2, r2, new Rng(s)).skill?.id ?? 'dagger').toBe('dagger');
  });
  it('save → v3 drops run and old heirlooms, keeps legacy', () => {
    expect(migrate(null)).toBeNull();
    const m = migrate({ legacy: { version: 2, souls: 5, generation: 3, vault: ['bow'], pendingHeirloom: 'bow' }, run: { foo: 1 } })!;
    expect(m.run).toBeNull();
    expect(m.legacy.souls).toBe(5);
    expect(m.legacy.vault).toEqual([]);
    expect(m.legacy.version).toBe(SAVE_VERSION);
  });
  it('save v3 → v4 keeps run, adds trait levels', () => {
    const m = migrate({ legacy: { version: 3, souls: 1, traits: ['frail'] }, run: { foo: 1, floor: 1, map: { nodes: {} }, hero: { equipment: {}, bag: [] } } })!;
    expect(m.run).not.toBeNull();
    expect(m.legacy.traitLv).toEqual({});
    expect((m.run as unknown as { vaultChecked: boolean }).vaultChecked).toBe(true);
  });
  it('T016: 손상된 판은 버리고 가문은 살림, 본 세이브가 깨지면 백업에서 복구', () => {
    expect(migrate({ legacy: { version: 6, souls: 3 }, run: { hero: null } })!.run).toBeNull();
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const L = newLegacy('용씨');
    const run = newRun(L, 5);
    writeSave({ legacy: L, run }, 2, store);
    L.souls = 77;
    writeSave({ legacy: L, run }, 2, store);
    expect(loadSave(2, store)!.legacy.souls).toBe(77);
    expect(isRecovered(2, store)).toBe(false);
    mem.set('daedae-hero/save/2', '{"legacy": {"souls": 9'); // 저장 도중 끊김
    expect(loadSave(2, store)!.legacy.souls).toBe(0);
    expect(isRecovered(2, store)).toBe(true);
    expect(slotSummary(2, store)).not.toBeNull();
    // 깨진 본 세이브는 백업을 덮어쓰지 않는다
    writeSave({ legacy: L, run }, 2, store);
    mem.set('daedae-hero/save/2', 'garbage');
    expect(loadSave(2, store)!.legacy.souls).toBe(0); // 백업은 마지막 '정상' 본 세이브
    writeSave({ legacy: L, run }, 2, store);
    writeSave({ legacy: L, run }, 2, store);
    mem.set('daedae-hero/save/2', 'garbage');
    expect(loadSave(2, store)!.legacy.souls).toBe(77);
    clearSave(2, store);
    expect(loadSave(2, store)).toBeNull();
  });
  it('T016: 방 안에서 끊긴 판은 그 방부터 이어함', () => {
    const run = newRun(newLegacy(), 9);
    expect(resumeTarget(run).scene).toBe('Departure');
    run.starterChosen = true;
    run.vaultChecked = true;
    expect(resumeTarget(run)).toEqual({ scene: 'Map' });
    const node = Object.values(run.map.nodes).find((n) => n.type === 'battle')!;
    run.currentNode = node.id;
    run.pendingRoom = 'battle';
    expect(resumeTarget(run)).toEqual({ scene: 'Battle', data: { type: 'battle' } });
    const ev = Object.values(run.map.nodes).find((n) => n.type === 'event' || n.type === 'encounter' || n.type === 'shop')!;
    run.currentNode = ev.id;
    run.pendingRoom = ev.type;
    expect(resumeTarget(run)).toEqual({ scene: 'Room', data: { type: ev.type } });
    run.pendingRoom = null;
    expect(resumeTarget(run)).toEqual({ scene: 'Map' });
    // 옛 세이브(v6)는 지도에서
    const m = migrate(JSON.parse(JSON.stringify({ legacy: { ...newLegacy(), version: 6 }, run: { ...run, pendingRoom: 'battle' } })))!;
    expect(m.run!.pendingRoom).toBeNull();
  });
});

it('지도: 같은 열 노드끼리 세로 간격이 충분함 (겹침 방지, 지도 높이 214px·노드 지름 28px 기준)', () => {
  for (let s = 1; s <= 50; s++) {
    const m = generateMap(s * 31, 1);
    for (const col of m.columns) {
      const ys = col.map((id) => m.nodes[id].y).sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i++) expect((ys[i] - ys[i - 1]) * 214).toBeGreaterThanOrEqual(29);
    }
  }
});
