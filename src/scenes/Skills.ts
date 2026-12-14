import Phaser from 'phaser';
import { hasGen, skillIcon } from '../ui/genArt';
import { genKey } from '../data/genAssets';
import { sfx } from '../audio';
import { augmentText, KIND_NAME, KIND_POWER, SKILLS, SLOTS, type SkillDef, type SkillKind } from '../data/skills';
import { deriveHero, legacySkillState, type Derived } from '../logic/lineage';
import { augmentDamageMult, equipSkill, equippedOfKind, meetsReq, reqText, unequipSkill } from '../logic/skills';
import { skillDamage, STAT_INFO } from '../logic/stats';
import { state } from '../state';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

type Mode = 'manage' | 'view';

/**
 * 스킬 트리 (GDD 4.2) — 언제든 열람 가능.
 * - 지도: 장착/해제 가능 (manage)
 * - 전투·레벨업 중: 보기 전용 (view), 전투는 일시정지
 * 오른쪽에 선택한 스킬의 자세한 정보(스탯 영향, 쿨다운, 시전 시간, 추가 효과, 해금 조건).
 */
export class SkillsScene extends Phaser.Scene {
  private overlay = false;
  private mode: Mode = 'manage';
  private objs: Phaser.GameObjects.GameObject[] = [];
  private detailObjs: Phaser.GameObjects.GameObject[] = [];
  private selected: string | null = null;

  constructor() {
    super('Skills');
  }

  init(data: { overlay?: boolean; mode?: Mode }): void {
    this.overlay = !!data.overlay;
    this.mode = data.mode ?? (this.overlay ? 'view' : 'manage');
    this.objs = [];
    this.detailObjs = [];
  }

  create(): void {
    this.add.rectangle(W / 2, H / 2, W, H, 0x0d0a12, this.overlay ? 0.95 : 1);
    const run = state.run;
    this.selected = run ? (run.hero.equipped[0] ?? Object.keys(run.hero.skills)[0] ?? SKILLS[0].id) : SKILLS[0].id;
    this.render();
    for (const k of ['ESC', 'K', 'TAB']) this.input.keyboard?.on(`keydown-${k}`, () => this.close());
  }

  private close(): void {
    state.save();
    this.events.emit('closed');
    if (this.overlay) this.scene.stop();
    else fadeTo(this, 'Map', undefined, 150);
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    const run = state.run;
    if (!run) return;
    const hero = run.hero;
    const d = deriveHero(hero, state.legacy);
    const slots = (Object.keys(SLOTS) as (keyof typeof SLOTS)[]).map((k) => `${KIND_NAME[k]} ${equippedOfKind(hero.equipped, k).length}/${SLOTS[k]}`).join(' · ');
    this.objs.push(txt(this, 236, 12, '스킬 트리', 14, COLORS.gold).setOrigin(0.5));
    const help = this.mode === 'manage' ? '클릭: 장착/해제 · 마우스를 올리면 오른쪽에 상세' : '보기 전용 (장착 변경은 지도 화면에서) · 마우스를 올리면 상세';
    this.objs.push(txt(this, 236, 30, `${slots}`, 8, COLORS.dim).setOrigin(0.5));
    this.objs.push(txt(this, 236, 42, help, 8, COLORS.dim).setOrigin(0.5));

    // 지도처럼 왼쪽(시작 스킬)에서 오른쪽으로 갈수록 넓어지는 트리 (오너)
    const lay = skillTreeLayout(SKILLS);
    const g = this.add.graphics();
    this.objs.push(g);
    const colX = (c: number) => 58 + c * Math.min(118, 400 / Math.max(1, lay.depth));
    const top = 64, bottom = H - 34;
    const pos: Record<string, { x: number; y: number }> = {};
    lay.columns.forEach((col, c) => col.forEach((id, i) => (pos[id] = { x: colX(c), y: top + ((bottom - top) * (i + 0.5)) / col.length })));
    for (const sk of SKILLS)
      for (const [pid, lv] of Object.entries(sk.req?.skills ?? {})) {
        const a = pos[pid], b = pos[sk.id];
        if (!a || !b) continue;
        const met = (hero.skills[pid] ?? 0) >= lv;
        g.lineStyle(1.5, met ? 0xffd54f : 0x4a3f5c, 1);
        const mx = (a.x + b.x) / 2;
        g.beginPath();
        g.moveTo(a.x + 50, a.y);
        g.lineTo(mx, a.y);
        g.lineTo(mx, b.y);
        g.lineTo(b.x - 50, b.y);
        g.strokePath();
        this.objs.push(txt(this, mx, (a.y + b.y) / 2, `Lv${lv}`, 7, met ? COLORS.gold : COLORS.dim).setOrigin(0.5).setStroke('#0d0a12', 3));
      }
    for (const [cname, c] of [['시작', 0], ['', 1]] as const) if (cname && lay.columns[c]) this.objs.push(txt(this, colX(c), 54, cname, 8, COLORS.dim).setOrigin(0.5));
    for (const sk of SKILLS) if (pos[sk.id]) this.node(sk, pos[sk.id].x, pos[sk.id].y, 100, d);
    this.objs.push(button(this, 236, H - 14, 150, 18, this.overlay ? '닫기 (ESC / TAB)' : '닫기 (ESC)', () => this.close(), { size: 9 }));
    this.renderDetail(d);
  }

