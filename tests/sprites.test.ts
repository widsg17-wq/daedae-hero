import { describe, expect, it } from 'vitest';
import atlasJson from '../public/assets/atlas/dungeon.json';
import { anim, ANIM_CHARS, ANIM_KINDS, animFrames, CAST, dwarfBase, firstFrame, heroBase, hitFrame, SINGLE_ANIM_CHARS } from '../src/data/sprites';
import { ENEMIES } from '../src/data/enemies';

const atlas = atlasJson as { frames: Record<string, unknown> };
const has = (f: string) => f in atlas.frames;

describe('스프라이트 키 (T021)', () => {
  it('키 규칙', () => {
    expect(anim('knight_m')).toBe('knight_m_idle');
    expect(anim('knight_m', 'run')).toBe('knight_m_run');
    expect(firstFrame('dwarf_f')).toBe('dwarf_f_idle_anim_f0');
    expect(animFrames('slug', 'run', true)).toEqual(['slug_anim_f0', 'slug_anim_f1', 'slug_anim_f2', 'slug_anim_f3']);
    expect(heroBase({ gender: 'f' })).toBe(CAST.hero.f);
    expect(heroBase(null)).toBe(CAST.hero.m);
    expect(heroBase({ gender: 'f' }, 'm')).toBe(CAST.hero.m);
    expect(dwarfBase('m')).toBe(CAST.dwarf.m);
  });

  it('애니메이션 캐릭터는 아틀라스에 프레임이 있다', () => {
    for (const c of ANIM_CHARS) expect(ANIM_KINDS.some((k) => animFrames(c, k).some(has)), c).toBe(true);
    for (const c of SINGLE_ANIM_CHARS) expect(animFrames(c, 'idle', true).some(has), c).toBe(true);
  });

  it('역할(CAST)은 모두 애니메이션이 만들어지는 캐릭터', () => {
    const all = new Set<string>([...ANIM_CHARS, ...SINGLE_ANIM_CHARS]);
    const bases = [CAST.hero.m, CAST.hero.f, CAST.dwarf.m, CAST.dwarf.f, CAST.titleCompanion, CAST.merchant, CAST.cleric, CAST.witch];
    for (const b of bases) expect(all.has(b), b).toBe(true);
    // 사망 장면에서 쓰는 용사 쓰러진 프레임
    expect(has(hitFrame(CAST.hero.m)) && has(hitFrame(CAST.hero.f))).toBe(true);
  });

  it('아틀라스 몬스터(시트 아닌 것)는 애니메이션 목록에 있다', () => {
    const all = new Set<string>([...ANIM_CHARS, ...SINGLE_ANIM_CHARS]);
    for (const e of Object.values(ENEMIES)) if (!('sheet' in e && e.sheet)) expect(all.has(e.anim), `${e.id}: ${e.anim}`).toBe(true);
  });
});
