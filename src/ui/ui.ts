import Phaser from 'phaser';

export const W = 640;
export const H = 360;
export const FONT = 'Galmuri11, monospace';

export const COLORS = {
  bg: 0x0d0a12,
  panel: 0x1c1626,
  panelEdge: 0x6b5a8a,
  gold: '#ffd54f',
  soul: '#80deea',
  text: '#f1e9ff',
  dim: '#9a8fb0',
  red: '#ff5370',
  green: '#a5d6a7',
};

export function txt(scene: Phaser.Scene, x: number, y: number, s: string, size = 12, color = COLORS.text): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, align: 'center', lineSpacing: 4, padding: { x: 2, y: 2 }, wordWrap: { width: W - 40 } })
    .setResolution(2);
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, fill = COLORS.panel): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(x, y, w, h, fill, 0.95).setStrokeStyle(1, COLORS.panelEdge);
}

/** 클릭 가능한 카드형 버튼. 숫자키(hotkey)로도 선택 가능. */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  opts: { size?: number; hotkey?: string; disabled?: boolean; color?: string } = {},
): Phaser.GameObjects.Container {
  const bg = panel(scene, 0, 0, w, h);
  const t = txt(scene, 0, 0, label, opts.size ?? 12, opts.disabled ? COLORS.dim : (opts.color ?? COLORS.text)).setOrigin(0.5);
  t.setWordWrapWidth(w - 12);
  const c = scene.add.container(x, y, [bg, t]);
  c.setSize(w, h);
  if (!opts.disabled) {
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', () => bg.setFillStyle(0x2e2540));
    c.on('pointerout', () => bg.setFillStyle(COLORS.panel));
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      scene.time.delayedCall(0, () => (fired = false));
      onClick();
    };
    c.on('pointerup', fire);
    if (opts.hotkey) scene.input.keyboard?.on(`keydown-${opts.hotkey}`, fire);
  }
  return c;
}

export const HOTKEYS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX'];

export function fadeTo(scene: Phaser.Scene, key: string, data?: object, ms = 300): void {
  scene.cameras.main.fadeOut(ms, 0, 0, 0);
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
}
