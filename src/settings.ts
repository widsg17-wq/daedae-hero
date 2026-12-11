/** 설정 (GDD 7.1) — 세이브와 별도 저장 */
export type GenderSetting = 'random' | 'm' | 'f';

export interface Settings {
  showDeathScene: boolean;
  showDepartureScene: boolean;
  heroGender: GenderSetting;
  bgmVolume: number;
  sfxVolume: number;
  screenShake: boolean;
}

const KEY = 'daedae-hero/settings';

export const DEFAULT_SETTINGS: Settings = { showDeathScene: true, showDepartureScene: true, heroGender: 'random', bgmVolume: 0.35, sfxVolume: 0.5, screenShake: true };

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
