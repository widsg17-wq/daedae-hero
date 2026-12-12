import Phaser from 'phaser';
import { sfx } from '../audio';
import { EQUIP_SLOTS, SLOT_NAME, type Item } from '../data/equipment';
import { isTwoHanded } from '../logic/equipment';
import { BAG_SIZE, deriveHero, discardItem, equipItem, unequipItem } from '../logic/lineage';
import { state } from '../state';
import { itemDesc, itemIcon, itemLine } from '../ui/itemUi';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

/** 인벤토리: 방 사이(지도)에서 장비 교체 (GDD 6.4) */
export class InventoryScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private tip!: Phaser.GameObjects.Text;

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

  private hover(o: Phaser.GameObjects.Container, it: Item): void {
    o.on('pointerover', () => this.tip.setText(itemDesc(it)));
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    const run = state.run;
    if (!run) return;
    const hero = run.hero;
    const d = deriveHero(hero, state.legacy);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);

    add(txt(this, W / 2, 12, '인벤토리', 14, COLORS.gold).setOrigin(0.5));
    add(txt(this, W / 2, 28, '장착 칸 클릭: 가방으로 · 가방 장비 클릭: 장착 (한손 무기는 빈 무기 칸에, 양손 무기는 두 칸 차지)', 8, COLORS.dim).setOrigin(0.5));

    // 장착 장비 10칸 (무기 2 + 방어구 5 + 장신구 2)
    add(txt(this, 160, 44, '장착 중', 10, COLORS.gold).setOrigin(0.5));
    EQUIP_SLOTS.forEach((slot, i) => {
      const y = 62 + i * 24;
      let it = hero.equipment[slot];
      let label: string;
      let disabled = !it;
      if (slot === 'weapon2' && isTwoHanded(hero.equipment.weapon1)) {
        it = undefined;
        label = `${SLOT_NAME[slot]}: (양손 무기 사용 중)`;
        disabled = true;
      } else label = it ? `${SLOT_NAME[slot]}: ${itemLine(it)}${it.uid === hero.heirloomEquipped || (hero.heirlooms ?? []).includes(it.uid) ? ' ★가보' : ''}` : `${SLOT_NAME[slot]}: —`;
      const b = add(button(this, 166, y, 300, 21, label, () => {
        if (!it) return;
        if (unequipItem(hero, slot)) sfx(this, 'select', 0.6);
        else this.tip.setText('가방이 가득 찼습니다.');
        this.render();
      }, { size: 8, disabled }));
      if (it) {
        add(itemIcon(this, 26, y, it, 18));
        this.hover(b, it);
      }
    });

    // 가방
    const bag = hero.bag ?? [];
    add(txt(this, 480, 44, `가방 ${bag.length}/${BAG_SIZE}`, 10, COLORS.gold).setOrigin(0.5));
    if (!bag.length) add(txt(this, 480, 70, '비어 있음', 9, COLORS.dim).setOrigin(0.5));
    bag.forEach((it, i) => {
      const y = 62 + i * 24;
      const b = add(button(this, 470, y, 230, 21, itemLine(it), () => {
        equipItem(hero, it);
        sfx(this, 'select', 0.6);
        this.render();
      }, { size: 8 }));
      this.hover(b, it);
      add(itemIcon(this, 340, y, it, 18));
      add(button(this, 610, y, 34, 21, '버림', () => {
        discardItem(hero, it.uid);
        this.render();
      }, { size: 8, color: COLORS.red }));
    });

    // 상세 + 능력치 요약
    this.tip = add(txt(this, 330, 262, '장비에 마우스를 올리면 자세한 정보', 8, COLORS.text).setOrigin(0, 0).setAlign('left').setWordWrapWidth(300));
    const s = d.stats;
    const sum = `힘 ${s.str} · 민첩 ${s.dex} · 지능 ${s.int}  |  HP ${d.maxHp} · 이동 +${Math.round((d.speed / 80 - 1) * 100)}% · 회피 ${(d.evasion * 100).toFixed(1)}% · 시전 ${d.castSpeed.toFixed(2)}배 · 쿨다운 ${d.cdSpeed.toFixed(2)}배 · 방어력 ${d.def} · 피해 감소 ${Math.round((1 - d.takenMult) * 100)}% · 공격력 ${d.atk}`;
    add(panel(this, W / 2, H - 36, W - 16, 20));
    add(txt(this, W / 2, H - 36, sum, 8).setOrigin(0.5));
    add(button(this, W / 2, H - 12, 130, 18, '닫기 (ESC)', () => this.close(), { size: 9 }));
  }
}
