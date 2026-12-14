import Phaser from 'phaser';
import { sfx } from '../audio';
import { legacySkillState } from '../logic/lineage';
import { hasGen, skillIcon } from '../ui/genArt';
import { genKey } from '../data/genAssets';
import { BOSS_ART } from '../data/bosses';
import { ROOM_INFO } from '../logic/map';
import { SKILL_BY_ID } from '../data/skills';
import { drawHud, type Hud } from '../ui/hud';
import { button, COLORS, H, txt, W } from '../ui/ui';
import type { BattleScene } from './Battle';

/** 전투 위에 겹쳐 그리는 HUD (카메라 줌 영향 없음) */
export class BattleUIScene extends Phaser.Scene {
  private hud!: Hud;
  private bossBar?: { bg: Phaser.GameObjects.Rectangle; fg: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text };
  private banner!: Phaser.GameObjects.Text;
  private bar!: Phaser.GameObjects.Container;
  private barKey = '';
  private slots: Record<string, { cover: Phaser.GameObjects.Rectangle; edge: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text; wait: Phaser.GameObjects.Text }> = {};

  constructor() {
    super('BattleUI');
  }

  create(): void {
    const b = this.scene.get('Battle') as BattleScene;
    this.hud = drawHud(this, b.run, b.d);
    const info = ROOM_INFO[b.kind];
    const art = b.kind === 'boss' && b.boss ? BOSS_ART[b.boss.def.id] : undefined;
    if (art && hasGen(this, art)) this.bossIntro(art, b.boss!.def.name);
    else {
      const label = txt(this, W / 2, H / 2 - 40, `${info.name}!`, 20, `#${info.color.toString(16).padStart(6, '0')}`).setOrigin(0.5).setStroke('#000', 4);
      this.tweens.add({ targets: label, alpha: 0, y: H / 2 - 60, delay: 700, duration: 500 });
    }
    if (b.kind === 'boss' && b.boss) {
      const bg = this.add.rectangle(W / 2, H - 22, 300, 8, 0x3b1f2b).setStrokeStyle(1, 0x000000);
      const fg = this.add.rectangle(W / 2 - 150, H - 22, 300, 8, 0xff1744).setOrigin(0, 0.5);
      const name = txt(this, W / 2, H - 36, b.boss.def.name, 11, COLORS.red).setOrigin(0.5).setStroke('#000', 3);
      this.bossBar = { bg, fg, name };
    }
    this.bar = this.add.container(8, H - 46);
    this.barKey = '';
    this.slots = {};
    button(this, W - 52, 46, 92, 18, '스킬 트리 (TAB)', () => b.openSkillTree(), { size: 8 });
    button(this, W - 52, 67, 92, 18, '일시정지 (ESC)', () => b.openPause(), { size: 8 });
    this.banner = txt(this, W / 2, H / 2 - 30, '', 22, COLORS.gold).setOrigin(0.5).setAlign('center').setStroke('#000', 5).setVisible(false);
    // 레벨업 뒤 카운트다운 (오너 2026-12-14)
    b.events.on('wave', (n: number) => {
      if (n <= 1) return;
      const t = txt(this, W / 2, 92, `웨이브 ${n}`, 16, COLORS.gold).setOrigin(0.5).setStroke('#000', 5).setScale(0.6);
      this.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.Out' });
      this.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 400, onComplete: () => t.destroy() });
    });
    b.events.on('countdown', (n: number) => {
      for (let i = 0; i < n; i++) {
        this.time.delayedCall(i * 1000, () => {
          const t = txt(this, W / 2, H / 2 - 20, String(n - i), 40, COLORS.gold).setOrigin(0.5).setStroke('#000', 6).setScale(1.6);
          sfx(this, 'select', 0.5, 1 + i * 0.2);
          this.tweens.add({ targets: t, scale: 1, alpha: 0, duration: 900, onComplete: () => t.destroy() });
        });
      }
    });
    b.events.on('room-cleared', () => {
      this.banner.setText(`${b.kind === 'boss' ? '보스 격파!' : '방 클리어!'}${b.battleGold > 0 ? `\n금화 +${b.battleGold}` : ''}`).setVisible(true).setScale(0.5);
      if (b.battleGold > 0) sfx(this, 'coins', 0.5);
      this.tweens.add({ targets: this.banner, scale: 1, duration: 250, ease: 'Back.Out' });
    });
  }

  /** 보스 등장 소개 컷 (생성 그림 gen:boss_*): 어두운 띠 위로 보스 그림이 밀려 들어오고 이름 표시, 1.8초 뒤 사라짐. 전투는 멈추지 않음 */
  private bossIntro(art: string, name: string): void {
    const cy = H / 2 - 30;
    const band = this.add.rectangle(W / 2, cy, W, 92, 0x000000, 0.7).setStrokeStyle(1, 0xb23a48);
    const pic = this.add.image(W + 60, cy, genKey(art)).setDisplaySize(84, 84);
    const title = txt(this, W / 2 - 40, cy - 12, name, 22, COLORS.red).setOrigin(0.5).setStroke('#000', 5).setAlpha(0);
    const sub = txt(this, W / 2 - 40, cy + 16, '보스 등장!', 11, COLORS.gold).setOrigin(0.5).setStroke('#000', 3).setAlpha(0);
    band.setScale(1, 0);
    this.tweens.add({ targets: band, scaleY: 1, duration: 180, ease: 'Quad.Out' });
    this.tweens.add({ targets: pic, x: W / 2 + 110, duration: 320, ease: 'Back.Out', delay: 80 });
    this.tweens.add({ targets: [title, sub], alpha: 1, duration: 250, delay: 200 });
    this.tweens.add({ targets: [band, pic, title, sub], alpha: 0, delay: 1800, duration: 400, onComplete: () => [band, pic, title, sub].forEach((o) => o.destroy()) });
  }

  update(): void {
    const b = this.scene.get('Battle') as BattleScene;
    if (!b || !b.run) return;
    const extra = b.kind === 'boss' ? '' : b.hunt ? `남은 적 ${b.aliveEnemies()}` : `${b.wave >= 0 ? `웨이브 ${b.wave + 1} · ` : ''}${Math.max(0, Math.ceil(b.timeLeft))}초`;
    // 전투 중 금화는 쌓이는 걸 보여 주지 않고 끝난 뒤 획득량을 보여 준다 (오너 2026-12-14)
    this.hud.update(b.run, b.d, b.cleared ? '' : extra, { shield: b.shieldNow(), gold: Math.max(0, b.run.gold - b.battleGold) });
    this.updateSkillBar(b);
    if (this.bossBar) {
      const boss = b.boss;
      const ratio = boss ? Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1) : 0;
      this.bossBar.fg.width = 300 * ratio;
      if (!boss) [this.bossBar.bg, this.bossBar.fg, this.bossBar.name].forEach((o) => o.setVisible(false));
    }
  }

  /**
   * 장착 스킬 상태창 (오너): 액션/자동 시전 스킬의 쿨다운을 아이콘 위 어두운 덮개 + 남은 초로 표시.
   * 액션 스킬이 큐에서 밀리면 주황 테두리 + '밀림 n초', 동작 중이면 금색 테두리.
   * 자동 시전 스킬은 캐스팅 중이면 하늘색 테두리 + '시전'.
   */
  private updateSkillBar(b: BattleScene): void {
    const active = b.equippedDefs().map((d) => d.id);
    const body = active.filter((id) => SKILL_BY_ID[id]?.kind === 'body');
    const spell = active.filter((id) => SKILL_BY_ID[id]?.kind === 'spell');
    const passive = Object.keys(b.run.hero.skills).filter((id) => SKILL_BY_ID[id]?.kind === 'passive');
    const lvKey = [...active, ...passive].map((id) => b.skillLv(id)).join(',');
    const key = body.join(',') + '|' + spell.join(',') + '|' + passive.join(',') + '|' + lvKey;
    // 오너: 더 크게 (20 → 30)
    const S = 30;
    if (key !== this.barKey) {
      this.barKey = key;
      this.bar.removeAll(true);
      this.slots = {};
      const row = (ids: string[], y: number, name: string) => {
        if (!ids.length) return;
        this.bar.add(this.add.rectangle(-4, y - S / 2 - 8, 58 + ids.length * (S + 5), S + 16, 0x000000, 0.5).setOrigin(0, 0));
        this.bar.add(txt(this, 0, y, name, 9, COLORS.dim).setOrigin(0, 0.5));
        ids.forEach((id, i) => {
          const def = SKILL_BY_ID[id];
          const x = 66 + i * (S + 5);
          // 이어받은 가문 비전: 바깥 금테 (T083) — 글자는 Lv·쿨다운과 겹쳐 빼고 스킬 트리에 👑로 표시
          const heir = legacySkillState(b.run.hero, id) === 'awakened';
          if (heir) this.bar.add(this.add.rectangle(x, y, S + 4, S + 4, 0xffd54f));
          this.bar.add(this.add.rectangle(x, y, S, S, 0x241c31));
          this.bar.add(skillIcon(this, x, y, def, 24));
          const cover = this.add.rectangle(x - S / 2, y + S / 2, S, 0, 0x000000, 0.65).setOrigin(0, 1);
          const edge = this.add.rectangle(x, y, S, S).setStrokeStyle(1, 0x6b5a8a);
          const label = txt(this, x, y + 4, '', 11).setOrigin(0.5).setStroke('#000', 4);
          const wait = txt(this, x, y - S / 2 - 1, '', 8, '#ffab40').setOrigin(0.5, 1).setStroke('#000', 3);
          const lv = txt(this, x - S / 2 + 2, y - S / 2 + 1, `Lv${b.skillLv(id)}`, 7, COLORS.gold).setOrigin(0, 0).setStroke('#000', 3);
          this.bar.add([cover, edge, label, wait, lv]);
          if (def.kind !== 'passive') this.slots[id] = { cover, edge, label, wait };
        });
      };
      const rows = [
        [spell, '자동 시전'],
        [body, '액션'],
        [passive, '조건부'],
      ].filter(([ids]) => (ids as string[]).length) as [string[], string][];
      rows.forEach(([ids, name], i) => row(ids, i * (S + 14), name));
      this.bar.setY(H - 26 - (rows.length - 1) * (S + 14));
    }
    const c = b.cast;
    for (const [id, sl] of Object.entries(this.slots)) {
      const cd = Math.max(0, c.cd[id] ?? 0);
      const total = c.cdTotal[id] ?? 0;
      const queuedAt = c.queue.indexOf(id);
      const acting = c.action?.id === id;
      const casting = id in c.casting;
      sl.cover.height = total > 0 && cd > 0 && !acting && !casting && queuedAt < 0 ? S * Math.min(1, cd / total) : 0;
      let label = '';
      let edge = 0x6b5a8a;
      let wait = '';
      if (acting) {
        edge = 0xffe082;
        label = '▶';
      } else if (queuedAt >= 0) {
        edge = 0xffab40;
        label = `${queuedAt + 1}`;
        const w = c.waited[id] ?? 0;
        if (w >= 0.1) wait = `밀림 ${w.toFixed(1)}`;
      } else if (casting) {
        edge = 0x80d8ff;
        label = '시전';
      } else if (cd > 0) label = cd >= 10 ? String(Math.ceil(cd)) : cd.toFixed(1);
      sl.edge.setStrokeStyle(acting || queuedAt >= 0 || casting ? 2 : 1, edge);
      if (sl.label.text !== label) sl.label.setText(label);
      if (sl.wait.text !== wait) sl.wait.setText(wait);
    }
  }
}
