/**
 * 스프라이트 키 한곳 관리 (T021).
 * 용사·가족·드워프·NPC가 쓰는 텍스처/애니메이션 키를 여기서만 정한다.
 * 나중에 다른 시트(PixelLab 등)로 바꿀 때는 이 파일의 표만 고치면 된다.
 * (몬스터는 data/ENEMIES.md의 anim 칸, 보스 시트는 data/enemies.ts BOSS_SHEETS가 원본)
 */

/** 0x72 던전 아틀라스 텍스처 키 */
export const ATLAS = 'dungeon';

export type AnimKind = 'idle' | 'run';
export const ANIM_KINDS: readonly AnimKind[] = ['idle', 'run'];
export type Gender = 'm' | 'f';

/** 아틀라스에서 idle/run 애니메이션을 만들 캐릭터 (프레임 `x_idle_anim_f0~3`, `x_run_anim_f0~3`) */
export const ANIM_CHARS = [
  'knight_m', 'knight_f', 'elf_m', 'elf_f', 'wizzard_m', 'wizzard_f', 'lizard_m', 'lizard_f', 'dwarf_m', 'dwarf_f',
  'skelet', 'tiny_zombie', 'imp', 'goblin', 'big_zombie', 'ogre', 'big_demon', 'chort', 'masked_orc', 'orc_warrior', 'orc_shaman', 'wogol',
  'doc', 'pumpkin_dude', 'angel',
] as const;

/** idle/run 구분 없이 프레임 한 세트만 있는 캐릭터 (`x_anim_f0~3`) → x_idle, x_run 둘 다 같은 프레임 */
export const SINGLE_ANIM_CHARS = ['zombie', 'ice_zombie', 'swampy', 'muddy', 'necromancer', 'slug', 'tiny_slug'] as const;

/** 역할 → 스프라이트 접두사. 화면 코드는 이 이름만 쓴다. */
export const CAST = {
  /** 용사(항상 인간 기사, 성별만 다름 — 오너 2026-12-12) */
  hero: { m: 'knight_m', f: 'knight_f' },
  /** 시신 수레를 끄는 드워프들 */
  dwarf: { m: 'dwarf_m', f: 'dwarf_f' },
  /** 타이틀 화면의 동료 */
  titleCompanion: 'elf_m',
  /** 상점 고블린 상인 */
  merchant: 'goblin',
  /** 떠도는 성직자 */
  cleric: 'wizzard_m',
  /** 마녀·점쟁이 */
  witch: 'wizzard_f',
} as const;

/** 애니메이션 키. 예) anim('knight_m', 'run') → 'knight_m_run' */
export function anim(base: string, kind: AnimKind = 'idle'): string {
  return `${base}_${kind}`;
}

/** 아틀라스 프레임 이름들 (Boot에서 애니메이션 만들 때). single이면 `x_anim_fN` */
export function animFrames(base: string, kind: AnimKind, single = false, count = 4): string[] {
  return Array.from({ length: count }, (_, i) => (single ? `${base}_anim_f${i}` : `${base}_${kind}_anim_f${i}`));
}

/** 정지 첫 프레임 (스프라이트 생성 시 텍스처 프레임) */
export function firstFrame(base: string, kind: AnimKind = 'idle'): string {
  return `${base}_${kind}_anim_f0`;
}

/** 용사 스프라이트 접두사 (성별). hero.gender가 없으면 남 */
export function heroBase(hero?: { gender?: Gender } | null, gender?: Gender): string {
  return CAST.hero[gender ?? hero?.gender ?? 'm'];
}

/** 드워프 접두사 */
export function dwarfBase(gender: Gender): string {
  return CAST.dwarf[gender];
}

/** 피격(쓰러진) 프레임 — 사망 장면에서 눕혀 쓰는 그림 */
export function hitFrame(base: string): string {
  return `${base}_hit_anim_f0`;
}
