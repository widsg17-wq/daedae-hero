import Phaser from 'phaser';
import { sfx } from '../audio';
import type { Item } from '../data/equipment';
import { equippedItems } from '../logic/equipment';
import { heirloomLossChance, returnToVault, takeFromVault, VAULT_CARRY } from '../logic/lineage';
import { state } from '../state';
import { itemDesc, itemIcon, itemLine } from '../ui/itemUi';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

/** 출발 전 가보함: 보관한 가보를 꺼내 들고 간다 (GDD 6.2, 오너) */
export class VaultScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private tip!: Phaser.GameObjects.Text;
  private leaving = false;

  constructor() {
    super('Vault');
  }

  create(): void {
    this.objs = [];
    this.leaving = false;
    this.add.rectangle(W / 2, H / 2, W, H, 0x120d18);
    this.cameras.main.fadeIn(250);
    this.render();
    this.input.keyboard?.on('keydown-ENTER', () => this.depart());
  }

  private depart(): void {
    if (this.leaving) return;
    this.leaving = true;
    const run = state.run!;
    run.vaultChecked = true;
    state.save();
    fadeTo(this, 'Departure');
  }

  private hover(o: Phaser.GameObjects.Container, it: Item): void {
    o.on('pointerover', () => this.tip.setText(itemDesc(it)));
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    const L = state.legacy;
    const hero = state.run!.hero;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);
    const carried = new Set(hero.heirlooms ?? []);
    const carriedItems = [...equippedItems(hero.equipment), ...(hero.bag ?? [])].filter((x) => carried.has(x.uid));
    const full = carriedItems.length >= VAULT_CARRY;
    const loss = Math.round(heirloomLossChance(L) * 100);

    add(txt(this, W / 2, 14, `${L.familyName} 가문 가보함`, 14, COLORS.gold).setOrigin(0.5));
    add(txt(this, W / 2, 34, `${hero.name}이(가) 가보를 최대 ${VAULT_CARRY}개 들고 갈 수 있다. 들고 간 가보는 바로 장착된다.\n사망하면 ${loss}% 확률로 잃어버리고, 무사하면 드워프들이 가보함으로 되돌려 놓는다.`, 9, COLORS.dim).setOrigin(0.5, 0).setAlign('center'));

    add(txt(this, 170, 72, `보관 중 (${L.vault.length})`, 10, COLORS.gold).setOrigin(0.5));
    if (!L.vault.length) add(txt(this, 170, 96, '비어 있음', 9, COLORS.dim).setOrigin(0.5));
    L.vault.slice(0, 9).forEach((it, i) => {
      const y = 92 + i * 24;
      const b = add(button(this, 180, y, 260, 21, itemLine(it), () => {
        if (takeFromVault(L, hero, it.uid)) sfx(this, 'select', 0.6);
        state.save();
        this.render();
      }, { size: 8, disabled: full }));
      this.hover(b, it);
      add(itemIcon(this, 36, y, it, 18));
    });

    add(txt(this, 470, 72, `들고 간다 (${carriedItems.length}/${VAULT_CARRY})`, 10, COLORS.gold).setOrigin(0.5));
    if (!carriedItems.length) add(txt(this, 470, 96, '아직 없음 — 왼쪽에서 클릭', 9, COLORS.dim).setOrigin(0.5));
    carriedItems.forEach((it, i) => {
      const y = 92 + i * 24;
      const b = add(button(this, 480, y, 240, 21, `★ ${itemLine(it)}  (되돌리기)`, () => {
        returnToVault(L, hero, it.uid);
        state.save();
        this.render();
      }, { size: 8 }));
      this.hover(b, it);
      add(itemIcon(this, 346, y, it, 18));
    });

    add(panel(this, W / 2, 300, W - 24, 52));
    this.tip = add(txt(this, 24, 278, '가보에 마우스를 올리면 자세한 정보', 8).setOrigin(0, 0).setWordWrapWidth(W - 48));
    add(button(this, W / 2, H - 14, 200, 22, '출발한다 (Enter)', () => this.depart(), { size: 11, color: COLORS.gold }));
  }
}
