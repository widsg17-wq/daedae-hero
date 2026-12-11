import Phaser from 'phaser';
import { sfx } from '../audio';
import { SKILL_BY_ID, type SkillDef } from '../data/skills';
import { deriveHero } from '../logic/lineage';
import { Rng, newSeed } from '../logic/rng';
import { learnSkill, offerSkills } from '../logic/skills';
import { STAT_INFO, STAT_KEYS, type StatKey } from '../logic/stats';
import { state } from '../state';
import { button, COLORS, H, HOTKEYS, panel, txt, W } from '../ui/ui';

/** 레벨업: ① 스탯 1개 → ② 스킬 3지선다 (GDD 4.1, 4.2) */
export class LevelUpScene extends Phaser.Scene {
  private items: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('LevelUp');
  }

  create(): void {
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6);
    this.showStats();
  }

  private clear(): void {
    this.items.forEach((o) => o.destroy());
    this.items = [];
    this.input.keyboard?.removeAllListeners();
  }

  private showStats(): void {
    this.clear();
    const hero = state.run!.hero;
    const d = deriveHero(hero, state.legacy);
    this.items.push(panel(this, W / 2, H / 2, 420, 250));
    this.items.push(txt(this, W / 2, 70, `레벨 업! Lv.${hero.level}`, 18, COLORS.gold).setOrigin(0.5));
    this.items.push(txt(this, W / 2, 94, '올릴 능력치를 하나 고르세요', 11, COLORS.dim).setOrigin(0.5));
    STAT_KEYS.forEach((k, i) => {
      const info = STAT_INFO[k];
      const label = `${i + 1}. ${info.name}  ${d.stats[k]} → ${d.stats[k] + 1}\n${info.desc}`;
      this.items.push(button(this, W / 2, 128 + i * 38, 360, 32, label, () => this.pickStat(k), { size: 10, hotkey: HOTKEYS[i] }));
    });
  }

  private pickStat(k: StatKey): void {
    sfx(this, 'select');
    state.run!.hero.base[k] += 1;
    this.showSkills();
  }

  private showSkills(): void {
    this.clear();
    const hero = state.run!.hero;
    const d = deriveHero(hero, state.legacy);
    const offers = offerSkills(new Rng(newSeed()), hero.skills, d.stats, 3);
    this.items.push(panel(this, W / 2, H / 2, 560, 230));
    this.items.push(txt(this, W / 2, 80, '스킬을 하나 배우세요', 16, COLORS.gold).setOrigin(0.5));
    if (offers.length === 0) {
      this.items.push(txt(this, W / 2, H / 2, '더 배울 스킬이 없다. 체력을 회복한다.', 12).setOrigin(0.5));
      this.items.push(button(this, W / 2, 250, 160, 26, '계속', () => this.done(), { hotkey: 'ONE' }));
      return;
    }
    offers.forEach((s, i) => this.skillCard(s, i, offers.length));
  }

  private skillCard(s: SkillDef, i: number, n: number): void {
    const hero = state.run!.hero;
    const lv = hero.skills[s.id] ?? 0;
    const x = W / 2 + (i - (n - 1) / 2) * 180;
    const y = 190;
    const isNew = lv === 0;
    const tag = isNew ? (s.req ? '★ 새 스킬 (상위)' : '새 스킬') : `강화 Lv.${lv} → ${lv + 1}`;
    const body = `\n\n${s.name}\n[${STAT_INFO[s.stat].name}]\n\n${s.desc}\n\n${tag}`;
    const b = button(this, x, y, 168, 150, body, () => {
      sfx(this, 'select');
      hero.skills = learnSkill(hero.skills, s.id);
      this.done();
    }, { size: 10, hotkey: HOTKEYS[i], color: isNew ? COLORS.text : COLORS.green });
    this.items.push(b);
    this.items.push(this.add.image(x, y - 50, 'dungeon', SKILL_BY_ID[s.id].icon).setScale(1.2));
    this.items.push(txt(this, x - 78, y - 70, String(i + 1), 9, COLORS.dim));
  }

  private done(): void {
    this.clear();
    state.save();
    const battle = this.scene.get('Battle');
    this.scene.stop();
    battle.events.emit('levelup-done');
  }
}
