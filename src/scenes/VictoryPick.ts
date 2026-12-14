import Phaser from 'phaser';
import { sfx } from '../audio';
import { SKILL_BY_ID, augmentText } from '../data/skills';
import { equippedItems } from '../logic/equipment';
import { state } from '../state';
import { CELL, itemCell, ItemTip } from '../ui/equipPanel';
import { skillIcon } from '../ui/genArt';
import { itemName } from '../data/equipment';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

/**
 * 마왕 토벌 보상 (오너 2026-12-14): 승리하면 원하는 장비 1개와 스킬 1개를 골라 가문에 남긴다.
 * 장비 → 가보함에 확정 저장, 스킬 → 레벨·추가 효과 그대로 보존(다음 용사가 배우면 이어받음).
 */
export class VictoryPickScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private tip!: ItemTip;
  private itemUid: string | null = null;
  private skillId: string | null = null;

  constructor() {
    super('VictoryPick');
  }

  create(): void {
    this.itemUid = null;
    this.skillId = null;
    this.add.rectangle(W / 2, H / 2, W, H, 0x120d18);
    this.cameras.main.fadeIn(400);
    this.render();
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.tip?.destroy();
    this.tip = new ItemTip(this);
    this.input.keyboard?.removeAllListeners();
    const run = state.run;
    if (!run) return void this.scene.start('Title');
    const h = run.hero;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);
    add(txt(this, W / 2, 18, '마왕 토벌의 보상', 16, COLORS.gold).setOrigin(0.5));
    add(txt(this, W / 2, 36, '가문에 남길 장비 하나와 스킬 하나를 고르세요. 장비는 가보함에, 스킬은 레벨·추가 효과 그대로 다음 세대에 전해진다.', 9, COLORS.dim).setOrigin(0.5).setWordWrapWidth(600).setAlign('center'));

    // 장비
    const items = equippedItems(h.equipment);
    add(panel(this, 165, 170, 290, 220));
    add(txt(this, 165, 70, '장비 하나', 11, COLORS.gold).setOrigin(0.5));
    if (!items.length) add(txt(this, 165, 160, '남길 장비가 없다.', 10, COLORS.dim).setOrigin(0.5));
    items.forEach((it, i) => {
      const x = 165 - 2 * (CELL + 8) + (i % 5) * (CELL + 8);
      const y = 106 + Math.floor(i / 5) * (CELL + 18);
      const sel = this.itemUid === it.uid;
      if (sel) add(this.add.rectangle(x, y, CELL + 6, CELL + 6, 0xffd54f, 0.35));
      this.objs.push(...itemCell(this, x, y, it, { tip: this.tip, footer: '클릭: 이 장비를 남긴다', onClick: () => ((this.itemUid = it.uid), sfx(this, 'select', 0.6), this.render()) }));
    });
    const selItem = items.find((x) => x.uid === this.itemUid);
    add(txt(this, 165, 262, selItem ? `✔ ${itemName(selItem)}` : '아직 고르지 않음', 10, selItem ? COLORS.green : COLORS.dim).setOrigin(0.5));

    // 스킬
    const skills = Object.entries(h.skills).filter(([id, lv]) => SKILL_BY_ID[id] && lv > 0);
    add(panel(this, 475, 170, 290, 220));
    add(txt(this, 475, 70, '스킬 하나', 11, COLORS.gold).setOrigin(0.5));
    skills.slice(0, 8).forEach(([id, lv], i) => {
      const d = SKILL_BY_ID[id];
      const x = 475 - 68 + (i % 2) * 136;
      const y = 98 + Math.floor(i / 2) * 36;
      const aug = h.augments[id]?.length ?? 0;
      const sel = this.skillId === id;
      add(button(this, x, y, 130, 30, `${d.name} Lv.${lv}${aug ? ` +${aug}` : ''}`, () => ((this.skillId = id), sfx(this, 'select', 0.6), this.render()), { size: 8, color: sel ? COLORS.gold : undefined }));
      add(skillIcon(this, x - 52, y, d, 14));
    });
    const selSkill = this.skillId ? SKILL_BY_ID[this.skillId] : null;
    const augs = this.skillId ? (h.augments[this.skillId] ?? []).map((a) => augmentText(a)).join(', ') : '';
    add(txt(this, 475, 262, selSkill ? `✔ ${selSkill.name} Lv.${h.skills[this.skillId!]}${augs ? `\n${augs}` : ''}` : '아직 고르지 않음', 9, selSkill ? COLORS.green : COLORS.dim).setOrigin(0.5, 0).setWordWrapWidth(270).setAlign('center'));

    const ready = (!!selItem || !items.length) && (!!selSkill || !skills.length);
    add(
      button(this, W / 2, H - 22, 240, 26, ready ? '이것을 남기고 연대기에 기록한다' : '장비와 스킬을 하나씩 고르세요', () => {
        if (!ready) return;
        run.victoryPick = {
          itemUid: selItem?.uid,
          skill: this.skillId ? { id: this.skillId, lv: h.skills[this.skillId], augments: (h.augments[this.skillId] ?? []).map((a) => ({ ...a })) } : undefined,
        };
        state.save();
        sfx(this, 'levelup', 0.6);
        fadeTo(this, 'Legacy', { cause: '마왕 토벌 후 은퇴', victory: true }, 600);
      }, { size: 11, color: ready ? COLORS.gold : COLORS.dim, hotkey: 'ENTER' }),
    );
  }
}
