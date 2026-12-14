import { heroBase } from './data/sprites';
/** 설정 (GDD 7.1) — 세이브와 별도 저장 */
export type GenderSetting = 'random' | 'm' | 'f';
/** 용사는 햄스터 (오너 2026-12-14, 이전 '항상 인간' 대체 — 생성 그림 gen:hero_knight_m/f). 외형 선택 없음. 디자인 교체는 그림 요청(hero_knight_*)으로 */
export type HeroLook = 'knight';
export interface Settings {
  showDeathScene: boolean;
  showDepartureScene: boolean;
  heroGender: GenderSetting;
  bgmVolume: number;
  sfxVolume: number;
  screenShake: boolean;
  /** 레벨업 뒤 2초 카운트다운 후 전투 재개 (오너 2026-12-14) */
  resumeCountdown: boolean;
}

const KEY = 'daedae-hero/settings';

export const DEFAULT_SETTINGS: Settings = { showDeathScene: true, showDepartureScene: true, heroGender: 'random', bgmVolume: 0.35, sfxVolume: 0.5, screenShake: true, resumeCountdown: true };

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

/** 용사 스프라이트 접두사 (인간 기사) + 성별. 예) knight_m → knight_m_idle */
export function heroSpriteKey(hero: { gender?: 'm' | 'f' } | null | undefined, gender?: 'm' | 'f'): string {
  return heroBase(hero, gender);
}
