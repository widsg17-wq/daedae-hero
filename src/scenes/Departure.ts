import Phaser from 'phaser';
import { attachLooks, heroLookKeys } from '../ui/genArt';
import { anim, ATLAS } from '../data/sprites';
import { heroSpriteKey } from '../settings';
import { bgm } from '../audio';
import { BASE_BY_ID } from '../data/equipment';
import { equippedItems } from '../logic/equipment';
import { drawTraitBar } from '../ui/traitBar';
import { state } from '../state';
import { COLORS, fadeTo, H, txt, W } from '../ui/ui';
import { genKey } from '../data/genAssets';
import { settings } from '../settings';
import { opposite } from '../logic/lineage';

/** 출발 연출: 배우자와 아이의 배웅 (GDD 7) */
export class DepartureScene extends Phaser.Scene {
  constructor() {
    super('Departure');
  }

  create(): void {
    this.cameras.main.fadeIn(500);
    bgm(this, 'bgm_home');
    const run = state.run ?? state.startRun();
    const L = state.legacy;
    const hero = run.hero;
    // 출발 준비: 새 출발 전에는 항상 장비창 + 가보함(창고)을 보여 준다 (오너 2026-12-13)
    if (!run.vaultChecked) return void this.scene.start('Vault');
    if (!settings.showDepartureScene) {
      this.scene.start(run.starterChosen ? 'Map' : 'Starter');
      return;
    }
    const g = hero.gender ?? 'm';
    const sg = opposite(g);
    const cg = L.nextHeirGender ?? 'm';

    const bgKey = genKey('scene_departure');
    if (this.textures.exists(bgKey)) {
      // 오너 PC 생성 배경 (마을 + 멀리 마왕성)
      this.add.image(W / 2, H / 2, bgKey).setDisplaySize(W, H);
    } else {
      // 하늘과 땅
      this.add.rectangle(W / 2, H / 2, W, H, 0x2a2340);
      this.add.rectangle(W / 2, 290, W, 140, 0x2e3b2a);
      for (let i = 0; i < 40; i++) this.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(10, 180), 'px').setAlpha(Phaser.Math.FloatBetween(0.2, 0.8)).setScale(0.5);
      // 멀리 보이는 마왕성
      this.add.rectangle(560, 190, 70, 90, 0x140f1e);
      this.add.triangle(560, 130, 0, 30, 35, 0, 70, 30, 0x140f1e);
      this.add.rectangle(540, 170, 4, 6, 0xff5252);
    }

    // 발끝 기준선 (오너: 땅 위를 걷게) — 생성 배경은 땅이 화면 아래쪽(약 y 288)
    const hasBg = this.textures.exists(bgKey);
    const groundY = hasBg ? 290 : 252;
    this.add.image(130, groundY + 2, 'house').setScale(1.5).setOrigin(0.5, 1);
    // 묘비: 역대 용사 수만큼
    L.graves.slice(-8).forEach((_, i) => this.add.image(40 + (i % 4) * 16, groundY - Math.floor(i / 4) * 10, 'tombstone').setOrigin(0.5, 1));

    // 배우자 성별 (T093, 오너 2026-12-14): 용사가 수컷이면 아내(hero_spouse), 암컷이면 남편(hero_spouse_m)
    const spouseKey = genKey(g === 'f' && this.textures.exists(genKey('hero_spouse_m')) ? 'hero_spouse_m' : 'hero_spouse');
    const spouse = this.textures.exists(spouseKey)
      ? this.add.image(185, groundY, spouseKey).setScale(1.5).setOrigin(0.5, 1)
      : this.add.sprite(185, groundY, ATLAS).play(anim(heroSpriteKey(hero, sg))).setScale(1.5).setFlipX(true).setOrigin(0.5, 1);
    const child = this.textures.exists(genKey('hero_child'))
      ? this.add.image(205, groundY, genKey('hero_child')).setOrigin(0.5, 1)
      : this.add.sprite(205, groundY, ATLAS).play(anim(heroSpriteKey(hero, cg))).setScale(0.8).setFlipX(true).setOrigin(0.5, 1);
    // 생성 정지 그림 gen:hero_<외형>_<성별> 있으면 사용 (걷기는 통통 튀는 트윈)
    const heroGen = genKey(`hero_${heroSpriteKey(hero, g)}`);
    const heroSpr = (this.textures.exists(heroGen) ? this.add.image(225, groundY, heroGen).setScale(1.5) : this.add.sprite(225, groundY, ATLAS).play(anim(heroSpriteKey(hero, g))).setScale(1.5)).setOrigin(0.5, 1);
    if (heroSpr instanceof Phaser.GameObjects.Image) attachLooks(this, heroSpr, heroLookKeys(this, hero)); // 전설 장비 외형 (오너 2026-12-14)
    // 손 흔들기
    this.tweens.add({ targets: [spouse, child], y: '-=3', yoyo: true, repeat: -1, duration: 260, delay: (_t: unknown, _k: string, _v: unknown, i: number) => i * 120 });

