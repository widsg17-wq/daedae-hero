/**
 * 사운드 정리 (T020) — 층별 배경음 선택, 효과음 겹침 제한. Phaser 없는 순수 로직.
 * 곡 교체는 BGM_TRACKS의 파일만 바꾸면 된다 (public/assets/audio/).
 */

/** 배경음 키 → 파일 (Kenney Music Loops, CC0). lazy: 부팅 때 안 받고 처음 쓸 때 받음 */
export const BGM_TRACKS: Record<string, { file: string; lazy: boolean }> = {
  bgm_home: { file: 'bgm_home.ogg', lazy: false }, // German Virtue
  bgm_sad: { file: 'bgm_sad.ogg', lazy: false }, // Sad Descent
  bgm_castle: { file: 'bgm_castle.ogg', lazy: false }, // Infinite Descent — 1층
  bgm_floor2: { file: 'bgm_floor2.ogg', lazy: true }, // Mission Plausible — 2층 안뜰·병영
  bgm_floor3: { file: 'bgm_floor3.ogg', lazy: true }, // Time Driving — 3층 용암 제단
  bgm_final: { file: 'bgm_final.ogg', lazy: true }, // Retro Mystic — 마왕의 탑
  bgm_boss: { file: 'bgm_boss.ogg', lazy: true }, // Drumming Sticks — 보스 방
  bgm_ending: { file: 'bgm_ending.ogg', lazy: true }, // Farm Frolics — 엔딩·연대기 (T092)
};

/** 층(지도·일반 전투) 배경음 */
export function floorBgm(floor: number, final = false): string {
  if (final) return 'bgm_final';
  if (floor >= 3) return 'bgm_floor3';
  if (floor === 2) return 'bgm_floor2';
  return 'bgm_castle';
}

/** 전투 방 배경음: 보스 방은 보스 곡, 나머지는 층 곡 */
export function battleBgm(floor: number, final: boolean, kind: string): string {
  return kind === 'boss' ? 'bgm_boss' : floorBgm(floor, final);
}

/** 같은 효과음 최소 간격(ms) — 적 수십 마리가 한 프레임에 맞아도 소리가 뭉개지지 않게 */
export const SFX_MIN_GAP: Record<string, number> = { hit: 45, pickup: 60, coins: 80, slash: 30 };
export const SFX_DEFAULT_GAP = 25;

/** 효과음 게이트: 키별 마지막 재생 시각으로 너무 촘촘한 재생을 거름 */
export class SfxGate {
  private last = new Map<string, number>();
  allow(key: string, nowMs: number): boolean {
    const gap = SFX_MIN_GAP[key] ?? SFX_DEFAULT_GAP;
    const prev = this.last.get(key);
    if (prev !== undefined && nowMs - prev < gap) return false;
    this.last.set(key, nowMs);
    return true;
  }
}
