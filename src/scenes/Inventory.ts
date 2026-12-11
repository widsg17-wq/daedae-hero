import Phaser from 'phaser';
import { sfx } from '../audio';
import { ITEM_BY_ID, itemStatText, SLOT_NAME, type Slot } from '../data/items';
import { BAG_SIZE, deriveHero, discardItem, equipItem, unequipItem } from '../logic/lineage';
import { state } from '../state';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

/** 인벤토리: 방 사이(지도)에서 장비 교체 (오너 요청) */
export class InventoryScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];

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
    const run = state.run;
    if (!run) return;
    const hero = run.hero;
    const d = deriveHero(hero, state.legacy);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);

    add(txt(this, W / 2, 16, '인벤토리', 16, COLORS.gold).setOrigin(0.5));
    add(txt(this, W / 2, 36, '장착 칸을 누르면 가방으로, 가방 장비를 누르면 장착합니다', 9, COLORS.dim).setOrigin(0.5));

    // 장착 장비
    add(txt(this, 170, 58, '장착 중', 11, COLORS.gold).setOrigin(0.5));
    (['weapon', 'armor', 'trinket'] as Slot[]).forEach((slot, i) => {
      const id = hero.equipment[slot];
      const it = id ? ITEM_BY_ID[id] : null;
      const heir = id && id === hero.heirloomEquipped ? ' ★가보' : '';
      const label = it ? `${SLOT_NAME[slot]}: ${it.name}${heir}\n${itemStatText(it) || '—'}` : `${SLOT_NAME[slot]}: (비어 있음)`;
      add(button(this, 170, 92 + i * 46, 280, 40, label, () => {
        if (!it) return;
        if (unequipItem(hero, slot)) sfx(this, 'select', 0.6);
        this.render();
      }, { size: 10, disabled: !it }));
      if (it) add(this.add.image(42, 92 + i * 46, 'dungeon', it.frame).setDisplaySize(10, 16));
    });

    // 가방
    const bag = hero.bag ?? [];
    add(txt(this, 470, 58, `가방 ${bag.length}/${BAG_SIZE}`, 11, COLORS.gold).setOrigin(0.5));
    if (!bag.length) add(txt(this, 470, 92, '비어 있음', 10, COLORS.dim).setOrigin(0.5));
    bag.forEach((id, i) => {
      const it = ITEM_BY_ID[id];
      if (!it) return;
      const y = 84 + i * 30;
      add(button(this, 450, y, 240, 26, `${it.name} [${SLOT_NAME[it.slot]}]  ${itemStatText(it)}`, () => {
        equipItem(hero, id);
        sfx(this, 'select', 0.6);
        this.render();
      }, { size: 9 }));
      add(button(this, 594, y, 40, 26, '버림', () => {
        discardItem(hero, id);
        this.render();
      }, { size: 9, color: COLORS.red }));
    });

    // 현재 능력치 요약
    const s = d.stats;
    const sum = `힘 ${s.str} · 민첩 ${s.dex} · 지능 ${s.int}   |   최대 HP ${d.maxHp} · 이동 +${Math.round((d.speed / 80 - 1) * 100)}% · 회피 ${(d.evasion * 100).toFixed(1)}% · 시전 ${d.castSpeed.toFixed(2)}배 · 쿨다운 회복 ${d.cdSpeed.toFixed(2)}배 · 피해 감소 ${Math.round(d.armor * 100)}%`;
    add(panel(this, W / 2, H - 52, W - 20, 30));
    add(txt(this, W / 2, H - 52, sum, 9).setOrigin(0.5));
    add(button(this, W / 2, H - 16, 140, 20, '닫기 (ESC)', () => this.close(), { size: 9 }));
  }
}
