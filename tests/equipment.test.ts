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
    expect(pickUpItem(hero, helm2)).toBe('bag');
    const w1 = generateItem(rng, 1, 'common', { category: 'weapon1h' });
    const w2 = generateItem(rng, 1, 'common', { category: 'weapon1h' });
    expect(pickUpItem(hero, w1)).toBe('equipped');
    expect(pickUpItem(hero, w2)).toBe('equipped');
    expect(hero.equipment.weapon2?.uid).toBe(w2.uid);
  });
});
