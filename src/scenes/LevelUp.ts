import Phaser from 'phaser';
import { genKey } from '../data/genAssets';
import { hasGen } from '../ui/genArt';
import { skillIcon } from '../ui/genArt';
import { sfx } from '../audio';
import { augmentText, KIND_NAME, SKILL_BY_ID, type Augment, type SkillDef } from '../data/skills';
import { awakenLegacySkill, deriveHero } from '../logic/lineage';
import { Rng, newSeed } from '../logic/rng';
import { addAugment, augmentOptions, equipSkill, equippedOfKind, hasFreeSlot, learnSkill, offerSkills, rollAugment } from '../logic/skills';
import { castSpeedFor, cooldownSpeedFor, evasionFor, maxHpFor, moveSpeedFor, LEVEL_BONUS_ALL, POINTS_PER_LEVEL, STAT_INFO, STAT_KEYS, type StatKey, type Stats } from '../logic/stats';
import { state } from '../state';
import { button, COLORS, H, HOTKEYS, panel, txt, W } from '../ui/ui';

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** 스탯 하나를 올렸을 때 바뀌는 수치 미리보기 */
function preview(k: StatKey, before: Stats, after: Stats): string {
  if (k === 'str') return `최대 HP ${maxHpFor(before)} → ${maxHpFor(after)}`;
  if (k === 'dex') {
    const mv = (s: Stats) => moveSpeedFor(s) / 80 - 1;
    return `이동 +${pct(mv(before))}→+${pct(mv(after))} · 회피 ${(evasionFor(before) * 100).toFixed(1)}→${(evasionFor(after) * 100).toFixed(1)}% · 시전 ${castSpeedFor(before).toFixed(2)}→${castSpeedFor(after).toFixed(2)}배`;
  }
  return `쿨다운 회복 ${cooldownSpeedFor(before).toFixed(2)} → ${cooldownSpeedFor(after).toFixed(2)}배`;
}

/** 레벨업: 스탯 포인트 3개 → 스킬 선택 → (확률) 추가 업그레이드 (GDD 4.1, 4.2) */
export class LevelUpScene extends Phaser.Scene {
  private items: Phaser.GameObjects.GameObject[] = [];
  private alloc: Record<StatKey, number> = { str: 0, dex: 0, int: 0 };
  private rng = new Rng(1);

  constructor() {
    super('LevelUp');
  }

