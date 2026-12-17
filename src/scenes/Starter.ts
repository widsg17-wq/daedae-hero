import Phaser from 'phaser';
import { skillIcon } from '../ui/genArt';
import { awakenLegacySkill } from '../logic/lineage';
import { sfx } from '../audio';
import { KIND_NAME, SKILLS } from '../data/skills';
import { STAT_INFO } from '../logic/stats';
import { state } from '../state';
import { button, COLORS, fadeTo, H, HOTKEYS, txt, W } from '../ui/ui';

/** 판 시작: 시작 스킬 3지선다 (힘·민첩·지능 대표 스킬, GDD 4.2) */
export class StarterScene extends Phaser.Scene {
  constructor() {
    super('Starter');
  }

  create(): void {
    const run = state.run;
    if (!run) return void this.scene.start('Title');
    this.cameras.main.fadeIn(300);
    this.add.rectangle(W / 2, H / 2, W, H, 0x150f1d);
    txt(this, W / 2, 50, `${run.hero.name}, 어떤 기술로 싸울 것인가?`, 16, COLORS.gold).setOrigin(0.5);
    txt(this, W / 2, 74, '시작 스킬을 하나 고르세요. 다른 계열 스킬도 레벨업에서 배울 수 있습니다.', 10, COLORS.dim).setOrigin(0.5);
    const starters = SKILLS.filter((s) => s.starter);
    let picked = false;
    starters.forEach((s, i) => {
      const x = W / 2 + (i - (starters.length - 1) / 2) * 190;
      const body = `\n\n${s.name}\n[${KIND_NAME[s.kind]} · ${STAT_INFO[s.stat].name}]\n\n${s.desc}`;
      button(this, x, 190, 176, 170, body, () => {
        if (picked) return;
        picked = true;
        sfx(this, 'levelup', 0.6);
        run.hero.skills = { ...run.hero.skills, [s.id]: Math.max(1, run.hero.skills[s.id] ?? 0) };
        awakenLegacySkill(run.hero); // 가문 비전 스킬이면 레벨·추가 효과 이어받음
        run.hero.equipped = [s.id];
        run.hero.lastSkill = s.id;
        run.starterChosen = true;
        state.save();
        fadeTo(this, 'Map');
      }, { size: 10, hotkey: HOTKEYS[i] });
      skillIcon(this, x, 126, s, 26);
      const ls = run.hero.legacySkill;
      if (ls && ls.id === s.id) txt(this, x, 284, `👑 가문 비전 Lv.${ls.lv} 이어받음`, 9, COLORS.gold).setOrigin(0.5);
    });
  }
}
