import { genKey } from '../data/genAssets';
import Phaser from 'phaser';
import { FONT, UI_ZOOM } from './ui';
import { BASE_BY_ID, CATEGORY_NAME, effectText, itemName, itemStatText, RARITY_INFO, type Item } from '../data/equipment';

/** 희귀도 테두리가 있는 장비 아이콘 (items 시트) */
export function itemIcon(scene: Phaser.Scene, x: number, y: number, it: Item, size = 18): Phaser.GameObjects.Container {
  const r = RARITY_INFO[it.rarity];
  const bg = scene.add.rectangle(0, 0, size, size, 0x15101d).setStrokeStyle(it.rarity === 'common' ? 1 : 2, r.hex);
  // 오너 생성 그림 gen:item_<id> 우선, 없으면 16x16 RPG Item Pack
  const gk = genKey(`item_${it.base}`);
  const icon = scene.textures.exists(gk) ? scene.add.image(0, 0, gk).setDisplaySize(size - 4, size - 4) : scene.add.image(0, 0, 'items', BASE_BY_ID[it.base]?.icon ?? 0).setDisplaySize(size - 4, size - 4);
  const parts: Phaser.GameObjects.GameObject[] = [bg, icon];
  // 강화 단계 배지 (+N, 오른쪽 아래) — 장비창·가보함·상점 어디서나 (T089)
  if (it.plus) {
    const fs = Math.max(7, Math.round(size * 0.3));
    parts.push(
      scene.add
        .text(size / 2 - 1, size / 2 + 1, `+${it.plus}`, { fontFamily: FONT, fontSize: `${fs}px`, color: it.plus >= 6 ? '#ff9a5a' : '#ffe08a', stroke: '#000000', strokeThickness: 2 })
        .setOrigin(1, 1)
        .setResolution(UI_ZOOM),
    );
  }
  return scene.add.container(x, y, parts);
}

export const rarityTag = (it: Item) => `[${RARITY_INFO[it.rarity].name}]`;

/** 한 줄 요약: [희귀] 장검 (한손 무기) 힘 +5 */
export function itemLine(it: Item): string {
  const b = BASE_BY_ID[it.base];
  return `${rarityTag(it)} ${itemName(it)} (${b ? CATEGORY_NAME[b.category] : '?'})  ${itemStatText(it)}`;
}

/** 여러 줄 설명 (효과 포함) */
export function itemDesc(it: Item): string {
  const lines = [itemLine(it)];
  for (const e of it.effects) lines.push(`  ✦ ${effectText(e)}`);
  return lines.join('\n');
}
