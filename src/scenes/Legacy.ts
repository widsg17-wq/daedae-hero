import Phaser from 'phaser';
import { genKey } from '../data/genAssets';
import { sfx } from '../audio';
import { itemName, RARITY_INFO, type Item } from '../data/equipment';
import { itemDesc, itemIcon } from '../ui/itemUi';
import { lvMark, TRAIT_BY_ID, UPGRADES, upgradeCost, upgradeDesc, type UpgradeDef } from '../data/traits';
import { augmentText, SKILL_BY_ID } from '../data/skills';
import { skillIcon } from '../ui/genArt';
import { bequeath, buyUpgrade, computeCarry, nextGeneration, traitLevel, resolveDeath, upgradeUnlocked, type CarriedSkill, type DeathOutcome, type Run } from '../logic/lineage';
import { Rng, newSeed } from '../logic/rng';
import { state } from '../state';
import { button, COLORS, fadeTo, H, HOTKEYS, panel, txt, W } from '../ui/ui';

/** 계승 화면: 가보 선택(보관/장착) → 영혼 영구 업그레이드 → 다음 세대 (GDD 6) */
export class LegacyScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private outcome!: DeathOutcome;
  private heroName = '';
  private soulsGained = 0;
  private victory = false;
  /** 끝난 회차 (출발 시 영혼 트리 보존 계산용) */
  private deadRun: Run | null = null;
  private tip!: Phaser.GameObjects.Text;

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
    // 악마의 계약서: 쓰러지면 이번 판 영혼 0 (resolveDeath에서 처리)
    this.soulsGained = !data.victory && run.hero.pact ? 0 : run.soulsThisRun;
    this.deadRun = run;
    this.victory = !!data.victory;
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
    // 여러 줄이어도 제목과 겹치지 않게 위쪽 기준으로
    this.objs.push(txt(this, W / 2, 38, sub, 10, COLORS.dim).setOrigin(0.5, 0));
  }

  /**
   * 유품 (오너 2026-12-12): 들고 있던 장비 중 무작위 1개가 가보함에 저장되었다고 알린다.
   * 헤리티지 '유품 고르기'가 있으면 후보 중 하나를 고르고, 고른 것이 가보함에 저장된다.
   * 시작 장비(녹슨 검)는 대상이 아니므로 장비를 얻기 전에 죽으면 아무것도 없다.
   * 들고 갈지는 다음 출발 전 가보함에서 고른다.
   */
  private stepHeirloom(): void {
    this.reset();
    const o = this.outcome;
    // 마왕 토벌: 죽은 게 아니라 무사히 귀환 (오너 2026-12-14)
    let sub = this.victory ? `${this.heroName}은(는) 마왕을 쓰러뜨리고 집으로 무사히 돌아왔다. 모은 영혼 ${this.soulsGained}개도 함께.` : `${this.heroName}의 영혼 ${this.soulsGained}개가 가문에 돌아왔다.${this.deadRun?.hero.pact ? ' (악마의 계약 — 나머지는 악마가 거두어 갔다)' : ''}`;
    if (o.heirloomsLost.length) sub += `\n들고 나간 가보 ${o.heirloomsLost.map((x) => `[${itemName(x)}]`).join(', ')}은(는) 마왕성에서 잃어버렸다…`;
    if (o.heirloomsReturned.length) sub += `\n드워프들이 가보 ${o.heirloomsReturned.map((x) => `[${itemName(x)}]`).join(', ')}을(를) 가보함에 되돌려 놓았다.`;
    this.header(sub);
    this.objs.push(panel(this, W / 2, 200, 540, 230));
    const cands = o.candidates;
    if (o.extra) this.objs.push(txt(this, W / 2, 300, `두 번째 유품: [${itemName(o.extra)}]도 가보함에 저장되었다.`, 9, COLORS.green).setOrigin(0.5));
    if (!cands.length) {
      this.objs.push(txt(this, W / 2, 150, this.victory ? '남길 장비는 없지만, 용사는 무사히 돌아왔다.' : '장비를 얻기 전에 쓰러져, 남길 유품이 없다.', 12).setOrigin(0.5));
      this.objs.push(button(this, W / 2, 220, 200, 28, '계속', () => this.stepUpgrades(null), { size: 11, hotkey: 'ONE' }));
      return;
    }
    if (cands.length === 1) {
      const it = cands[0];
      this.objs.push(txt(this, W / 2, 98, this.victory ? `${this.heroName}이(가) 아끼던 장비를 가보로 남겼다` : '드워프들이 유품 하나를 챙겨 왔다', 12).setOrigin(0.5));
      this.objs.push(itemIcon(this, W / 2, 128, it, 30));
      this.objs.push(txt(this, W / 2, 150, itemDesc(it), 10, RARITY_INFO[it.rarity].color).setOrigin(0.5, 0));
      this.objs.push(txt(this, W / 2, 236, `✦ 가보함에 저장되었다. 다음 용사가 출발할 때 가보함에서 골라 들고 갈 수 있다.`, 10, COLORS.gold).setOrigin(0.5));
      this.objs.push(button(this, W / 2, 268, 200, 28, '확인', () => this.stepUpgrades(it), { size: 11, hotkey: 'ONE' }));
      return;
    }
    // 헤리티지 '유품 고르기': 후보 중 하나를 골라 가보함에 저장
    this.objs.push(txt(this, W / 2, 92, `드워프들이 유품 ${cands.length}개를 챙겨 왔다. 가보함에 남길 하나를 고르자.`, 12).setOrigin(0.5));
    const cw = 520 / cands.length;
    cands.forEach((c, i) => {
      const x = W / 2 - 260 + cw * (i + 0.5);
      this.objs.push(itemIcon(this, x, 122, c, 26));
      this.objs.push(txt(this, x, 140, itemDesc(c), 8, RARITY_INFO[c.rarity].color).setOrigin(0.5, 0).setWordWrapWidth(cw - 16));
      this.objs.push(button(this, x, 256, cw - 16, 26, `${i + 1}. 가보함에 남긴다`, () => this.stepUpgrades(c), { size: 10, hotkey: HOTKEYS[i] }));
    });
  }

  private stepUpgrades(item: Item | null): void {
    bequeath(state.legacy, item, 'vault');
    state.save();
    sfx(this, 'select');
    this.renderUpgrades();
  }

  /** 노드 깊이 (선행 노드 체인 길이) */
  private depth(u: UpgradeDef, memo: Record<string, number> = {}): number {
    if (u.id in memo) return memo[u.id];
    const ds = Object.keys(u.req).map((k) => UPGRADES.find((x) => x.id === k)).filter((x): x is UpgradeDef => !!x).map((x) => this.depth(x, memo) + 1);
    return (memo[u.id] = ds.length ? Math.max(...ds) : 0);
  }

  /** 영혼 업그레이드 트리 (오너): 선행 노드를 찍어야 다음이 열린다 */
  private renderUpgrades(): void {
    this.reset();
    const L = state.legacy;
    if (this.textures.exists(genKey('scene_heritage'))) this.objs.push(this.add.image(W / 2, H / 2, genKey('scene_heritage')).setDisplaySize(W, H).setAlpha(0.35));
    this.header(`헤리티지 · 보유 영혼 ${L.souls}  (노드 클릭: 1레벨 올리기)`);
    const memo: Record<string, number> = {};
    const cols: UpgradeDef[][] = [];
    for (const u of UPGRADES) (cols[this.depth(u, memo)] ??= []).push(u);
    const pos: Record<string, { x: number; y: number }> = {};
    const top = 72, area = 168;
    cols.forEach((col, c) =>
      col.forEach((u, i) => {
        pos[u.id] = { x: 82 + c * 158, y: top + (area * (i + 0.5)) / col.length };
      }),
    );
    const g = this.add.graphics();
    this.objs.push(g);
    for (const u of UPGRADES)
      for (const [k, lv] of Object.entries(u.req)) {
        const a = pos[k], b = pos[u.id];
        if (!a || !b) continue;
        g.lineStyle(1.5, (L.upgrades[k] ?? 0) >= lv ? 0xffd54f : 0x4a3f5c, 1).lineBetween(a.x + 62, a.y, b.x - 62, b.y);
      }
    for (const u of UPGRADES) {
      const p = pos[u.id];
      const lv = L.upgrades[u.id] ?? 0;
      const open = upgradeUnlocked(L, u.id);
      const maxed = lv >= u.maxLevel;
      const cost = upgradeCost(u, lv);
      const can = open && !maxed && L.souls >= cost;
      const label = `${u.name} ${lv}/${u.maxLevel}\n${maxed ? '최대' : open ? `영혼 ${cost}` : '잠김'}`;
      const b = button(this, p.x, p.y, 124, 34, label, () => {
        if (buyUpgrade(L, u.id)) {
          sfx(this, 'levelup', 0.5);
          state.save();
          this.renderUpgrades();
        }
      }, { size: 9, disabled: !can, color: maxed ? COLORS.green : can ? COLORS.gold : undefined });
      // 노드 아이콘 (오너 생성 gen:icon_heritage_<id>)
      const ik = genKey(`icon_heritage_${u.id}`);
      if (this.textures.exists(ik)) {
        b.add(this.add.image(-50, 0, ik).setDisplaySize(18, 18).setAlpha(open ? 1 : 0.45));
        (b.list[1] as Phaser.GameObjects.Text).setX(8);
      }
      (b.list[0] as Phaser.GameObjects.Rectangle).setStrokeStyle(maxed ? 2 : 1, maxed ? 0x81c784 : open ? 0xffd54f : 0x4a3f5c);
      b.setInteractive();
      b.on('pointerover', () => {
        const req = Object.entries(u.req).map(([k, l]) => `${UPGRADES.find((x) => x.id === k)?.name ?? k} ${l}`).join(', ');
        const now = lv > 0 ? `지금: ${upgradeDesc(u, lv)}` : '아직 안 찍음';
        const next = maxed ? '' : `\n다음 레벨: ${upgradeDesc(u, lv + 1)}`;
        this.tip.setText(`${u.name} (${lv}/${u.maxLevel})${req ? `  · 선행: ${req}` : ''}\n${now}${next}`);
      });
      this.objs.push(b);
    }
    this.objs.push(panel(this, W / 2, 278, W - 24, 40));
    this.tip = txt(this, 20, 262, '노드에 마우스를 올리면 효과', 9).setOrigin(0, 0).setAlign('left');
    this.objs.push(this.tip);
    const info: string[] = [];
    if (L.vault.length) info.push(`가보함: ${L.vault.length}개`);
    if (L.traits.length) info.push(`혈통: ${L.traits.map((t) => `${TRAIT_BY_ID[t].name}${lvMark(traitLevel(L, t))}`).join(', ')}`);
    this.objs.push(txt(this, W / 2, 304, info.join(' · '), 9, COLORS.dim).setOrigin(0.5, 0));
    this.objs.push(button(this, W / 2, H - 22, 240, 26, `${L.generation + 1}대 용사, 출발! (Enter)`, () => this.depart(), { size: 12, hotkey: 'ENTER', color: COLORS.gold }));
  }

  private departing = false;

  private depart(): void {
    if (this.departing) return;
    this.departing = true;
    // 영혼 트리 보존(스탯·금화·경험치·비전 스킬)은 업그레이드를 다 찍은 뒤 계산
    if (this.deadRun) state.legacy.carry = computeCarry(state.legacy, this.deadRun, new Rng(newSeed()));
    // 비전 고르기 (오너 2026-12-13): 보존할 스킬을 후보 중에서 고른다
    const opts = state.legacy.carry?.skillOptions;
    if (opts?.length) return this.chooseSkill(opts);
    this.proceed();
  }

  private chooseSkill(opts: CarriedSkill[]): void {
    this.reset();
    this.header('어떤 비전을 물려줄까?');
    this.objs.push(txt(this, W / 2, 70, '고른 스킬은 레벨·추가 효과 그대로 보존된다. 다음 용사가 그 스킬을 배우면 이어받고, 못 배우고 죽으면 사라진다.', 9, COLORS.dim).setOrigin(0.5).setWordWrapWidth(560).setAlign('center'));
    opts.forEach((o, i) => {
      const d = SKILL_BY_ID[o.id];
      const x = W / 2 + (i - (opts.length - 1) / 2) * 190;
      const aug = (o.augments ?? []).map((a) => `+ ${augmentText(a)}`).join('\n');
      const body = `\n\n${d?.name ?? o.id}  Lv.${o.lv}\n\n${aug || '추가 효과 없음'}`;
      this.objs.push(
        button(this, x, 190, 176, 150, body, () => {
          const c = state.legacy.carry!;
          c.skill = o;
          delete c.skillOptions;
          sfx(this, 'select');
          this.proceed();
        }, { size: 9, hotkey: HOTKEYS[i] }),
      );
      if (d) this.objs.push(skillIcon(this, x, 136, d, 22));
    });
  }

  private proceed(): void {
    const c = state.legacy.carry;
    nextGeneration(state.legacy);
    state.startRun();
    this.deadRun = null;
    const got: string[] = [];
    if (c?.stats && Object.values(c.stats).some((v) => v)) got.push(`스탯 힘+${c.stats.str ?? 0} 민첩+${c.stats.dex ?? 0} 지능+${c.stats.int ?? 0}`);
    if (c?.gold) got.push(`금화 ${c.gold}`);
    if (c?.xp) got.push(`경험치 ${c.xp}`);
    if (c?.skill) got.push(`비전 스킬 [${SKILL_BY_ID[c.skill.id]?.name} Lv.${c.skill.lv}] 보존 — 배우면 이어받음`);
    if (got.length) {
      this.reset();
      this.header('선대의 힘이 이어진다');
      this.objs.push(txt(this, W / 2, 150, got.join('\n'), 13, COLORS.gold).setOrigin(0.5));
      this.time.delayedCall(1600, () => fadeTo(this, 'Departure'));
      return;
    }
    fadeTo(this, 'Departure');
  }

  init(): void {
    this.departing = false;
    this.objs = [];
  }
}
