import Phaser from 'phaser';
import { ATLAS } from '../data/sprites';
import { genKey } from '../data/genAssets';

/**
 * 오너 PC 생성 그림(gen:<id>)이 있으면 그걸, 없으면 기존 그림으로 (요청서: 기획 저장소 asset_requests.json)
 * 생성 그림은 정사각형 안에 맞춰(size) 그리고, 폴백은 원래 크기 비율대로 그린다.
 */
export function hasGen(scene: Phaser.Scene, id: string): boolean {
  return scene.textures.exists(genKey(id));
}

/** 생성 그림 또는 아틀라스 프레임 */
export function genOrFrame(scene: Phaser.Scene, x: number, y: number, id: string, fallbackFrame: string, size: number, fallbackSize?: { w: number; h: number }): Phaser.GameObjects.Image {
  if (hasGen(scene, id)) return scene.add.image(x, y, genKey(id)).setDisplaySize(size, size);
  const img = scene.add.image(x, y, ATLAS, fallbackFrame);
  if (fallbackSize) img.setDisplaySize(fallbackSize.w, fallbackSize.h);
  return img;
}

/** 스킬 아이콘: gen:icon_skill_<id> → 0x72 무기 그림 */
export function skillIcon(scene: Phaser.Scene, x: number, y: number, skill: { id: string; icon: string }, size: number): Phaser.GameObjects.Image {
  return genOrFrame(scene, x, y, `icon_skill_${skill.id}`, skill.icon, size, { w: size * 0.65, h: size * 0.95 });
}

/** 정지 그림(생성)이 있으면 이미지, 없으면 애니메이션 스프라이트 */
export function genOrAnim(scene: Phaser.Scene, x: number, y: number, id: string, anim: string): Phaser.GameObjects.Image | Phaser.GameObjects.Sprite {
  if (hasGen(scene, id)) return scene.add.image(x, y, genKey(id));
  return scene.add.sprite(x, y, ATLAS).play(anim);
}

/** 바닥 타일: 생성 그림 gen:tile_floor_1 있으면 그것(반복이 덜 보이게 무작위 뒤집기), 없으면 0x72 floor_1 (오너 2026-12-13) */
export function floorTile(scene: Phaser.Scene, x: number, y: number, fallback = 'floor_1', flip = 0): Phaser.GameObjects.Image {
  if (hasGen(scene, 'tile_floor_1')) return scene.add.image(x, y, genKey('tile_floor_1')).setFlip(!!(flip & 1), !!(flip & 2));
  return scene.add.image(x, y, ATLAS, fallback);
}
