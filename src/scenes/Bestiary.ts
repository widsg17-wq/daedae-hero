import Phaser from 'phaser';
import { ATLAS, firstFrame } from '../data/sprites';
import { genKey } from '../data/genAssets';
import { BOSS_ART } from '../data/bosses';
import { ENEMIES, FLOOR_SPAWNS } from '../data/enemies';
import design from '../data/design/enemies.json';
import { bestiaryEntries, bestiaryProgress, type BestiaryEntry } from '../logic/bestiary';
import { state } from '../state';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

const COLS = 8;
const CW = 44;
const CH = 54;
const GX = 22;
const GY = 56;

/**
 * 몬스터 도감 (T085): 가문이 쓰러뜨린 몹 목록. 생성 그림(gen:enemy_<id>, 보스는 gen:boss_*)이 있으면 그것,
 * 없으면 0x72 아틀라스 첫 프레임. 아직 못 잡은 몹은 검은 그림자 + '???'.
 */
export class BestiaryScene extends Phaser.Scene {
  private from = 'Map';
  private detail: Phaser.GameObjects.GameObject[] = [];
  private entries: BestiaryEntry[] = [];
  private cursor!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Bestiary');
  }

  init(data: { from?: string }): void {
    this.from = data?.from ?? 'Map';
  }

  create(): void {
    this.detail = [];
    this.add.rectangle(W / 2, H / 2, W, H, 0x0d0a12);
    this.entries = bestiaryEntries(design.monsters, design.bosses, FLOOR_SPAWNS, state.legacy.kills ?? {});
    const prog = bestiaryProgress(this.entries);
    txt(this, W / 2, 14, '몬스터 도감', 14, COLORS.gold).setOrigin(0.5);
    txt(this, W / 2, 32, `${state.legacy.familyName} 가문이 쓰러뜨린 몬스터 ${prog.seen} / ${prog.total}종 · 칸을 누르거나 마우스를 올리면 설명`, 8, COLORS.dim).setOrigin(0.5);

    this.cursor = this.add.rectangle(0, 0, CW, CH).setStrokeStyle(1, 0xffe082).setVisible(false).setDepth(5);
    this.entries.forEach((e, i) => {
      const x = GX + (i % COLS) * (CW + 2) + CW / 2;
      const y = GY + Math.floor(i / COLS) * (CH + 2) + CH / 2;
      const bg = panel(this, x, y, CW, CH, e.boss ? 0x2a1620 : COLORS.panel);
      const img = this.portrait(e, x, y - 6, 30);
      if (!e.seen) img.setTint(0x000000).setAlpha(0.55);
      txt(this, x, y + 15, e.seen ? e.name : '???', 7, e.seen ? (e.boss ? '#ff8a80' : COLORS.text) : COLORS.dim)
        .setOrigin(0.5)
        .setWordWrapWidth(CW - 2)
        .setAlign('center');
      if (e.seen) txt(this, x + CW / 2 - 2, y - CH / 2 + 2, `×${e.kills}`, 6, '#b0bec5').setOrigin(1, 0);
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => this.show(i));
      bg.on('pointerup', () => this.show(i));
    });
    const first = this.entries.findIndex((e) => e.seen);
    this.show(first >= 0 ? first : 0);

    button(this, W - 60, H - 18, 100, 20, '돌아가기 (B)', () => this.close(), { size: 9 });
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.input.keyboard?.on('keydown-B', () => this.close());
  }

  private close(): void {
    fadeTo(this, this.from, undefined, 150);
  }

  /** 생성 그림 → 보스 그림 → 전용 시트 → 아틀라스 첫 프레임 */
  private portrait(e: BestiaryEntry, x: number, y: number, size: number): Phaser.GameObjects.Image {
    const def = ENEMIES[e.id];
    const gen = [`enemy_${e.id}`, BOSS_ART[e.id]].find((id) => id && this.textures.exists(genKey(id)));
    let img: Phaser.GameObjects.Image;
    if (gen) img = this.add.image(x, y, genKey(gen));
    else if (def?.sheet && this.textures.exists(`${def.anim}_idle`)) img = this.add.image(x, y, `${def.anim}_idle`, 0);
    else {
      const tex = this.textures.get(ATLAS);
      const frame = [firstFrame(def?.anim ?? 'skelet'), firstFrame(def?.anim ?? 'skelet', 'run'), `${def?.anim}_anim_f0`].find((f) => tex.has(f)) ?? firstFrame('skelet');
      img = this.add.image(x, y, ATLAS, frame);
      if (def?.tint) img.setTint(def.tint);
    }
    img.setScale(size / Math.max(img.width, img.height));
    return img;
  }

  private show(i: number): void {
    const e = this.entries[i];
    if (!e) return;
    this.detail.forEach((o) => o.destroy());
    this.detail = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.detail.push(o), o);
    const cx = GX + (i % COLS) * (CW + 2) + CW / 2;
    const cy = GY + Math.floor(i / COLS) * (CH + 2) + CH / 2;
    this.cursor.setPosition(cx, cy).setVisible(true);

    const px = GX + COLS * (CW + 2) + 12;
    const pw = W - px - 14;
    const mid = px + pw / 2;
    add(panel(this, mid, 160, pw, 236));
    const img = add(this.portrait(e, mid, 92, 80));
    if (!e.seen) img.setTint(0x000000).setAlpha(0.55);
    add(txt(this, mid, 144, e.seen ? e.name : '???', 12, e.boss ? '#ff8a80' : COLORS.gold).setOrigin(0.5));
    add(txt(this, mid, 160, `${e.where} · ${e.seen ? e.behavior : '?'}`, 8, COLORS.dim).setOrigin(0.5));
    const def = ENEMIES[e.id];
    const lines = e.seen
      ? [`처치 ${e.kills}마리`, def ? `체력 ${def.hp} · 공격력 ${def.damage} · 속도 ${def.speed}` : '', def ? '(1층 첫 방 기준, 갈수록 강해짐)' : '', '', e.desc]
      : ['아직 쓰러뜨린 적이 없다.', '', '이 몬스터를 처치하면', '도감에 기록된다.'];
    add(txt(this, px + 10, 176, lines.join('\n'), 8, COLORS.text).setWordWrapWidth(pw - 20).setAlign('left').setLineSpacing(3));
  }
}
