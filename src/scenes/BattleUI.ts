import Phaser from 'phaser';
import { ROOM_INFO } from '../logic/map';
import { SKILL_BY_ID } from '../data/skills';
import { drawHud, type Hud } from '../ui/hud';
import { button, COLORS, H, txt, W } from '../ui/ui';
import type { BattleScene } from './Battle';

/** 전투 위에 겹쳐 그리는 HUD (카메라 줌 영향 없음) */
export class BattleUIScene extends Phaser.Scene {
  private hud!: Hud;
  private bossBar?: { bg: Phaser.GameObjects.Rectangle; fg: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text };
  private banner!: Phaser.GameObjects.Text;
  private queueBox!: Phaser.GameObjects.Container;
  private lastQueue = '';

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
    this.queueBox = this.add.container(10, H - 22);
    button(this, W - 52, 46, 92, 18, '스킬 트리 (TAB)', () => b.openSkillTree(), { size: 8 });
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
    // 몸 기술 큐 표시 (GDD 4.1.1)
    const q = [b.cast.action?.id, ...b.cast.queue].filter(Boolean) as string[];
    const qk = q.join(',');
    if (qk !== this.lastQueue) {
      this.lastQueue = qk;
      this.queueBox.removeAll(true);
      if (q.length) this.queueBox.add(txt(this, 0, 0, '액션', 8, COLORS.dim).setOrigin(0, 0.5));
      q.forEach((id, i) => {
        const def = SKILL_BY_ID[id];
        if (!def) return;
        const x = 36 + i * 16;
        this.queueBox.add(this.add.rectangle(x, 0, 14, 14, i === 0 ? 0x4e3f66 : 0x241c31).setStrokeStyle(1, i === 0 ? 0xffe082 : 0x6b5a8a));
        this.queueBox.add(this.add.image(x, 0, 'dungeon', def.icon).setDisplaySize(7, 11));
      });
    }
    if (this.bossBar) {
      const boss = b.boss;
      const ratio = boss ? Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1) : 0;
      this.bossBar.fg.width = 300 * ratio;
      if (!boss) [this.bossBar.bg, this.bossBar.fg, this.bossBar.name].forEach((o) => o.setVisible(false));
    }
  }
}
