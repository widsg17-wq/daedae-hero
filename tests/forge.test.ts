import { describe, expect, it } from 'vitest';
import { FORGE, itemName } from '../src/data/equipment';
import { generateItem } from '../src/logic/equipment';
import { applyPlus, FORGE_MAX, forgePreview, nextForgeStep, tryForge } from '../src/logic/forge';
import { Rng } from '../src/logic/rng';

describe('forge (owner 2026-12-13: 강화)', () => {
  it('success chance falls with level, destroy appears at high levels', () => {
    const s = FORGE.steps;
    for (let i = 1; i < s.length; i++) expect(s[i].success).toBeLessThanOrEqual(s[i - 1].success);
    expect(s[0].destroy).toBe(0);
    expect(s[s.length - 1].destroy).toBeGreaterThan(0);
  });
  it('plus raises substats from original values; effects only for epic/legendary', () => {
    const rng = new Rng(5);
    const rare = generateItem(rng, 2, 'rare', { category: 'chest' });
    const before = { ...rare.opts };
    applyPlus(rare, 2);
    for (const [k, v] of Object.entries(before)) expect(rare.opts[k as keyof typeof before]!).toBeGreaterThanOrEqual(v as number);
    applyPlus(rare, 0);
    expect(rare.opts).toEqual(before);
    const epic = generateItem(rng, 2, 'epic', { category: 'ring' });
    const eff = epic.effects.map((e) => e.value);
    applyPlus(epic, 3);
    epic.effects.forEach((e, i) => expect(e.value).toBeGreaterThanOrEqual(eff[i]));
    expect(itemName(epic).startsWith('+3 ')).toBe(true);
  });
  it('tryForge advances, fails, or destroys; stops at max', () => {
    const rng = new Rng(9);
    const it = generateItem(rng, 1, 'common', { category: 'helmet' });
    expect(tryForge(rng, it)).toBe('success'); // +1은 100%
    applyPlus(it, FORGE_MAX);
    expect(nextForgeStep(it)).toBeNull();
    expect(tryForge(rng, it)).toBe('max');
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const x = generateItem(rng, 1, 'common', { category: 'helmet' });
      applyPlus(x, FORGE_MAX - 1);
      seen.add(tryForge(rng, x));
    }
    expect(seen).toEqual(new Set(['success', 'fail', 'destroyed']));
  });
  it('forgePreview shows before/after without changing the item', () => {
    const rng = new Rng(11);
    const epic = generateItem(rng, 3, 'epic', { category: 'ring' });
    const snap = JSON.stringify(epic);
    const d = forgePreview(epic);
    expect(JSON.stringify(epic)).toBe(snap);
    expect(d.length).toBeGreaterThan(0);
    for (const x of d) expect(x.before).not.toBe(x.after);
    expect(d.some((x) => x.label.startsWith('✦'))).toBe(epic.effects.length > 0);
    applyPlus(epic, FORGE_MAX);
    expect(forgePreview(epic)).toEqual([]);
  });
});
