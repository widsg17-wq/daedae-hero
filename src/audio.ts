import Phaser from 'phaser';
import { BGM_TRACKS, SfxGate } from './logic/music';

export const volume = { bgm: 0.35, sfx: 0.5 };
let currentBgm: Phaser.Sound.BaseSound | null = null;
let currentKey = '';
const gate = new SfxGate();
const loading = new Set<string>();

export function sfx(scene: Phaser.Scene, key: string, vol = 1, rate = 1): void {
  try {
    if (volume.sfx <= 0 || !scene.cache.audio.exists(key)) return;
    // 같은 소리가 한 프레임에 수십 번 겹치지 않게 (T020)
    if (!gate.allow(key, performance.now())) return;
    scene.sound.play(key, { volume: volume.sfx * vol, rate });
  } catch {
    /* 오디오 불가 환경 무시 */
  }
}

export function bgm(scene: Phaser.Scene, key: string): void {
  if (currentKey === key && currentBgm?.isPlaying) return;
  try {
    currentBgm?.stop();
    currentBgm = null;
    currentKey = key;
    if (!scene.cache.audio.exists(key)) return void lazyLoad(scene, key);
    currentBgm = scene.sound.add(key, { loop: true, volume: volume.bgm });
    currentBgm.play();
  } catch {
    /* noop */
  }
}

/** 배경음 볼륨 변경 — 지금 재생 중인 곡에도 바로 반영 (일시정지 메뉴·설정) */
export function setBgmVolume(v: number): void {
  volume.bgm = v;
  try {
    (currentBgm as (Phaser.Sound.BaseSound & { setVolume?: (v: number) => unknown }) | null)?.setVolume?.(v);
  } catch {
    /* noop */
  }
}

/** 층별 곡은 처음 쓸 때 받는다 (부팅 시간 유지). 받는 동안은 무음, 받은 뒤 아직 그 곡 차례면 재생 */
function lazyLoad(scene: Phaser.Scene, key: string): void {
  const t = BGM_TRACKS[key];
  if (!t || loading.has(key)) return;
  loading.add(key);
  try {
    scene.load.audio(key, `assets/audio/${t.file}`);
    scene.load.once(`filecomplete-audio-${key}`, () => {
      loading.delete(key);
      if (currentKey === key && !currentBgm) {
        currentKey = '';
        bgm(scene, key);
      }
    });
    scene.load.once('loaderror', () => loading.delete(key));
    // 받는 도중 씬이 바뀌면 그 씬 로더가 정리되므로 다음 씬에서 다시 받게
    scene.events.once('shutdown', () => loading.delete(key));
    if (!scene.load.isLoading()) scene.load.start();
  } catch {
    loading.delete(key);
  }
}

/** 지금 재생 중인 배경음 키 (스모크 확인용) */
export function currentBgmKey(): string {
  return currentBgm?.isPlaying ? currentKey : '';
}