  private node(s: SkillDef, x: number, y: number, w: number, d: Derived): void {
    const fam = s.family.map((f) => STAT_INFO[f].name).join('+');
    const hero = state.run!.hero;
    const lv = hero.skills[s.id] ?? 0;
    const owned = lv > 0;
    const equipped = s.kind === 'passive' ? owned : hero.equipped.includes(s.id);
    const unlockable = meetsReq(s, hero.skills, d.stats);
    const color = equipped ? COLORS.green : owned ? COLORS.text : unlockable ? '#c5b8e0' : COLORS.dim;
    // 잠김 표시: 생성 자물쇠 그림(gen:icon_lock) 있으면 그림, 없으면 🔒 글자
    const lockImg = !owned && !unlockable && hasGen(this, 'icon_lock');
    const label = owned ? `${s.name} Lv.${lv}` : `${s.name}${unlockable || lockImg ? '' : ' 🔒'}`;
    // 가문 비전 스킬 (오너 2026-12-13): 배우면 레벨·추가 효과를 이어받는다
    const ls = hero.legacySkill;
    const heir = ls && !ls.awakened && ls.id === s.id;
    const awakened = legacySkillState(hero, s.id) === 'awakened'; // 이어받은 비전 (T083)
    const sub = `${fam} · ${heir ? `👑 비전 Lv.${ls.lv} — 배우면 이어받음` : `${awakened ? '👑 비전 · ' : ''}${owned ? (equipped ? (s.kind === 'passive' ? '적용 중' : '장착') : '보관') : unlockable ? '등장 가능' : '잠김'}`}`;
    const sel = this.selected === s.id;
    const bg = panel(this, x, y, w, 30, equipped ? 0x1f3324 : 0x1c1626).setAlpha(owned || unlockable ? 1 : 0.6);
    if (sel) bg.setStrokeStyle(2, 0xffe082);
    else if (heir || awakened) bg.setStrokeStyle(1, 0xffd54f);
    const t1 = txt(this, x - w / 2 + 20, y - 7, label, 8, color).setOrigin(0, 0.5);
    const t2 = txt(this, x - w / 2 + 20, y + 7, sub, 7, COLORS.dim).setOrigin(0, 0.5);
    const icon = skillIcon(this, x - w / 2 + 10, y, s, 14).setAlpha(owned ? 1 : 0.5);
    this.objs.push(bg, t1, t2, icon);
    if (lockImg) this.objs.push(this.add.image(t1.x + t1.width + 6, y - 7, genKey('icon_lock')).setDisplaySize(8, 8));
    // 오른쪽 위: 스킬 종류 아이콘(액션/주문/패시브), 추가 효과가 있으면 별 아이콘
    const kk = kindIconKey(s.kind);
    if (hasGen(this, kk)) this.objs.push(this.add.image(x + w / 2 - 7, y - 8, genKey(kk)).setDisplaySize(9, 9).setAlpha(owned || unlockable ? 1 : 0.5));
    if ((hero.augments[s.id] ?? []).length && hasGen(this, 'icon_augment')) this.objs.push(this.add.image(x + w / 2 - 7, y + 7, genKey('icon_augment')).setDisplaySize(9, 9));
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => {
      if (this.selected === s.id) return;
      this.selected = s.id;
      this.render();
    });
    bg.on('pointerup', () => {
      if (this.mode !== 'manage' || !owned || s.kind === 'passive') return;
      const before = hero.equipped;
      hero.equipped = equipped ? unequipSkill(hero.equipped, s.id) : equipSkill(hero.equipped, s.id);
      if (hero.equipped !== before) sfx(this, 'select', 0.6);
      this.render();
    });
  }

  /** 오른쪽 상세 패널 */
  private renderDetail(d: Derived): void {
    this.detailObjs.forEach((o) => o.destroy());
    this.detailObjs = [];
    const s = SKILLS.find((x) => x.id === this.selected);
    if (!s) return;
    const hero = state.run!.hero;
    const lv = hero.skills[s.id] ?? 0;
    const x0 = 474;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.detailObjs.push(o), o);
    add(panel(this, x0 + 78, H / 2 - 6, 160, H - 24));
    add(skillIcon(this, x0 + 10, 22, s, 16));
    add(txt(this, x0 + 22, 22, s.name, 11, COLORS.gold).setOrigin(0, 0.5));
    const kk = kindIconKey(s.kind);
    if (hasGen(this, kk)) add(this.add.image(x0 + 148, 22, genKey(kk)).setDisplaySize(12, 12));
    const lines: string[] = [];
    lines.push(`${KIND_NAME[s.kind]} · ${lv ? `Lv.${lv}/${s.maxLevel}` : `최대 Lv.${s.maxLevel}`}`);
    const ls = hero.legacySkill;
    if (ls && !ls.awakened && ls.id === s.id) {
      lines.push(`👑 가문 비전: 배우면 Lv.${ls.lv}${ls.augments?.length ? ` + 추가 효과 ${ls.augments.length}개` : ''}를 이어받는다. 못 배우고 죽으면 사라진다.`);
    } else if (ls && ls.awakened && ls.id === s.id) {
      lines.push(`👑 가문 비전: 선대에게서 Lv.${ls.lv}${ls.augments?.length ? ` + 추가 효과 ${ls.augments.length}개` : ''}를 이어받았다.`);
    }
    lines.push('');
    lines.push(s.desc);
    if (s.kind !== 'passive') {
      const useLv = Math.max(1, lv);
      const dmg = skillDamage(s.base * KIND_POWER[s.kind], d.stats[s.stat] + d.atk, s.scaling, useLv) * d.damageMult * augmentDamageMult(hero.augments[s.id], d.stats);
      lines.push('');
      lines.push(`■ 피해: ${STAT_INFO[s.stat].name} 비례`);
      lines.push(`  ${STAT_INFO[s.stat].name} 1당 +${(s.scaling * 100).toFixed(1)}%`);
      lines.push(`  현재 약 ${Math.round(dmg)} (Lv.${useLv})`);
      lines.push(`  레벨당 +35%`);
      lines.push(`■ 쿨다운: ${s.cooldown.toFixed(1)}초 → ${(s.cooldown / d.cdSpeed).toFixed(2)}초`);
      lines.push(`  (지능 쿨다운 회복 ${d.cdSpeed.toFixed(2)}배)`);
      if (s.kind === 'body') {
        lines.push(`■ 동작 시간: ${s.castTime.toFixed(2)}초 → ${(s.castTime / d.castSpeed).toFixed(2)}초`);
        lines.push(`  (민첩 시전 속도 ${d.castSpeed.toFixed(2)}배)`);
        lines.push(`  액션 스킬은 하나씩 순서대로 나감`);
      } else if (s.kind === 'spell') {
        lines.push(`■ 캐스팅: ${s.castTime.toFixed(2)}초 → ${(s.castTime / d.castSpeed).toFixed(2)}초`);
        lines.push(`  (민첩 시전 속도 ${d.castSpeed.toFixed(2)}배)`);
      } else lines.push('■ 시전 동작 없음 (주기적으로 발동)');
      for (const sec of s.secondary ?? []) {
        const n = STAT_INFO[sec.stat].name;
        if (sec.effect === 'range') lines.push(`■ 보조: ${n} 1당 범위 +${(sec.per * 100).toFixed(1)}% (현재 +${Math.round(d.stats[sec.stat] * sec.per * 100)}%)`);
        if (sec.effect === 'doubleCast') lines.push(`■ 보조: ${n} 1당 두 번 시전 +${(sec.per * 100).toFixed(1)}% (현재 ${Math.round(Math.min(sec.max ?? 1, d.stats[sec.stat] * sec.per) * 100)}%)`);
      }
    }
    const aug = hero.augments[s.id] ?? [];
    if (aug.length) {
      lines.push('');
      lines.push('■ 추가 효과');
      aug.forEach((a) => lines.push(`  ${augmentText(a)}`));
    }
    lines.push('');
    if (s.req) lines.push(`■ 해금 조건: ${reqText(s)}`);
    const opens = SKILLS.filter((o) => o.req?.skills && s.id in o.req.skills).map((o) => `${o.name}(${reqText(o)})`);
    if (opens.length) lines.push(`■ 다음 스킬: ${opens.join(', ')}`);
    add(txt(this, x0, 38, lines.join('\n'), 8, COLORS.text).setOrigin(0, 0).setWordWrapWidth(150).setAlign('left').setLineSpacing(2));
  }
}

