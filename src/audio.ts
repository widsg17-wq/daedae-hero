import Phaser from 'phaser';

export const volume = { bgm: 0.35, sfx: 0.5 };
let currentBgm: Phaser.Sound.BaseSound | null = null;
let currentKey = '';

export function sfx(scene: Phaser.Scene, key: string, vol = 1, rate = 1): void {
  try {
    if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume: volume.sfx * vol, rate });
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
    if (!scene.cache.audio.exists(key)) return;
    currentBgm = scene.sound.add(key, { loop: true, volume: volume.bgm });
    currentBgm.play();
  } catch {
    /* noop */
  }
}
