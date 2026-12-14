import Phaser from 'phaser';
import { sfx } from '../audio';
import { heroSpriteKey } from '../settings';
import { heirloomLossChance, returnToVault, takeFromVault, VAULT_CARRY } from '../logic/lineage';
import { genKey } from '../data/genAssets';
import { state } from '../state';
import { CELL, drawEquipDoll, itemCell, ItemTip } from '../ui/equipPanel';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

/**
 * 출발 준비 (오너 2026-12-13): 새 출발 전에 장비창을 보여 주고, 가보함은 창고처럼 칸으로 보여 준다.
 * 창고 칸 클릭 → 들고 간다(바로 장착), 장비창의 가보(★) 클릭 → 창고로 되돌린다.
 */
const STASH_COLS = 6;
const STASH_ROWS = 4;

export class VaultScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private tip!: ItemTip;
  private leaving = false;
  private page = 0;
  private msg = '';

  constructor() {
    super('Vault');
  }

  create(): void {
    this.objs = [];
    this.leaving = false;
    this.page = 0;
    this.msg = '';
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

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.tip?.destroy();
    this.tip = new ItemTip(this);
    const L = state.legacy;
    const hero = state.run!.hero;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);
    const carried = new Set(hero.heirlooms ?? []);
    const full = carried.size >= VAULT_CARRY;
    const loss = Math.round(heirloomLossChance(L) * 100);

    add(txt(this, W / 2, 12, `출발 준비 — ${hero.name}`, 14, COLORS.gold).setOrigin(0.5));

    // 왼쪽: 장비창
    add(txt(this, 170, 34, '장비', 10, COLORS.gold).setOrigin(0.5));
    this.objs.push(
      ...drawEquipDoll(this, 170, 190, hero, this.tip, {
        heroKey: `hero_${heroSpriteKey(hero)}`,
        footer: (it) => (carried.has(it.uid) ? '★ 가보 — 클릭하면 가보함으로 되돌린다' : undefined),
        onSlot: (_slot, it) => {
          if (!carried.has(it.uid)) return;
          returnToVault(L, hero, it.uid);
          sfx(this, 'select', 0.5);
          state.save();
          this.render();
        },
      }),
    );
    if (!Object.keys(hero.equipment).length) add(txt(this, 170, 262, '장비 없이 출발한다', 8, COLORS.dim).setOrigin(0.5));

    // 오른쪽: 가보함 (창고 칸)
    const sx = 460;
    const per = STASH_COLS * STASH_ROWS;
    const pages = Math.max(1, Math.ceil(L.vault.length / per));
    this.page = Math.min(this.page, pages - 1);
    const title = add(txt(this, sx, 34, `${L.familyName} 가문 가보함 (${L.vault.length})  ·  들고 감 ${carried.size}/${VAULT_CARRY}`, 10, COLORS.gold).setOrigin(0.5));
    // 가보함 아이콘 (생성 그림 있으면 제목 왼쪽에)
    if (this.textures.exists(genKey('icon_vault'))) add(this.add.image(sx - title.width / 2 - 10, 34, genKey('icon_vault')).setDisplaySize(14, 14));
    const gw = STASH_COLS * (CELL + 4);
    add(panel(this, sx, 60 + (STASH_ROWS * (CELL + 4)) / 2 + 4, gw + 14, STASH_ROWS * (CELL + 4) + 14));
    const items = L.vault.slice(this.page * per, this.page * per + per);
    for (let i = 0; i < per; i++) {
      const x = sx - gw / 2 + (CELL + 4) / 2 + (i % STASH_COLS) * (CELL + 4);
      const y = 64 + (CELL + 4) / 2 + Math.floor(i / STASH_COLS) * (CELL + 4);
      const it = items[i];
      const cell = itemCell(this, x, y, it, {
          tip: this.tip,
          footer: full ? `더 들고 갈 수 없다 (최대 ${VAULT_CARRY}개)` : '클릭: 들고 간다 (바로 장착, 같은 칸의 가보는 가보함으로)',
          onClick: () => {
            if (full) {
              this.msg = `가보는 최대 ${VAULT_CARRY}개까지 들고 갈 수 있다. 장비창의 ★를 눌러 되돌린 뒤 고르자.`;
              sfx(this, 'select', 0.4, 0.6);
            } else if (takeFromVault(L, hero, it!.uid)) {
              this.msg = '';
              sfx(this, 'select', 0.6);
            }
            state.save();
            this.render();
          },
        });
      if (it) cell[0].setData('stash', it.uid);
      this.objs.push(...cell);
    }
    if (pages > 1) {
      const py = 64 + STASH_ROWS * (CELL + 4) + 14;
      add(button(this, sx - 60, py, 40, 16, '◀', () => ((this.page = (this.page + pages - 1) % pages), this.render()), { size: 8 }));
      add(txt(this, sx, py, `${this.page + 1}/${pages}`, 8).setOrigin(0.5));
      add(button(this, sx + 60, py, 40, 16, '▶', () => ((this.page = (this.page + 1) % pages), this.render()), { size: 8 }));
    }
    if (!L.vault.length) add(txt(this, sx, 64 + (STASH_ROWS * (CELL + 4)) / 2, '비어 있음', 9, COLORS.dim).setOrigin(0.5));
    add(
      txt(this, sx, 236, this.msg || `가보는 바로 장착된다. 사망하면 ${loss}% 확률로 잃어버리고,\n무사하면 드워프들이 가보함으로 되돌려 놓는다.`, 8, this.msg ? COLORS.red : COLORS.dim)
        .setOrigin(0.5, 0)
        .setWordWrapWidth(270),
    );
    add(button(this, W / 2, H - 16, 200, 22, '출발한다 (Enter)', () => this.depart(), { size: 11, color: COLORS.gold }));
  }
}
