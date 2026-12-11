import Phaser from 'phaser';
import { sfx } from '../audio';
import { augmentText, KIND_NAME, SKILLS, SLOTS, type SkillDef } from '../data/skills';
import { deriveHero } from '../logic/lineage';
import { equipSkill, equippedOfKind, meetsReq, reqText, unequipSkill } from '../logic/skills';
import { state } from '../state';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

/** 스킬 트리 열람 + 장착 관리 (GDD 4.2). 지도에서는 단독, 레벨업에서는 위에 겹쳐 연다. */
export class SkillsScene extends Phaser.Scene {
  private overlay = false;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private tip!: Phaser.GameObjects.Text;

  constructor() {
    super('Skills');
  }

  init(data: { overlay?: boolean }): void {
    this.overlay = !!data.overlay;
    this.objs = [];
  }

  create(): void {
    this.add.rectangle(W / 2, H / 2, W, H, 0x0d0a12, this.overlay ? 0.94 : 1);
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.input.keyboard?.on('keydown-K', () => this.close());
  }

  private close(): void {
    state.save();
    if (this.overlay) this.scene.stop();
    else fadeTo(this, 'Map', undefined, 150);
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    const run = state.run;
    if (!run) return;
    const hero = run.hero;
    const stats = deriveHero(hero, state.legacy).stats;
    const slots = (Object.keys(SLOTS) as (keyof typeof SLOTS)[]).map((k) => `${KIND_NAME[k]} ${equippedOfKind(hero.equipped, k).length}/${SLOTS[k]}`).join('  ·  ');
    this.objs.push(txt(this, W / 2, 14, '스킬 트리', 16, COLORS.gold).setOrigin(0.5));
    this.objs.push(txt(this, W / 2, 34, `장착: ${slots}   (보유 스킬을 클릭하면 장착/해제, 패시브는 항상 적용)`, 9, COLORS.dim).setOrigin(0.5));

    const cols: { title: string; filter: (s: SkillDef) => boolean }[] = [
      { title: '힘', filter: (s) => s.family.length === 1 && s.family[0] === 'str' },
      { title: '민첩', filter: (s) => s.family.length === 1 && s.family[0] === 'dex' },
      { title: '지능', filter: (s) => s.family.length === 1 && s.family[0] === 'int' },
      { title: '복합', filter: (s) => s.family.length > 1 },
    ];
    const colW = 150;
    cols.forEach((c, ci) => {
      const x = W / 2 + (ci - 1.5) * (colW + 6);
      this.objs.push(txt(this, x, 52, c.title, 11, COLORS.gold).setOrigin(0.5));
      SKILLS.filter(c.filter).forEach((s, ri) => this.node(s, x, 74 + ri * 40, colW, hero, stats));
    });
    this.tip = txt(this, W / 2, H - 34, '', 9, COLORS.text).setOrigin(0.5);
    this.objs.push(this.tip);
    this.objs.push(button(this, W / 2, H - 12, 140, 18, '닫기 (ESC)', () => this.close(), { size: 9 }));
  }

  private node(s: SkillDef, x: number, y: number, w: number, hero: NonNullable<typeof state.run>['hero'], stats: ReturnType<typeof deriveHero>['stats']): void {
    const lv = hero.skills[s.id] ?? 0;
    const owned = lv > 0;
    const equipped = s.kind === 'passive' ? owned : hero.equipped.includes(s.id);
    const unlockable = meetsReq(s, hero.skills, stats);
    const color = equipped ? COLORS.green : owned ? COLORS.text : unlockable ? '#c5b8e0' : COLORS.dim;
    const label = owned ? `${s.name} Lv.${lv}${equipped ? (s.kind === 'passive' ? '' : ' [장착]') : ' (보관)'}` : `${s.name}${unlockable ? '' : ' 🔒'}`;
    const sub = owned ? KIND_NAME[s.kind] : unlockable ? `${KIND_NAME[s.kind]} · 후보로 등장 가능` : reqText(s);
    const bg = panel(this, x, y, w, 34, equipped ? 0x1f3324 : 0x1c1626).setAlpha(owned || unlockable ? 1 : 0.6);
    const t1 = txt(this, x - w / 2 + 22, y - 7, label, 9, color).setOrigin(0, 0.5);
    const t2 = txt(this, x - w / 2 + 22, y + 7, sub, 8, COLORS.dim).setOrigin(0, 0.5);
    const icon = this.add.image(x - w / 2 + 11, y, 'dungeon', s.icon).setDisplaySize(10, 14).setAlpha(owned ? 1 : 0.5);
    this.objs.push(bg, t1, t2, icon);
    bg.setInteractive({ useHandCursor: owned && s.kind !== 'passive' });
    bg.on('pointerover', () => {
      const aug = (hero.augments[s.id] ?? []).map((a) => augmentText(a)).join(' / ');
      this.tip.setText(`${s.name}: ${s.desc}${aug ? `  |  추가 효과: ${aug}` : ''}`);
    });
    if (owned && s.kind !== 'passive') {
      bg.on('pointerup', () => {
        const before = hero.equipped;
        hero.equipped = equipped ? unequipSkill(hero.equipped, s.id) : equipSkill(hero.equipped, s.id);
        if (hero.equipped === before && !equipped) this.tip.setText(`${KIND_NAME[s.kind]} 칸이 가득 찼습니다. 다른 스킬을 먼저 해제하세요.`);
        else {
          sfx(this, 'select', 0.6);
          this.render();
        }
      });
    }
  }
}
