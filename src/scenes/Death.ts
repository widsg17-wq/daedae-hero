import Phaser from 'phaser';
import { floorTile } from '../ui/genArt';
import { anim, ATLAS, dwarfBase, hitFrame } from '../data/sprites';
import { heroSpriteKey } from '../settings';
import { bgm, sfx } from '../audio';
import { COLORS, fadeTo, H, txt, W } from '../ui/ui';
import { state } from '../state';

/** 사망 연출: 작은 드워프들이 수레를 끌고 와서 용사를 싣고 간다 (GDD 7) */
export class DeathScene extends Phaser.Scene {
  private cause = '';

  constructor() {
    super('Death');
  }

  init(data: { cause?: string }): void {
    this.cause = data.cause ?? '알 수 없는 이유';
    this.going = false;
  }

  create(): void {
    this.cameras.main.fadeIn(600);
    bgm(this, 'bgm_sad');
    const hero = state.run!.hero;
    const groundY = 220;

    this.add.rectangle(W / 2, H / 2, W, H, 0x0d0a12);
    for (let x = 0; x < W; x += 32) {
      floorTile(this, x + 16, groundY + 24).setScale(2).setAlpha(0.5);
      this.add.image(x + 16, groundY - 40, 'dungeon', 'wall_mid').setScale(2).setAlpha(0.35);
    }
    // 스포트라이트
    this.add.ellipse(W / 2, groundY + 8, 220, 40, 0xfff8e1, 0.06);

    const g = hero.gender ?? 'm';
    const body = this.add.sprite(W / 2, groundY, ATLAS, hitFrame(heroSpriteKey(hero, g))).setScale(2).setAngle(90).setTint(0x9e9e9e);
    txt(this, W / 2, 50, `${hero.name}, 여기 쓰러지다`, 16, COLORS.text).setOrigin(0.5);
    txt(this, W / 2, 72, `${state.run!.floor}층 · Lv.${hero.level} · 사인: ${this.cause}`, 10, COLORS.dim).setOrigin(0.5);

    // 드워프 수레단 등장 (왼쪽에서)
    const team = this.add.container(-90, groundY + 4);
    const cart = this.add.image(0, 0, 'cart').setScale(2);
    const dm = dwarfBase('m');
    const df = dwarfBase('f');
    const d1 = this.add.sprite(44, -10, ATLAS).play(anim(dm, 'run')).setScale(1.6);
    const d2 = this.add.sprite(64, -8, ATLAS).play(anim(df, 'run')).setScale(1.6);
    const d3 = this.add.sprite(-40, -10, ATLAS).play(anim(dm, 'run')).setScale(1.6);
    team.add([cart, d1, d2, d3]);
    const shout = txt(this, 0, 0, '', 10, COLORS.gold).setOrigin(0.5).setAlpha(0);

    const say = (s: string, x: number, delay: number) =>
      this.time.delayedCall(delay, () => {
        shout.setText(s).setPosition(x, groundY - 50).setAlpha(1);
        this.tweens.add({ targets: shout, alpha: 0, delay: 900, duration: 300 });
      });

    sfx(this, 'cart', 0.6);
    this.tweens.add({
      targets: team,
      x: W / 2 - 40,
      duration: 1600,
      ease: 'Sine.Out',
      onComplete: () => {
        [d1, d2, d3].forEach((d) => d.play(anim(d === d2 ? df : dm)));
        // 시체를 수레 위로
        this.tweens.add({
          targets: body,
          x: W / 2 - 40,
          y: groundY - 10,
          duration: 500,
          ease: 'Quad.Out',
          delay: 400,
          onComplete: () => {
            body.setVisible(false);
            const onCart = this.add.image(0, -10, ATLAS, hitFrame(heroSpriteKey(hero, g))).setAngle(90).setScale(1.6).setTint(0x9e9e9e);
            team.addAt(onCart, 1);
            [d1, d2, d3].forEach((d) => d.play(anim(d === d2 ? df : dm, 'run')));
            sfx(this, 'cart', 0.6);
            this.tweens.add({ targets: team, x: W + 120, duration: 2200, ease: 'Sine.In', onComplete: () => this.next() });
            this.tweens.add({ targets: team, y: '-=2', yoyo: true, repeat: -1, duration: 120 });
          },
        });
      },
    });
    say('또 이 가문이구먼!', W / 2 - 10, 1700);
    say('영차! 영차!', W / 2 + 60, 3000);

    txt(this, W - 8, H - 8, '클릭/스페이스: 건너뛰기', 9, COLORS.dim).setOrigin(1, 1);
    this.input.once('pointerup', () => this.next());
    this.input.keyboard?.once('keydown-SPACE', () => this.next());
  }

  private going = false;

  private next(): void {
    if (this.going) return;
    this.going = true;
    fadeTo(this, 'Legacy', { cause: this.cause }, 500);
  }
}