    const heirSet = new Set([hero.heirloomEquipped, ...(hero.heirlooms ?? [])]);
    const heirItems = [...equippedItems(hero.equipment), ...(hero.bag ?? [])].filter((x) => heirSet.has(x.uid));
    const heirItem = heirItems[0];
    if (heirItem) {
      const shine = this.add.image(heroSpr.x + 8, heroSpr.y, 'items', BASE_BY_ID[heirItem.base]?.icon ?? 0).setScale(1.2);
      this.tweens.add({ targets: shine, alpha: 0.4, yoyo: true, repeat: -1, duration: 300 });
      const follow = () => shine.setPosition(heroSpr.x + 8, heroSpr.y);
      this.events.on('update', follow);
      this.events.once('shutdown', () => this.events.off('update', follow));
    }

    // 선대가 마왕을 토벌하고 돌아온 뒤의 출발은 다르게 (오너 2026-12-14): 귀환한 선대 용사가 직접 배웅
    const prev = L.graves.at(-1);
    const afterVictory = !!prev?.victory;
    const lines = [
      `${L.familyName} 가문 ${hero.generation}대 용사, ${hero.name}`,
      afterVictory
        ? `${prev!.name}은(는) 마왕을 쓰러뜨리고 무사히 돌아왔지만,\n마왕성 깊은 곳에서 새로운 마왕이 깨어났다.`
        : L.generation === 1 ? '가문의 첫 번째 용사가 마왕성으로 떠난다.' : `선대 ${L.graves.length}명의 뜻을 이어, 다시 마왕성으로.`,
    ];
    if (afterVictory) lines.push(`이번엔 ${prev!.name}의 아이가 떠난다 — 선대 용사가 직접 배웅한다.`);
    else lines.push(`배웅하는 ${sg === 'f' ? '아내와' : '남편과'} ${cg === 'm' ? '아들' : '딸'} — 이 아이가 다음 세대 용사가 된다.`);
    if (afterVictory) {
      // 귀환한 선대 용사 (같은 햄스터 용사 그림)
      const vk = genKey(`hero_knight_${prev!.gender ?? 'm'}`);
      if (this.textures.exists(vk)) {
        const vet = this.add.image(160, groundY, vk).setScale(1.5).setOrigin(0.5, 1).setFlipX(true);
        const vb = txt(this, 160, groundY - 54, '내 몫까지 부탁한다!', 9, COLORS.gold).setOrigin(0.5).setAlpha(0).setStroke('#000000', 4).setDepth(11);
        this.time.delayedCall(1300, () => this.tweens.add({ targets: vb, alpha: 1, duration: 200, hold: 1400, yoyo: true }));
        this.tweens.add({ targets: vet, angle: { from: -4, to: 4 }, yoyo: true, repeat: -1, duration: 400 });
      }
    }
    drawTraitBar(this, L, 4);
    const caption = txt(this, W / 2, 40, lines.join('\n'), 12).setOrigin(0.5, 0).setAlpha(0).setDepth(11).setStroke('#000000', 3);
    // 밝은 배경에서도 읽히도록 어두운 띠 (오너 피드백)
    const capBg = this.add.rectangle(W / 2, 40 + caption.height / 2, caption.width + 24, caption.height + 12, 0x0d0a12, 0.72).setStrokeStyle(1, 0x6b5a8a, 0.8).setDepth(10).setAlpha(0);
    this.tweens.add({ targets: [caption, capBg], alpha: 1, duration: 600 });

    const bubble = txt(this, 195, groundY - 62, '잘 다녀와요!', 10, COLORS.gold).setOrigin(0.5).setAlpha(0).setStroke('#000000', 4).setDepth(11);
    this.time.delayedCall(700, () => this.tweens.add({ targets: bubble, alpha: 1, duration: 200, hold: 1200, yoyo: true }));

    this.time.delayedCall(1600, () => {
      if (heroSpr instanceof Phaser.GameObjects.Sprite) heroSpr.play(anim(heroSpriteKey(hero, g), 'run'));
      else this.tweens.add({ targets: heroSpr, y: '-=2', yoyo: true, repeat: -1, duration: 120 });
      this.tweens.add({ targets: heroSpr, x: W + 20, duration: 2600 });
    });
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      fadeTo(this, run.starterChosen ? 'Map' : 'Starter');
    };
    this.time.delayedCall(4200, go);
    txt(this, W - 8, H - 8, '클릭/스페이스: 건너뛰기', 9, '#e0d8f0').setOrigin(1, 1).setStroke('#000000', 4).setDepth(11);
    this.input.once('pointerup', go);
    this.input.keyboard?.once('keydown-SPACE', go);
  }
}
