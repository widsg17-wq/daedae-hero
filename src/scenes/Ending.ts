import Phaser from 'phaser';
import { bgm, sfx } from '../audio';
import { endingChronicle, endingIntro, endingOutro } from '../logic/ending';
import { state } from '../state';
import { drawTowerScene, embers } from '../ui/towerArt';
import { button, COLORS, fadeTo, H, txt, W } from '../ui/ui';

/**
 * 엔딩 (T047): 새벽 해가 뜨는 마왕성 → 문구 한 줄씩 → 가문 연대기(선대 + 이번 용사) → 연대기에 기록(계승 화면).
 * 클릭·스페이스·엔터로 다음 장면으로 건너뛴다.
 */
export class EndingScene extends Phaser.Scene {
  private stage = 0;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private timer?: Phaser.Time.TimerEvent;

  constructor() {
    super('Ending');
  }

  create(): void {
    const run = state.run;
    if (!run) return void this.scene.start('Title');
    this.stage = 0;
    this.objs = [];
    this.cameras.main.fadeIn(1200, 255, 240, 220);
    bgm(this, 'bgm_home');
    drawTowerScene(this, W, H, 'dawn', 'scene_ending');
    embers(this, W, H, 'dawn');
    // 글씨가 잘 읽히게 아래쪽을 어둡게
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.35).setDepth(4);
    const skip = () => this.advance();
    this.input.on('pointerup', skip);
    this.input.keyboard?.on('keydown-SPACE', skip);
    this.input.keyboard?.on('keydown-ENTER', skip);
    txt(this, W - 8, H - 8, '클릭·스페이스: 넘기기', 8, COLORS.dim).setOrigin(1, 1).setDepth(10);
    this.intro();
  }

  /** 다음 장면 (마지막 장면에서는 무시 — 버튼으로만 넘어감) */
  advance(): void {
    if (this.stage === 1) this.chronicle();
    else if (this.stage === 2) this.outro();
  }

  private clear(): void {
    this.timer?.remove();
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
  }

  private intro(): void {
    this.stage = 1;
    const run = state.run!;
    const lines = endingIntro(state.legacy, run);
    this.objs.push(txt(this, W / 2, 30, '마왕 토벌!', 26, COLORS.gold).setOrigin(0.5).setDepth(10).setStroke('#3e2723', 4));
    lines.forEach((s, i) => {
      const t = txt(this, W / 2, 130 + i * 26, s, 12).setOrigin(0.5).setDepth(10).setAlpha(0).setStroke('#000000', 3);
      this.objs.push(t);
      this.tweens.add({ targets: t, alpha: 1, y: t.y - 4, delay: 600 + i * 1100, duration: 700 });
    });
    this.timer = this.time.delayedCall(600 + lines.length * 1100 + 1800, () => this.chronicle());
  }

  private chronicle(): void {
    this.clear();
    this.stage = 2;
    sfx(this, 'levelup', 0.6);
    const lines = endingChronicle(state.legacy, state.run!);
    this.objs.push(txt(this, W / 2, 40, `— ${state.legacy.familyName} 가문의 연대기 —`, 16, COLORS.gold).setOrigin(0.5).setDepth(10).setStroke('#000000', 3));
    const gap = Math.min(24, 240 / Math.max(1, lines.length));
    lines.forEach((l, i) => {
      const t = txt(this, W / 2, 76 + i * gap, l.text, l.hero ? 12 : 10, l.hero ? COLORS.gold : COLORS.text)
        .setOrigin(0.5)
        .setDepth(10)
        .setAlpha(0)
        .setStroke('#000000', 3);
      this.objs.push(t);
      this.tweens.add({ targets: t, alpha: l.hero ? 1 : 0.85, delay: 300 + i * 350, duration: 500 });
      if (l.hero) this.tweens.add({ targets: t, scale: 1.08, yoyo: true, repeat: 1, delay: 800 + i * 350, duration: 300 });
    });
    this.timer = this.time.delayedCall(300 + lines.length * 350 + 3000, () => this.outro());
  }

  private outro(): void {
    this.clear();
    this.stage = 3;
    const run = state.run!;
    this.objs.push(txt(this, W / 2, 110, '그리고 가문은 평화롭게 살았다.', 16, COLORS.gold).setOrigin(0.5).setDepth(10).setStroke('#000000', 3));
    this.objs.push(txt(this, W / 2, 150, endingOutro(state.legacy, run), 11).setOrigin(0.5, 0).setDepth(10).setStroke('#000000', 3));
    const b = button(this, W / 2, 262, 260, 28, '1. 가문의 연대기에 기록한다', () => fadeTo(this, 'Legacy', { cause: '마왕 토벌 후 은퇴', victory: true }, 600), { hotkey: 'ONE' });
    b.setDepth(10).setAlpha(0);
    this.objs.push(b);
    this.tweens.add({ targets: b, alpha: 1, delay: 500, duration: 400 });
  }
}
