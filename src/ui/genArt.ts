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
export function floorTile(scene: Phaser.Scene, x: number, y: number, fallback = 'floor_1', flip = 0, floor = 1): Phaser.GameObjects.Image {
  // 층마다 바닥 (오너 2026-12-14 생성 그림): 1층 tile_floor_1, 2층 _2, 3층 _3, 최종 _4 — 없으면 1층 것
  const id = `tile_floor_${Math.min(4, Math.max(1, floor))}`;
  const key = hasGen(scene, id) ? id : 'tile_floor_1';
  if (hasGen(scene, key)) return scene.add.image(x, y, genKey(key)).setFlip(!!(flip & 1), !!(flip & 2));
  return scene.add.image(x, y, ATLAS, fallback);
}

/**
 * 전설 장비 외형 (오너 2026-12-14): 전설 무기·투구·갑옷을 끼면 용사 그림 위에 외형 그림을 겹친다.
 * 그림 id: look_<부위>_<장비 id> (예: look_helmet_first_hero_helm). 용사 그림과 같은 캔버스·자세, 투명 배경.
 * 그림이 없으면 아무것도 하지 않는다 (지금은 여지만).
 */
const LOOK_SLOTS = ['chest', 'helmet', 'weapon1'] as const;
export function heroLookKeys(scene: Phaser.Scene, hero: { equipment: Partial<Record<string, { base: string; rarity: string } | undefined>> }): string[] {
  const out: string[] = [];
  for (const slot of LOOK_SLOTS) {
    const it = hero.equipment[slot];
    if (!it || it.rarity !== 'legendary') continue;
    const id = `look_${slot}_${it.base}`;
    if (hasGen(scene, id)) out.push(genKey(id));
  }
  return out;
}

/** 외형 그림을 대상(용사 그림) 위에 겹치고 매 프레임 위치·뒤집기·기울기·크기를 맞춘다 */
export function attachLooks(scene: Phaser.Scene, target: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite, keys: string[]): Phaser.GameObjects.Image[] {
  if (!keys.length) return [];
  const imgs = keys.map((k) => scene.add.image(target.x, target.y, k));
  const sync = () => {
    if (!target.active) return;
    imgs.forEach((im, i) => {
      im.setPosition(target.x, target.y)
        .setOrigin(target.originX, target.originY)
        .setScale(target.scaleX, target.scaleY)
        .setFlip(target.flipX, target.flipY)
        .setAngle(target.angle)
        .setAlpha(target.alpha)
        .setVisible(target.visible)
        .setDepth(target.depth + 0.01 * (i + 1));
    });
  };
  sync();
  scene.events.on('postupdate', sync);
  scene.events.once('shutdown', () => scene.events.off('postupdate', sync));
  return imgs;
}