  create(): void {
    this.rng = new Rng(newSeed());
    this.alloc = { str: 0, dex: 0, int: 0 };
    this.items = [];
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6);
    this.showStats();
  }

  private clear(): void {
    this.items.forEach((o) => o.destroy());
    this.items = [];
    this.input.keyboard?.removeAllListeners();
  }

  private get left(): number {
    return POINTS_PER_LEVEL - STAT_KEYS.reduce((s, k) => s + this.alloc[k], 0);
  }

  // ───────── 1. 스탯 포인트 ─────────
  private showStats(): void {
    this.clear();
    const hero = state.run!.hero;
    const cur = deriveHero(hero, state.legacy).stats;
    const B = LEVEL_BONUS_ALL;
    const now: Stats = { str: cur.str + B + this.alloc.str, dex: cur.dex + B + this.alloc.dex, int: cur.int + B + this.alloc.int };
    this.items.push(panel(this, W / 2, H / 2, 520, 270));
    this.items.push(txt(this, W / 2, 62, `레벨 업! Lv.${hero.level}`, 18, COLORS.gold).setOrigin(0.5));
    const dots = '●'.repeat(this.left) + '○'.repeat(POINTS_PER_LEVEL - this.left);
    this.items.push(txt(this, W / 2, 86, `스탯 포인트 ${dots}  (남은 ${this.left})   ·   레벨업 보너스 힘·민첩·지능 +${B}`, 11, COLORS.text).setOrigin(0.5));
    STAT_KEYS.forEach((k, i) => {
      const after = { ...now, [k]: now[k] + 1 };
      const info = STAT_INFO[k];
      const label = `${i + 1}. ${info.name}  ${now[k]} → ${after[k]}   ${this.alloc[k] ? `(+${this.alloc[k]})` : ''}\n${preview(k, now, after)}`;
      this.items.push(button(this, W / 2, 128 + i * 48, 480, 40, label, () => this.addPoint(k), { size: 10, hotkey: HOTKEYS[i] }));
      // 생성 스탯 아이콘 (gen:icon_stat_str/dex/int) 있으면 버튼 왼쪽에
      if (hasGen(this, `icon_stat_${k}`)) this.items.push(this.add.image(W / 2 - 220, 128 + i * 48, genKey(`icon_stat_${k}`)).setDisplaySize(26, 26));
    });
    const any = this.left < POINTS_PER_LEVEL;
    this.items.push(button(this, W / 2 - 70, 284, 120, 22, '되돌리기 (R)', () => this.undo(), { size: 10, hotkey: 'R', disabled: !any }));
    this.items.push(button(this, W / 2 + 70, 284, 120, 22, '스킬 트리 (T)', () => this.openTree(), { size: 10, hotkey: 'T' }));
  }

  private addPoint(k: StatKey): void {
    if (this.left <= 0) return;
    sfx(this, 'select', 0.6);
    this.alloc[k]++;
    if (this.left === 0) {
      // 3개를 다 쓰면 확정하고 스킬 선택으로 (오너)
      const hero = state.run!.hero;
      for (const s of STAT_KEYS) hero.base[s] += this.alloc[s] + LEVEL_BONUS_ALL;
      this.showSkills();
    } else this.showStats();
  }

  private undo(): void {
    this.alloc = { str: 0, dex: 0, int: 0 };
    this.showStats();
  }

  private openTree(): void {
    this.scene.launch('Skills', { overlay: true });
    this.scene.bringToTop('Skills');
  }

  // ───────── 2. 스킬 선택 ─────────
  private showSkills(): void {
    this.clear();
    const hero = state.run!.hero;
    const d = deriveHero(hero, state.legacy);
    const offers = offerSkills(this.rng, hero.skills, hero.equipped, d.stats, 3);
    this.items.push(panel(this, W / 2, H / 2, 580, 270));
    this.items.push(txt(this, W / 2, 62, '스킬을 고르세요', 16, COLORS.gold).setOrigin(0.5));
    this.items.push(button(this, W / 2 + 220, 62, 90, 20, '스킬 트리 (T)', () => this.openTree(), { size: 9, hotkey: 'T' }));
    if (offers.length === 0) {
      this.items.push(txt(this, W / 2, H / 2, '더 배울 스킬이 없다.', 12).setOrigin(0.5));
      this.items.push(button(this, W / 2, 260, 160, 26, '계속', () => this.done(), { hotkey: 'ONE' }));
      return;
    }
    offers.forEach((s, i) => this.skillCard(s, i, offers.length));
  }

  private skillCard(s: SkillDef, i: number, n: number): void {
    const hero = state.run!.hero;
    const lv = hero.skills[s.id] ?? 0;
    const x = W / 2 + (i - (n - 1) / 2) * 184;
    const y = 190;
    const isNew = lv === 0;
    const full = isNew && !hasFreeSlot(hero.equipped, s);
    const family = s.family.map((f) => STAT_INFO[f].name).join('+');
    const tag = isNew ? (s.req ? '★ 새 스킬 (트리 해금)' : '새 스킬') : `강화 Lv.${lv} → ${lv + 1}`;
    const ls = hero.legacySkill;
    const heir = ls && !ls.awakened && ls.id === s.id ? `\n👑 가문 비전 — 배우면 Lv.${ls.lv}${ls.augments?.length ? `·추가 효과 ${ls.augments.length}개` : ''} 이어받음` : '';
    const aug = (hero.augments[s.id] ?? []).map((a) => `+ ${augmentText(a)}`).join('\n');
    const body = `\n\n${s.name}\n[${KIND_NAME[s.kind]} · ${family}]\n\n${s.desc}\n${aug ? `\n${aug}\n` : ''}\n${tag}${heir}${full ? '\n⚠ 칸 가득 — 고르면 교체 필요' : ''}`;
    this.items.push(button(this, x, y, 172, 190, body, () => this.pickSkill(s), { size: 9, hotkey: HOTKEYS[i], color: isNew ? COLORS.text : COLORS.green }));
    this.items.push(skillIcon(this, x, y - 76, s, 20));
    this.items.push(txt(this, x - 80, y - 90, String(i + 1), 9, COLORS.dim));
  }

  private pickSkill(s: SkillDef): void {
    sfx(this, 'select');
    const hero = state.run!.hero;
    const isNew = !hero.skills[s.id];
    hero.skills = learnSkill(hero.skills, s.id);
    hero.lastSkill = s.id;
    awakenLegacySkill(hero); // 가문 비전 스킬이면 레벨·추가 효과 이어받음 (오너 2026-12-13)
    if (isNew && s.kind !== 'passive') {
      if (hasFreeSlot(hero.equipped, s)) hero.equipped = equipSkill(hero.equipped, s.id);
      else return this.showReplace(s);
    }
    this.maybeAugment(s);
  }

  /** 칸이 가득 찼을 때만 묻는다 (GDD 4.2) */
  private showReplace(s: SkillDef): void {
    this.clear();
    const hero = state.run!.hero;
    const same = equippedOfKind(hero.equipped, s.kind);
    this.items.push(panel(this, W / 2, H / 2, 460, 250));
    this.items.push(txt(this, W / 2, 74, `${KIND_NAME[s.kind]} 칸이 가득 찼습니다`, 14, COLORS.gold).setOrigin(0.5));
    this.items.push(txt(this, W / 2, 96, `[${s.name}]을(를) 어느 스킬 대신 장착할까요?`, 11).setOrigin(0.5));
    same.forEach((id, i) => {
      const d = SKILL_BY_ID[id];
      this.items.push(button(this, W / 2, 132 + i * 32, 380, 26, `${i + 1}. ${d.name} (Lv.${hero.skills[id]}) 해제하고 장착`, () => {
        hero.equipped = equipSkill(hero.equipped, s.id, id);
        this.maybeAugment(s);
      }, { size: 11, hotkey: HOTKEYS[i] }));
    });
    const k = same.length;
    this.items.push(button(this, W / 2, 132 + k * 32 + 8, 380, 26, `${k + 1}. 보관 (장착하지 않음 — 나중에 [스킬]에서 장착 가능)`, () => this.maybeAugment(s), { size: 10, hotkey: HOTKEYS[k] }));
  }

  // ───────── 3. 추가 업그레이드 (확률) ─────────
  private maybeAugment(s: SkillDef): void {
    const run = state.run!;
    run.augmentSince = (run.augmentSince ?? 0) + 1;
    const cur = run.hero.augments[s.id] ?? [];
    const opts = augmentOptions(this.rng, s, cur);
    if (!opts.length || !rollAugment(this.rng, run.augmentSince)) return this.done();
    run.augmentSince = 0;
    this.clear();
    this.items.push(panel(this, W / 2, H / 2, 500, 230));
    this.items.push(txt(this, W / 2, 84, '✦ 추가 업그레이드!', 18, '#ffcc80').setOrigin(0.5));
    this.items.push(txt(this, W / 2, 108, `[${s.name}]에 효과를 하나 더합니다`, 11).setOrigin(0.5));
    opts.forEach((a: Augment, i) => {
      this.items.push(button(this, W / 2, 148 + i * 36, 420, 30, `${i + 1}. ${augmentText(a)}`, () => {
        sfx(this, 'levelup', 0.6);
        run.hero.augments[s.id] = addAugment(cur, a);
        this.done();
      }, { size: 11, hotkey: HOTKEYS[i], color: '#ffcc80' }));
    });
  }

  private done(): void {
    this.clear();
    state.save();
    const battle = this.scene.get('Battle');
    this.scene.stop('Skills');
    this.scene.stop();
    battle.events.emit('levelup-done');
  }
}
