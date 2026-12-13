import Phaser from 'phaser';
import { RARITY_INFO, SLOT_NAME, type EffectId, type EquipSlot, type Item } from '../data/equipment';
import { genKey } from '../data/genAssets';
import { isTwoHanded } from '../logic/equipment';
import type { Hero } from '../logic/lineage';
import { itemDesc, itemIcon } from './itemUi';
import { COLORS, H, txt, W } from './ui';

/**
 * 장비창 (오너 2026-12-13): 부위별 칸에 장비가 들어가 있고, 마우스를 올리면 설명.
 * 인벤토리(지도)·출발 준비(가보함) 화면이 같이 쓴다.
 */

/** 장비창 칸 위치 (가운데 기준, 사람 모양 배치) */
export const DOLL_POS: Record<EquipSlot, [number, number]> = {
  helmet: [0, -112],
  necklace: [62, -112],
  weapon1: [-62, -66],
  chest: [0, -66],
  weapon2: [62, -66],
  gloves: [-62, -20],
  legs: [0, -20],
  ring: [62, -20],
  boots: [0, 26],
};

export const CELL = 34;

/** 마우스를 따라 뜨는 설명 상자 */
export class ItemTip {
  private bg: Phaser.GameObjects.Rectangle;
  private text: Phaser.GameObjects.Text;
  private icons: Phaser.GameObjects.Image[] = [];

  constructor(private scene: Phaser.Scene) {
    this.bg = scene.add.rectangle(0, 0, 10, 10, 0x0d0a12, 0.95).setOrigin(0, 0).setDepth(1000).setVisible(false);
    this.text = txt(scene, 0, 0, '', 9).setOrigin(0, 0).setAlign('left').setDepth(1001).setVisible(false).setWordWrapWidth(250);
  }

  /** effects: body 안 '✦' 줄 순서대로의 고유 효과 — 생성 아이콘(gen:icon_effect_<id>)이 있으면 ✦ 대신 그림 */
  show(x: number, y: number, body: string, border = 0x6b5a8a, footer?: string, effects: EffectId[] = []): void {
    this.clearIcons();
    const MARK = '✦';
    const gap = '   ';
    const keys = effects.map((id) => genKey(`icon_effect_${id}`)).map((k) => (this.scene.textures.exists(k) ? k : null));
    let i = 0;
    const shown = body.split('\n').map((l) => (l.includes(MARK) ? (keys[i++] ? l.replace(MARK, gap) : l) : l)).join('\n');
    // 아이콘 자리(공백) 너비 재기
    this.text.setText(`  ${gap}`);
    const padW = this.text.width;
    this.text.setText('  ');
    const lead = this.text.width;
    this.text.setText(footer ? `${shown}\n\n${footer}` : shown).setVisible(true);
    const w = this.text.width + 12;
    const h = this.text.height + 10;
    // 칸 오른쪽에, 화면 밖으로 나가면 왼쪽·위로
    let px = x + CELL / 2 + 6;
    if (px + w > W - 4) px = x - CELL / 2 - 6 - w;
    const py = Phaser.Math.Clamp(y - h / 2, 4, H - h - 4);
    this.bg.setPosition(px, py).setSize(w, h).setStrokeStyle(1, border).setVisible(true);
    this.text.setPosition(px + 6, py + 5);
    // 효과 아이콘: 줄바꿈된 줄 기준으로 '✦'이 있던 줄 위치에
    const lines = this.text.getWrappedText();
    const lh = this.text.height / Math.max(1, lines.length);
    let k = 0;
    lines.forEach((l, li) => {
      if (!l.startsWith(`  ${gap}`) || k >= keys.length) return;
      while (k < keys.length && !keys[k]) k++;
      const key = keys[k++];
      if (!key) return;
      const ic = this.scene.add.image(px + 6 + (lead + padW) / 2, py + 5 + lh * (li + 0.5), key).setDisplaySize(9, 9).setDepth(1002);
      this.icons.push(ic);
    });
  }