/** 스킬 종류 → 생성 아이콘 id (gen:icon_kind_action/spell/passive) */
export const kindIconKey = (k: SkillKind): string => `icon_kind_${k === 'body' ? 'action' : k}`;

/**
 * 스킬 트리 배치: 선행 스킬 깊이로 열을 나누고(왼→오), 열 안에서는 부모 위치 평균 순으로 정렬.
 * 스탯 조건만 있는 스킬은 같은 계열 시작 스킬 뒤에 붙는다.
 */
export function skillTreeLayout(skills: SkillDef[]): { columns: string[][]; depth: number } {
  const by = Object.fromEntries(skills.map((s) => [s.id, s]));
  const famOrder = { str: 0, dex: 1, int: 2 } as const;
  const memo: Record<string, number> = {};
  const parents = (s: SkillDef) => Object.keys(s.req?.skills ?? {}).filter((k) => by[k]);
  const depth = (s: SkillDef): number => {
    if (s.id in memo) return memo[s.id];
    memo[s.id] = 0;
    const ps = parents(s);
    const d = ps.length ? Math.max(...ps.map((p) => depth(by[p]) + 1)) : s.req?.stats ? 1 : 0;
    return (memo[s.id] = d);
  };
  const columns: string[][] = [];
  for (const s of skills) (columns[depth(s)] ??= []).push(s.id);
  for (let c = 0; c < columns.length; c++) columns[c] ??= [];
  const rank: Record<string, number> = {};
  columns.forEach((col, c) => {
    const key = (id: string) => {
      const s = by[id];
      const ps = parents(s);
      if (c === 0 || !ps.length) return famOrder[s.family[0]] * 100 + (c === 0 ? 0 : 50);
      return ps.reduce((a, p) => a + (rank[p] ?? 0), 0) / ps.length;
    };
    col.sort((a, b) => key(a) - key(b));
    // 다음 열 정렬 기준: 이 열 안 상대 위치(0~300)
    col.forEach((id, i) => (rank[id] = ((i + 0.5) / col.length) * 300));
  });
  return { columns, depth: columns.length - 1 };
}
