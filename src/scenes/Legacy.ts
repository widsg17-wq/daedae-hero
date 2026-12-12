import Phaser from 'phaser';
import { sfx } from '../audio';
import { itemName, RARITY_INFO, type Item } from '../data/equipment';
import { itemDesc, itemIcon } from '../ui/itemUi';
import { lvMark, TRAIT_BY_ID, UPGRADES } from '../data/traits';
import { bequeath, buyUpgrade, heirloomLossChance, nextGeneration, traitLevel, resolveDeath, type DeathOutcome } from '../logic/lineage';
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

  /** 계승 장비는 장착+가방 중 랜덤 1개 (GDD 6.2, 오너) → 보관/장착만 선택 */
  private stepHeirloom(): void {
    this.reset();
    const o = this.outcome;
    let sub = `${this.heroName}의 영혼 ${this.soulsGained}개가 가문에 돌아왔다.`;
    if (o.heirloomsLost.length) sub += `\n들고 나간 가보 ${o.heirloomsLost.map((x) => `[${itemName(x)}]`).join(', ')}은(는) 마왕성에서 잃어버렸다…`;
    if (o.heirloomsReturned.length) sub += `\n드워프들이 가보 ${o.heirloomsReturned.map((x) => `[${itemName(x)}]`).join(', ')}을(를) 가보함에 되돌려 놓았다.`;
    this.header(sub);
    const it = o.inherited;
    this.objs.push(panel(this, W / 2, 200, 540, 230));
    if (!it) {
      this.objs.push(txt(this, W / 2, 150, '남은 장비가 없어 물려줄 것이 없다.', 12).setOrigin(0.5));
      this.objs.push(button(this, W / 2, 220, 200, 28, '계속', () => this.stepUpgrades(null), { size: 11, hotkey: 'ONE' }));
      return;
    }
    const loss = Math.round(heirloomLossChance(state.legacy) * 100);
    this.objs.push(txt(this, W / 2, 98, '드워프들이 유품 하나를 챙겨 집으로 보냈다', 12).setOrigin(0.5));
    this.objs.push(itemIcon(this, W / 2, 128, it, 30));
    this.objs.push(txt(this, W / 2, 150, itemDesc(it), 10, RARITY_INFO[it.rarity].color).setOrigin(0.5, 0));
    this.objs.push(button(this, W / 2, 232, 500, 30, `1. 가보로 보관한다 — 안전하게 가문 창고에 둔다`, () => this.stepUpgrades({ item: it, mode: 'vault' }), { size: 11, hotkey: 'ONE' }));
    this.objs.push(button(this, W / 2, 268, 500, 30, `2. 바로 들고 간다 — 강하지만 사망 시 ${loss}% 확률로 잃는다`, () => this.stepUpgrades({ item: it, mode: 'equip' }), { size: 11, hotkey: 'TWO', color: COLORS.gold }));
  }

  private stepUpgrades(choice: { item: Item; mode: 'vault' | 'equip' } | null): void {
    bequeath(state.legacy, choice?.item ?? null, choice?.mode ?? 'vault');
    state.save();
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
    if (L.pendingHeirloom) info.push(`다음 용사가 들고 갈 가보: ${itemName(L.pendingHeirloom)}`);
    if (L.vault.length) info.push(`가보 창고: ${L.vault.map((v) => itemName(v)).join(', ')}`);
    if (L.traits.length) info.push(`계승되는 혈통: ${L.traits.map((t) => `${TRAIT_BY_ID[t].kind === 'curse' ? '☠' : '✦'}${TRAIT_BY_ID[t].name}${lvMark(traitLevel(L, t))}`).join(', ')}`);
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
