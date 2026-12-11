import { describe, expect, it } from 'vitest';
import { Rng } from '../src/logic/rng';
import { choicesFrom, generateMap, isRevealed } from '../src/logic/map';
import { learnSkill, meetsReq, offerSkills } from '../src/logic/skills';
import { SKILL_BY_ID } from '../src/data/skills';
import { skillDamage, type Stats } from '../src/logic/stats';
import { addTrait, bequeath, buyUpgrade, createHeir, deriveHero, newLegacy, newRun, resolveDeath } from '../src/logic/lineage';
import { migrate } from '../src/logic/save';

const S = (o: Partial<Stats> = {}): Stats => ({ str: 3, dex: 3, int: 3, fai: 3, vit: 3, ...o });

describe('rng', () => {
  it('is deterministic', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
  });
});

describe('map', () => {
  for (let seed = 1; seed <= 200; seed++) {
    it(`seed ${seed} is well-formed`, () => {
      const m = generateMap(seed, 1, 12);
      expect(m.columns[11]).toHaveLength(1);
      expect(m.nodes[m.columns[11][0]].type).toBe('boss');
      for (let c = 0; c < 11; c++) {
        for (const id of m.columns[c]) {
          const n = m.nodes[id];
          expect(n.next.length).toBeGreaterThanOrEqual(1);
          expect(n.next.length).toBeLessThanOrEqual(3);
          for (const nx of n.next) expect(m.nodes[nx].col).toBe(c + 1);
        }
        for (const id of m.columns[c + 1]) {
          expect(m.columns[c].some((p) => m.nodes[p].next.includes(id))).toBe(true);
        }
      }
      for (const id of m.columns[0]) expect(m.nodes[id].type).toBe('battle');
    });
  }
  it('choices and sight', () => {
    const m = generateMap(7);
    expect(choicesFrom(m, null).length).toBe(m.columns[0].length);
    const first = m.columns[0][0];
    expect(choicesFrom(m, first).map((n) => n.id)).toEqual(m.nodes[first].next);
    const far = m.nodes[m.columns[8][0]];
    expect(isRevealed(m, far, 0, 3)).toBe(false);
    expect(isRevealed(m, far, 5, 3)).toBe(true);
  });
});

describe('skills', () => {
  it('damage scales with stat and level', () => {
    expect(skillDamage(10, 0, 1)).toBe(10);
    expect(skillDamage(10, 10, 1)).toBeCloseTo(22);
    expect(skillDamage(10, 0, 3)).toBeCloseTo(17);
  });
  it('hidden tree: spin requires slash 3', () => {
    expect(meetsReq(SKILL_BY_ID.spin, { slash: 2 }, S())).toBe(false);
    expect(meetsReq(SKILL_BY_ID.spin, { slash: 3 }, S())).toBe(true);
  });
  it('never offers locked or maxed skills, no duplicates', () => {
    const rng = new Rng(1);
    for (let i = 0; i < 300; i++) {
      const owned = { slash: 5, gale: 3 };
      const offer = offerSkills(rng, owned, S());
      const ids = offer.map((d) => d.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain('slash');
      expect(ids).not.toContain('gale');
    }
    const offer2 = offerSkills(new Rng(3), { slash: 2 }, S());
    expect(offer2.map((d) => d.id)).not.toContain('spin');
  });
  it('picking an owned skill upgrades it', () => {
    expect(learnSkill({ slash: 1 }, 'slash').slash).toBe(2);
    expect(learnSkill({}, 'dagger').dagger).toBe(1);
  });
  it('high stat biases offers', () => {
    const rng = new Rng(9);
    let fire = 0;
    for (let i = 0; i < 2000; i++) if (offerSkills(rng, {}, S({ int: 30 }), 1)[0].stat === 'int') fire++;
    expect(fire / 2000).toBeGreaterThan(0.35);
  });
});

describe('lineage', () => {
  it('heir inherits pending heirloom equipped and traits apply', () => {
    const L = newLegacy();
    bequeath(L, 'knight_sword', 'equip');
    addTrait(L, 'dragon_blood');
    const h = createHeir(L, new Rng(5));
    expect(h.equipment.weapon).toBe('knight_sword');
    expect(h.heirloomEquipped).toBe('knight_sword');
    const plain = createHeir(newLegacy(), new Rng(5));
    expect(deriveHero(h, L).maxHp).toBeGreaterThan(deriveHero(plain, newLegacy()).maxHp);
  });
  it('vault mode keeps item safe', () => {
    const L = newLegacy();
    bequeath(L, 'bow', 'vault');
    expect(L.vault).toContain('bow');
    expect(L.pendingHeirloom).toBeNull();
  });
  it('death banks souls, adds grave, may lose equipped heirloom', () => {
    let lost = 0;
    for (let s = 1; s <= 400; s++) {
      const L = newLegacy();
      L.pendingHeirloom = 'knight_sword';
      const run = newRun(L, s);
      run.soulsThisRun = 7;
      const out = resolveDeath(L, run, '해골병', new Rng(s));
      expect(L.souls).toBe(7);
      expect(L.graves).toHaveLength(1);
      if (out.heirloomLost) {
        lost++;
        expect(out.bequeathable).not.toContain('knight_sword');
      } else expect(out.bequeathable).toContain('knight_sword');
    }
    expect(lost / 400).toBeGreaterThan(0.3);
    expect(lost / 400).toBeLessThan(0.5);
  });
  it('upgrades cost souls', () => {
    const L = newLegacy();
    L.souls = 30;
    expect(buyUpgrade(L, 'bloodline')).toBe(true);
    expect(L.souls).toBe(20);
    expect(buyUpgrade(L, 'training')).toBe(false);
  });
  it('save migration tolerates junk', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate({ legacy: { souls: 5 } })!.legacy.generation).toBe(1);
  });
});
