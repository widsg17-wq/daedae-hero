import { describe, expect, it } from 'vitest';
import { Rng } from '../src/logic/rng';
import { choicesFrom, generateFinalMap, generateMap, isRevealed, mapForFloor, ROOMS_PER_FLOOR } from '../src/logic/map';
import { addAugment, augmentOptions, equipSkill, hasFreeSlot, learnSkill, meetsReq, offerSkills, rollAugment, AUGMENT_PITY } from '../src/logic/skills';
import { SKILL_BY_ID, SKILLS } from '../src/data/skills';
import { castSpeedFor, cooldownSpeedFor, evasionFor, maxHpFor, moveSpeedFor, skillDamage, type Stats } from '../src/logic/stats';
import { addTrait, applyRoomClearHeal, bequeath, buyUpgrade, createHeir, deriveHero, equipItem, newLegacy, newRun, resolveDeath } from '../src/logic/lineage';
import { migrate } from '../src/logic/save';
import { CastSystem } from '../src/logic/castQueue';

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
  it('augments: aura never gets cooldown-on-cast, pity guarantees', () => {
    const rng = new Rng(3);
    for (let i = 0; i < 50; i++) expect(augmentOptions(rng, SKILL_BY_ID.aura).some((a) => a.type === 'cdOnCast')).toBe(false);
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
  it('spell fires after cast time; aura immediately', () => {
    const c = new CastSystem();
    const sp = { ...SKILL_BY_ID.fireball, castTime: 0.4 };
    const au = SKILL_BY_ID.aura;
    expect(c.update(0.01, [sp, au], 1, 1)).toEqual(['aura']);
    expect(c.update(0.2, [sp, au], 1, 1)).toEqual([]);
    expect(c.update(0.25, [sp, au], 1, 1)).toContain('fireball');
  });
});

describe('lineage', () => {
  it('heir inherits pending heirloom and child gender', () => {
    const L = newLegacy();
    bequeath(L, 'knight_sword', 'equip');
    addTrait(L, 'dragon_blood');
    L.nextHeirGender = 'f';
    const h = createHeir(L, new Rng(5));
    expect(h.gender).toBe('f');
    expect(h.equipment.weapon).toBe('knight_sword');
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
  it('no auto heal; room-clear heal only from items', () => {
    const L = newLegacy();
    const h = createHeir(L, new Rng(2));
    h.hp = 10;
    expect(applyRoomClearHeal(h, deriveHero(h, L))).toBe(0);
    h.equipment.trinket = 'pilgrim_flask';
    expect(applyRoomClearHeal(h, deriveHero(h, L))).toBe(8);
  });
  it('death: souls, grave, heirloom loss ~40%; victory never loses', () => {
    let lost = 0;
    for (let s = 1; s <= 400; s++) {
      const L = newLegacy();
      L.pendingHeirloom = 'knight_sword';
      const run = newRun(L, s);
      run.soulsThisRun = 7;
      const out = resolveDeath(L, run, '해골병', new Rng(s));
      expect(L.souls).toBe(7);
      if (out.heirloomLost) lost++;
      const L2 = newLegacy();
      L2.pendingHeirloom = 'knight_sword';
      expect(resolveDeath(L2, newRun(L2, s), '승리', new Rng(s), true).heirloomLost).toBeNull();
    }
    expect(lost / 400).toBeGreaterThan(0.3);
    expect(lost / 400).toBeLessThan(0.5);
  });
  it('bag: equip swaps into bag, bequeathable includes bag', () => {
    const L = newLegacy();
    const run = newRun(L, 9);
    const h = run.hero;
    equipItem(h, 'knight_sword');
    expect(h.equipment.weapon).toBe('knight_sword');
    expect(h.bag).toContain('rusty_sword');
    equipItem(h, 'rusty_sword');
    expect(h.bag).toEqual(['knight_sword']);
    const out = resolveDeath(L, run, 'x', new Rng(1));
    expect(out.bequeathable).toEqual(expect.arrayContaining(['rusty_sword', 'knight_sword']));
  });
  it('upgrades cost souls', () => {
    const L = newLegacy();
    L.souls = 30;
    expect(buyUpgrade(L, 'bloodline')).toBe(true);
    expect(L.souls).toBe(20);
  });
  it('save v1 → v2 drops run, keeps legacy', () => {
    expect(migrate(null)).toBeNull();
    const m = migrate({ legacy: { version: 1, souls: 5, generation: 3 }, run: { foo: 1 } })!;
    expect(m.run).toBeNull();
    expect(m.legacy.souls).toBe(5);
    expect(m.legacy.version).toBe(2);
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
