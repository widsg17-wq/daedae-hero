import Phaser from 'phaser';
import { sfx } from '../audio';
import { heroSpriteKey } from '../settings';
import { deriveHero, discardItem, equipItem } from '../logic/lineage';
import { state } from '../state';
import { CELL, drawEquipDoll, itemCell, ItemTip } from '../ui/equipPanel';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

/**
 * 장비창 (오너 2026-12-13): 부위별 칸에 장착한 장비, 마우스를 올리면 설명.
 * 같은 부위를 새로 얻으면 그때 교체 여부를 묻고 이전 장비는 버리므로 가방은 쓰지 않는다
 * (예전 세이브의 가방 장비만 오른쪽에 남아 있으면 클릭해 장착/버림).
 */
export class InventoryScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private tip!: ItemTip;

  constructor() {
    super('Inventory');
  }

  create(): void {
    this.objs = [];
    this.add.rectangle(W / 2, H / 2, W, H, 0x0d0a12);
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.input.keyboard?.on('keydown-I', () => this.close());
  }

  private close(): void {
    state.save();
    fadeTo(this, 'Map', undefined, 150);
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.tip?.destroy();
    const run = state.run;
    if (!run) return;
    const hero = run.hero;
    const d = deriveHero(hero, state.legacy);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);
    this.tip = new ItemTip(this);

    add(txt(this, W / 2, 14, '장비', 14, COLORS.gold).setOrigin(0.5));
    add(txt(this, W / 2, 32, '칸에 마우스를 올리면 설명 · 같은 부위 장비를 얻으면 그때 바꿀지 묻습니다', 8, COLORS.dim).setOrigin(0.5));
    this.objs.push(...drawEquipDoll(this, 190, 196, hero, this.tip, { heroKey: `hero_${heroSpriteKey(hero)}` }));

    // 오른쪽: 능력치
    const s = d.stats;
    const lines = [
      `힘 ${s.str}   민첩 ${s.dex}   지능 ${s.int}`,
      '',
      `최대 HP  ${d.maxHp}`,
      `공격력  ${d.atk}`,
      `방어력  ${d.def}`,
      `피해 감소  ${Math.round((1 - d.takenMult) * 100)}%`,
      `회피  ${(d.evasion * 100).toFixed(1)}%`,
      `이동 속도  +${Math.round((d.speed / 80 - 1) * 100)}%`,
      `시전 속도  ${d.castSpeed.toFixed(2)}배`,
      `쿨다운 회복  ${d.cdSpeed.toFixed(2)}배`,
      `피해량  ${d.damageMult.toFixed(2)}배`,
    ];
    add(panel(this, 470, 158, 230, 216));
    add(txt(this, 470, 62, '능력치', 10, COLORS.gold).setOrigin(0.5));
    add(txt(this, 372, 78, lines.join('\n'), 9).setOrigin(0, 0).setAlign('left'));

    // 예전 세이브 가방 (있을 때만)
    const bag = hero.bag ?? [];
    if (bag.length) {
      add(txt(this, 470, 262, '가방 (예전 장비) — 클릭: 장착 · 우클릭: 버림', 8, COLORS.dim).setOrigin(0.5));
      bag.forEach((it, i) => {
        const x = 470 - ((Math.min(bag.length, 6) - 1) * (CELL + 4)) / 2 + (i % 6) * (CELL + 4);
        const y = 290 + Math.floor(i / 6) * (CELL + 4);
        const cell = itemCell(this, x, y, it, { tip: this.tip, footer: '클릭: 장착 (원래 장비는 가방으로)', onClick: () => (equipItem(hero, it), sfx(this, 'select', 0.6), this.render()) });
        const r = cell[0] as Phaser.GameObjects.Rectangle;
        r.on('pointerdown', (p: Phaser.Input.Pointer) => {
          if (p.rightButtonDown()) {
            discardItem(hero, it.uid);
            this.render();
          }
        });
        this.objs.push(...cell);
      });
    }
    add(button(this, W / 2, H - 14, 130, 20, '닫기 (ESC)', () => this.close(), { size: 9 }));
  }
}
