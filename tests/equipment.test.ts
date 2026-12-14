import { describe, expect, it } from "vitest";
describe('pickUpItem (owner 2026-12-13: 빈 칸이면 묻지 않고 바로 장착)', () => {
  it('equips into an empty slot, otherwise bag', async () => {
    const { pickUpItem } = await import('../src/logic/lineage');
    const { generateItem } = await import('../src/logic/equipment');
    const { Rng } = await import('../src/logic/rng');
    const rng = new Rng(7);
    const hero = { equipment: {}, bag: [] } as unknown as Parameters<typeof pickUpItem>[0];
    const helm = generateItem(rng, 1, 'common', { category: 'helmet' });
    expect(pickUpItem(hero, helm)).toBe('equipped');
    expect(hero.equipment.helmet?.uid).toBe(helm.uid);
    const helm2 = generateItem(rng, 1, 'common', { category: 'helmet' });
    expect(pickUpItem(hero, helm2)).toBe('occupied');
    const w1 = generateItem(rng, 1, 'common', { category: 'weapon1h' });
    const w2 = generateItem(rng, 1, 'common', { category: 'weapon1h' });
    expect(pickUpItem(hero, w1)).toBe('equipped');
    expect(pickUpItem(hero, w2)).toBe('equipped');
    expect(hero.equipment.weapon2?.uid).toBe(w2.uid);
  });
});

describe('replaceItem (owner 2026-12-13: 교체하면 이전 장비는 버림, 가보는 가보함으로)', () => {
  it('discards the old item and returns heirlooms to the vault', async () => {
    const { replaceItem } = await import('../src/logic/lineage');
    const { generateItem } = await import('../src/logic/equipment');
    const { Rng } = await import('../src/logic/rng');
    const rng = new Rng(3);
    const a = generateItem(rng, 1, 'common', { category: 'helmet' });
    const b = generateItem(rng, 1, 'rare', { category: 'helmet' });
    const c = generateItem(rng, 1, 'epic', { category: 'helmet' });
    const legacy = { vault: [] } as unknown as Parameters<typeof replaceItem>[0];
    const hero = { equipment: { helmet: a }, bag: [], heirlooms: [] } as unknown as Parameters<typeof replaceItem>[1];
    expect(replaceItem(legacy, hero, b).map((x) => x.uid)).toEqual([a.uid]);
    expect(hero.equipment.helmet?.uid).toBe(b.uid);
    expect(hero.bag).toEqual([]);
    hero.heirlooms = [b.uid];
    replaceItem(legacy, hero, c);
    expect(legacy.vault.map((x) => x.uid)).toEqual([b.uid]);
    expect(hero.heirlooms).toEqual([]);
  });
});

describe('generateItem exclude (owner 2026-12-14: 착용 중인 장비는 얻지 않음)', () => {
  it('never rolls a worn base/named item when others exist', async () => {
    const { generateItem } = await import('../src/logic/equipment');
    const { Rng } = await import('../src/logic/rng');
    const rng = new Rng(11);
    const worn = generateItem(rng, 1, 'legendary', { category: 'helmet' });
    const wornC = generateItem(rng, 1, 'common', { category: 'helmet' });
    for (let i = 0; i < 200; i++) {
      expect(generateItem(rng, 1, 'legendary', { category: 'helmet', exclude: [worn.base] }).base).not.toBe(worn.base);
      expect(generateItem(rng, 1, 'common', { category: 'helmet', exclude: [wornC.base] }).base).not.toBe(wornC.base);
    }
  });
});
