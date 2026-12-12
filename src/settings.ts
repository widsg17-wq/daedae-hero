/** 설정 (GDD 7.1) — 세이브와 별도 저장 */
export type GenderSetting = 'random' | 'm' | 'f';
/** 용사 외형 (오너: 용사 디자인 변경) — 0x72 캐릭터 세트. 'random'은 세대마다 무작위 */
export type HeroLook = 'knight' | 'elf' | 'wizzard' | 'lizard' | 'dwarf';
export type LookSetting = HeroLook | 'random';
export const HERO_LOOKS: HeroLook[] = ['knight', 'elf', 'wizzard', 'lizard', 'dwarf'];
export const LOOK_NAME: Record<LookSetting, string> = { knight: '기사', elf: '엘프', wizzard: '마법사', lizard: '도마뱀족', dwarf: '드워프', random: '세대마다 무작위' };

export interface Settings {
  showDeathScene: boolean;
  showDepartureScene: boolean;
  heroGender: GenderSetting;
  heroLook: LookSetting;
  bgmVolume: number;
  sfxVolume: number;
  screenShake: boolean;
}

const KEY = 'daedae-hero/settings';

export const DEFAULT_SETTINGS: Settings = { showDeathScene: true, showDepartureScene: true, heroGender: 'random', heroLook: 'knight', bgmVolume: 0.35, sfxVolume: 0.5, screenShake: true };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export const settings: Settings = load();

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* noop */
  }
}

/** 용사 스프라이트 접두사: 설정 외형(무작위면 용사마다 정해진 외형) + 성별. 예) knight_m → knight_m_idle */
export function heroSpriteKey(hero: { gender?: 'm' | 'f'; look?: HeroLook } | null | undefined, gender?: 'm' | 'f'): string {
  const look = settings.heroLook === 'random' ? (hero?.look ?? 'knight') : settings.heroLook;
  return `${look}_${gender ?? hero?.gender ?? 'm'}`;
}
