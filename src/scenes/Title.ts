import Phaser from 'phaser';
import { anim, ATLAS, CAST } from '../data/sprites';
import { bgm } from '../audio';
import { state } from '../state';
import { button, COLORS, fadeTo, H, txt, W } from '../ui/ui';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.fadeIn(400);
    bgm(this, 'bgm_home');
    // 배경: 흐릿한 성벽 타일
    if (this.textures.exists('gen:title_bg')) this.add.image(W / 2, H / 2, 'gen:title_bg').setDisplaySize(W, H).setAlpha(0.55);
    else for (let x = 0; x < W; x += 16) for (let y = 0; y < H; y += 16) this.add.image(x + 8, y + 8, 'dungeon', 'wall_mid').setAlpha(0.18);

    if (this.textures.exists('title_logo')) this.add.image(W / 2, 90, 'title_logo');
    else {
      txt(this, W / 2, 80, '대대손손 용사', 36, '#ffe082').setOrigin(0.5).setStroke('#3a2410', 6);
      txt(this, W / 2, 120, '— 우리 가문은 대대로 마왕을 잡는다 —', 11, COLORS.dim).setOrigin(0.5);
    }
    // 장식: 기사 가족
    this.add.sprite(W / 2 - 24, 190, ATLAS).play(anim(CAST.hero.m)).setScale(2);
    this.add.sprite(W / 2 + 10, 192, ATLAS).play(anim(CAST.hero.f)).setScale(2).setFlipX(true);
    this.add.sprite(W / 2 + 36, 200, ATLAS).play(anim(CAST.titleCompanion)).setScale(1.4).setFlipX(true);

    const L = state.legacy;
    const hasSave = state.hasAnySave();
    // 메뉴 (오너): 새로 시작하기 → 그 밑에 이어하기(세이브 파일 선택) → 설정
    button(this, W / 2, 250, 200, 24, '새로 시작하기', () => fadeTo(this, 'SaveSlots', { mode: 'new' }, 150), { hotkey: 'ONE' });
    button(this, W / 2, 280, 200, 24, '이어하기', () => fadeTo(this, 'SaveSlots', { mode: 'continue' }, 150), { hotkey: 'TWO', disabled: !hasSave });
    // 엔딩을 본 가문은 연대기 다시 보기 (T092)
    const conquered = hasSave && L.graves.some((g) => g.victory);
    if (conquered) button(this, W / 2 - 51, 310, 98, 22, '가문 연대기', () => fadeTo(this, 'Ending', { replay: true }, 300), { size: 11, hotkey: 'THREE' });
    button(this, conquered ? W / 2 + 51 : W / 2, 310, conquered ? 98 : 200, 22, '설정', () => fadeTo(this, 'Settings', undefined, 150), { size: 11, hotkey: 'S' });
    if (hasSave && L.graves.length) txt(this, W / 2, H - 22, `${L.familyName} 가문 · 영면한 용사 ${L.graves.length}명 · 영혼 ${L.souls}`, 10, COLORS.dim).setOrigin(0.5);
    txt(this, W - 6, H - 6, 'v0.1 · M1 프로토타입', 8, COLORS.dim).setOrigin(1, 1);
    txt(this, 6, H - 6, '이동: WASD/방향키 · 선택: 클릭/숫자키', 8, COLORS.dim).setOrigin(0, 1);
  }
}
