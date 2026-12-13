import { describe, expect, it } from 'vitest';
import { battleBgm, BGM_TRACKS, floorBgm, SfxGate, SFX_MIN_GAP } from '../src/logic/music';

describe('층별 배경음', () => {
  it('층마다 다른 곡, 마왕의 탑·보스 방은 전용 곡', () => {
    const keys = [floorBgm(1), floorBgm(2), floorBgm(3), floorBgm(4, true)];
    expect(new Set(keys).size).toBe(4);
    expect(battleBgm(2, false, 'boss')).toBe('bgm_boss');
    expect(battleBgm(2, false, 'elite')).toBe(floorBgm(2));
  });
  it('쓰는 곡은 모두 목록에 있다 (파일 존재는 스모크에서 재생으로 확인)', () => {
    for (const k of [floorBgm(1), floorBgm(2), floorBgm(3), floorBgm(4, true), battleBgm(1, false, 'boss')]) expect(BGM_TRACKS[k], k).toBeDefined();
  });
});

describe('효과음 게이트', () => {
  it('같은 소리는 간격 안에 한 번만, 다른 소리는 따로', () => {
    const g = new SfxGate();
    expect(g.allow('hit', 0)).toBe(true);
    expect(g.allow('hit', 10)).toBe(false);
    expect(g.allow('hurt', 10)).toBe(true);
    expect(g.allow('hit', SFX_MIN_GAP.hit)).toBe(true);
  });
});