  private clearIcons(): void {
    this.icons.forEach((o) => o.destroy());
    this.icons = [];
  }

  hide(): void {
    this.bg.setVisible(false);
    this.text.setVisible(false);
    this.clearIcons();
  }

  destroy(): void {
    this.clearIcons();
    this.bg.destroy();
    this.text.destroy();
  }
}

export interface CellOpts {
  tip: ItemTip;
  footer?: string;
  onClick?: () => void;
  /** 가보 표시(★) */
  star?: boolean;
  faded?: boolean;
  label?: string;
}

/** 칸 하나 (빈 칸이면 부위 이름) */
export function itemCell(scene: Phaser.Scene, x: number, y: number, it: Item | undefined, o: CellOpts): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  const border = it ? RARITY_INFO[it.rarity].hex : 0x3a3346;
  const slot = scene.add.rectangle(x, y, CELL, CELL, 0x1c1626).setStrokeStyle(1, border);
  out.push(slot);
  if (it) {
    const ic = itemIcon(scene, x, y, it, CELL - 4);
    if (o.faded) ic.setAlpha(0.35);
    out.push(ic);
    if (o.star) out.push(txt(scene, x + CELL / 2 - 5, y - CELL / 2 + 4, '★', 8, COLORS.gold).setOrigin(0.5));
  }
  if (o.label) out.push(txt(scene, x, y + CELL / 2 + 6, o.label, 7, it ? COLORS.dim : '#5d5470').setOrigin(0.5));
  slot.setInteractive({ useHandCursor: !!(it && o.onClick) });
  slot.on('pointerover', () => {
    slot.setStrokeStyle(2, 0xffe082);
    if (it) o.tip.show(x, y, itemDesc(it), RARITY_INFO[it.rarity].hex, o.footer, it.effects.map((e) => e.id));
  });
  slot.on('pointerout', () => {
    slot.setStrokeStyle(1, border);
    o.tip.hide();
  });
  slot.on('pointerup', () => {
    if (it && o.onClick) {
      o.tip.hide();
      o.onClick();
    }
  });
  return out;
}

/** 장비창: 사람 모양으로 9칸 (양손 무기면 무기 2 칸에 흐리게) */
export function drawEquipDoll(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  hero: Hero,
  tip: ItemTip,
  opts: { onSlot?: (slot: EquipSlot, it: Item) => void; footer?: (it: Item) => string | undefined; heroKey?: string } = {},
): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  out.push(scene.add.rectangle(cx, cy - 40, 196, 196, 0x15101d).setStrokeStyle(1, 0x3a3346));
  // 뒤에 용사 그림 (흐리게)
  if (opts.heroKey && scene.textures.exists(genKey(opts.heroKey))) out.push(scene.add.image(cx, cy - 40, genKey(opts.heroKey)).setDisplaySize(112, 168).setAlpha(0.12));
  const heir = new Set([hero.heirloomEquipped, ...(hero.heirlooms ?? [])]);
  (Object.keys(DOLL_POS) as EquipSlot[]).forEach((slot) => {
    const [dx, dy] = DOLL_POS[slot];
    let it = hero.equipment[slot];
    let faded = false;
    let label = SLOT_NAME[slot];
    if (slot === 'weapon2' && isTwoHanded(hero.equipment.weapon1)) {
      it = hero.equipment.weapon1;
      faded = true;
      label = '(양손)';
    }
    const real = faded ? undefined : it;
    out.push(
      ...itemCell(scene, cx + dx, cy + dy, it, {
        tip,
        faded,
        label,
        star: !!it && heir.has(it.uid),
        footer: real ? opts.footer?.(real) : undefined,
        onClick: real && opts.onSlot ? () => opts.onSlot!(slot, real) : undefined,
      }),
    );
  });
  return out;
}
