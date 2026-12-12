import Phaser from 'phaser';
import { SKILL_BY_ID } from '../data/skills';
import type { Derived, Run } from '../logic/lineage';
import { xpForNextLevel } from '../logic/stats';
import { state } from '../state';
import { COLORS, txt, W } from './ui';
import { drawTraitBar } from './traitBar';

export interface Hud {
  update(run: Run, d: Derived, extra?: string): void;
  container: Phaser.GameObjects.Container;
}

/** 상단 HUD: 이름·레벨, HP바, 경험치바, 금화/영혼, 스킬 아이콘 */
export function drawHud(scene: Phaser.Scene, run: Run, d: Derived): Hud {
  const c = scene.add.container(0, 0).setScrollFactor(0).setDepth(1000);
  c.add(scene.add.rectangle(W / 2, 16, W, 32, 0x000000, 0.55));
  const name = txt(scene, 8, 4, '', 10).setOrigin(0, 0);
  const hpBg = scene.add.rectangle(8, 22, 140, 6, 0x3b1f2b).setOrigin(0, 0.5);
  const hp = scene.add.rectangle(8, 22, 140, 6, 0xff5370).setOrigin(0, 0.5);
  const hpTxt = txt(scene, 152, 22, '', 8).setOrigin(0, 0.5);
  const xpBg = scene.add.rectangle(0, 31, W, 2, 0x1a2b3a).setOrigin(0, 0.5);
  const xp = scene.add.rectangle(0, 31, 0, 2, 0x4fc3f7).setOrigin(0, 0.5);
  const res = txt(scene, W - 8, 4, '', 10, COLORS.gold).setOrigin(1, 0);
  const extraTxt = txt(scene, W / 2, 8, '', 12).setOrigin(0.5, 0);
  const skills = scene.add.container(W - 8, 22);
  c.add([name, hpBg, hp, hpTxt, xpBg, xp, res, extraTxt, skills]);

  let lastSkillKey = '';
  const update = (r: Run, dd: Derived, extra = '') => {
    const h = r.hero;
    name.setText(`${h.name} (${h.generation}대) Lv.${h.level}`);
    hp.width = 140 * Phaser.Math.Clamp(h.hp / dd.maxHp, 0, 1);
    hpTxt.setText(`${Math.ceil(h.hp)}/${dd.maxHp}`);
    xp.width = W * Phaser.Math.Clamp(h.xp / xpForNextLevel(h.level), 0, 1);
    res.setText(`금화 ${r.gold}   영혼 ${r.soulsThisRun} (보유 ${state.legacy.souls})`);
    extraTxt.setText(extra);
    const shown = Object.entries(h.skills).filter(([id]) => h.equipped.includes(id) || SKILL_BY_ID[id]?.kind === 'passive');
    const key = JSON.stringify(shown);
    if (key !== lastSkillKey) {
      lastSkillKey = key;
      skills.removeAll(true);
      shown.forEach(([id, lv], i) => {
        const def = SKILL_BY_ID[id];
        if (!def) return;
        const x = -i * 18 - 8;
        skills.add(scene.add.rectangle(x, 2, 16, 12, 0x241c31).setStrokeStyle(1, 0x6b5a8a));
        skills.add(scene.add.image(x, 2, 'dungeon', def.icon).setDisplaySize(8, 10));
        skills.add(txt(scene, x + 6, 8, String(lv), 7, COLORS.gold).setOrigin(1, 1));
      });
    }
  };
  drawTraitBar(scene, state.legacy, 40);
  update(run, d);
  return { update, container: c };
}
