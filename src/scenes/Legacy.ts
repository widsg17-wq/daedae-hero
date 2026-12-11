import Phaser from 'phaser';
import { sfx } from '../audio';
import { ITEM_BY_ID, itemStatText, SLOT_NAME } from '../data/items';
import { TRAIT_BY_ID, UPGRADES } from '../data/traits';
import { bequeath, buyUpgrade, heirloomLossChance, nextGeneration, resolveDeath, type DeathOutcome } from '../logic/lineage';
import { Rng, newSeed } from '../logic/rng';
import { state } from '../state';
import { button, COLORS, fadeTo, H, HOTKEYS, panel, txt, W } from '../ui/ui';

/** 계승 화면: 가보 선택(보관/장착) → 영혼 영구 업그레이드 → 다음 세대 (GDD 6) */
export class LegacyScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private outcome!: DeathOutcome;
  private heroName = '';
  private soulsGained = 0;

  constructor() {
    super('Legacy');
  }

  create(data: { cause?: string; victory?: boolean }): void {
    this.cameras.main.fadeIn(400);
    this.add.rectangle(W / 2, H / 2, W, H, 0x120d1a);
    const run = state.run;
    if (!run) {
      this.scene.start('Title');
      return;
    }
    this.heroName = run.hero.name;
    this.soulsGained = run.soulsThisRun;
    this.outcome = resolveDeath(state.legacy, run, data.cause ?? '알 수 없음', new Rng(newSeed()), !!data.victory);
    state.run = null;
    state.save();
    this.stepHeirloom();
  }

  private reset(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.input.keyboard?.removeAllListeners();
  }

  private header(sub: string): void {
    const L = state.legacy;
    this.objs.push(txt(this, W / 2, 24, `${L.familyName} 가문의 계승`, 18, COLORS.gold).setOrigin(0.5));
    this.objs.push(txt(this, W / 2, 46, sub, 10, COLORS.dim).setOrigin(0.5));
  }

  private stepHeirloom(): void {
    this.reset();
    const o = this.outcome;
    let sub = `${this.heroName}의 영혼 ${this.soulsGained}개가 가문에 돌아왔다.`;
    if (o.heirloomLost) sub += `\n들고 나간 가보 [${ITEM_BY_ID[o.heirloomLost].name}]은(는) 마왕성에서 잃어버렸다…`;
    this.header(sub);
    this.objs.push(panel(this, W / 2, 205, 500, 250));
    this.objs.push(txt(this, W / 2, 96, '자식에게 물려줄 장비를 하나 고르세요', 13).setOrigin(0.5));
    const items = o.bequeathable;
    items.forEach((id, i) => {
      const it = ITEM_BY_ID[id];
      this.objs.push(button(this, W / 2, 132 + i * 40, 420, 34, `${i + 1}. ${it.name} [${SLOT_NAME[it.slot]}]  ${itemStatText(it)}`, () => this.stepMode(id), { size: 11, hotkey: HOTKEYS[i] }));
      this.objs.push(this.add.image(W / 2 - 196, 132 + i * 40, 'dungeon', it.frame));
    });
    const n = items.length;
    this.objs.push(button(this, W / 2, 132 + n * 40, 420, 28, `${n + 1}. 물려주지 않는다`, () => this.stepUpgrades(null), { size: 11, hotkey: HOTKEYS[n] }));
  }

  private stepMode(id: string): void {
    sfx(this, 'select');
    this.reset();
    const it = ITEM_BY_ID[id];
    const loss = Math.round(heirloomLossChance(state.legacy) * 100);
    this.header(`가보: ${it.name}`);
    this.objs.push(panel(this, W / 2, 200, 540, 220));
    this.objs.push(this.add.image(W / 2, 110, 'dungeon', it.frame).setScale(2));
    this.objs.push(txt(this, W / 2, 140, `${itemStatText(it)}\n"${it.desc}"`, 11).setOrigin(0.5, 0));
    this.objs.push(button(this, W / 2, 210, 500, 34, `1. 가보로 보관한다 — 안전하게 가문 창고에 둔다`, () => this.stepUpgrades({ id, mode: 'vault' }), { size: 11, hotkey: 'ONE' }));
    this.objs.push(button(this, W / 2, 252, 500, 34, `2. 바로 들고 간다 — 강하지만 사망 시 ${loss}% 확률로 잃는다`, () => this.stepUpgrades({ id, mode: 'equip' }), { size: 11, hotkey: 'TWO', color: COLORS.gold }));
    this.objs.push(button(this, W / 2, 292, 160, 24, '← 다시 고르기', () => this.stepHeirloom(), { size: 10 }));
  }

  private stepUpgrades(choice: { id: string; mode: 'vault' | 'equip' } | null): void {
    if (choice !== undefined) {
      bequeath(state.legacy, choice?.id ?? null, choice?.mode ?? 'vault');
      state.save();
    }
    sfx(this, 'select');
    this.renderUpgrades();
  }

  private renderUpgrades(): void {
    this.reset();
    const L = state.legacy;
    this.header(`영혼으로 가문을 강화하세요 · 보유 영혼 ${L.souls}`);
    this.objs.push(panel(this, W / 2, 190, 520, 230));
    UPGRADES.forEach((u, i) => {
      const lv = L.upgrades[u.id] ?? 0;
      const maxed = lv >= u.maxLevel;
      const cost = u.cost(lv);
      const label = `${i + 1}. ${u.name} (${lv}/${u.maxLevel}) — ${u.desc}${maxed ? '  [최대]' : `  · 영혼 ${cost}`}`;
      this.objs.push(button(this, W / 2, 104 + i * 38, 480, 32, label, () => {
        if (buyUpgrade(L, u.id)) {
          sfx(this, 'levelup', 0.5);
          state.save();
        }
        this.renderUpgrades();
      }, { size: 11, hotkey: HOTKEYS[i], disabled: maxed || L.souls < cost }));
    });
    const info: string[] = [];
    if (L.pendingHeirloom) info.push(`다음 용사가 들고 갈 가보: ${ITEM_BY_ID[L.pendingHeirloom].name}`);
    if (L.vault.length) info.push(`가보 창고: ${L.vault.map((v) => ITEM_BY_ID[v]?.name).join(', ')}`);
    if (L.traits.length) info.push(`계승되는 혈통: ${L.traits.map((t) => `${TRAIT_BY_ID[t].kind === 'curse' ? '☠' : '✦'}${TRAIT_BY_ID[t].name}`).join(', ')}`);
    this.objs.push(txt(this, W / 2, 230, info.join('\n'), 10, COLORS.dim).setOrigin(0.5, 0));
    this.objs.push(button(this, W / 2, H - 30, 240, 28, `${L.generation + 1}대 용사, 출발! (Enter)`, () => this.depart(), { size: 12, hotkey: 'ENTER', color: COLORS.gold }));
  }

  private departing = false;

  private depart(): void {
    if (this.departing) return;
    this.departing = true;
    nextGeneration(state.legacy);
    state.startRun();
    fadeTo(this, 'Departure');
  }

  init(): void {
    this.departing = false;
    this.objs = [];
  }
}
