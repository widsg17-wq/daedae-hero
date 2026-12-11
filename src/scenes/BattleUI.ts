import Phaser from 'phaser';
import { ROOM_INFO } from '../logic/map';
import { drawHud, type Hud } from '../ui/hud';
import { COLORS, H, txt, W } from '../ui/ui';
import type { BattleScene } from './Battle';

/** 전투 위에 겹쳐 그리는 HUD (카메라 줌 영향 없음) */
export class BattleUIScene extends Phaser.Scene {
  private hud!: Hud;
  private bossBar?: { bg: Phaser.GameObjects.Rectangle; fg: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text };
  private banner!: Phaser.GameObjects.Text;

  constructor() {
    super('BattleUI');
  }

  create(): void {
    const b = this.scene.get('Battle') as BattleScene;
    this.hud = drawHud(this, b.run, b.d);
    const info = ROOM_INFO[b.kind];
    const label = txt(this, W / 2, H / 2 - 40, `${info.name}!`, 20, `#${info.color.toString(16).padStart(6, '0')}`).setOrigin(0.5).setStroke('#000', 4);
    this.tweens.add({ targets: label, alpha: 0, y: H / 2 - 60, delay: 700, duration: 500 });
    if (b.kind === 'boss' && b.boss) {
      const bg = this.add.rectangle(W / 2, H - 22, 300, 8, 0x3b1f2b).setStrokeStyle(1, 0x000000);
      const fg = this.add.rectangle(W / 2 - 150, H - 22, 300, 8, 0xff1744).setOrigin(0, 0.5);
      const name = txt(this, W / 2, H - 36, b.boss.def.name, 11, COLORS.red).setOrigin(0.5).setStroke('#000', 3);
      this.bossBar = { bg, fg, name };
    }
    this.banner = txt(this, W / 2, H / 2 - 30, '', 22, COLORS.gold).setOrigin(0.5).setStroke('#000', 5).setVisible(false);
    b.events.on('room-cleared', () => {
      this.banner.setText(b.kind === 'boss' ? '보스 격파!' : '방 클리어!').setVisible(true).setScale(0.5);
      this.tweens.add({ targets: this.banner, scale: 1, duration: 250, ease: 'Back.Out' });
    });
  }

  update(): void {
    const b = this.scene.get('Battle') as BattleScene;
    if (!b || !b.run) return;
    const extra = b.kind === 'boss' ? '' : `${Math.max(0, Math.ceil(b.timeLeft))}초`;
    this.hud.update(b.run, b.d, b.cleared ? '' : extra);
    if (this.bossBar) {
      const boss = b.boss;
      const ratio = boss ? Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1) : 0;
      this.bossBar.fg.width = 300 * ratio;
      if (!boss) [this.bossBar.bg, this.bossBar.fg, this.bossBar.name].forEach((o) => o.setVisible(false));
    }
  }
}
