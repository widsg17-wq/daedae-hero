import Phaser from 'phaser';
import { bgm, sfx } from '../audio';
import { choicesFrom, isRevealed, ROOM_INFO, type MapNode } from '../logic/map';
import { deriveHero } from '../logic/lineage';
import { state } from '../state';
import { button, COLORS, fadeTo, H, HOTKEYS, txt, W } from '../ui/ui';
import { drawHud } from '../ui/hud';
import { GEN_ROOM_ICONS, genKey } from '../data/genAssets';

/** 슬레이 더 스파이어식 지도 (GDD 5) */
export class MapScene extends Phaser.Scene {
  constructor() {
    super('Map');
  }

  create(): void {
    const run = state.run;
    if (!run) {
      this.scene.start('Title');
      return;
    }
    if (!run.starterChosen) {
      this.scene.start('Starter');
      return;
    }
    this.cameras.main.fadeIn(300);
    bgm(this, 'bgm_castle');
    const map = run.map;
    const d = deriveHero(run.hero, state.legacy);
    const curCol = run.currentNode ? map.nodes[run.currentNode].col : -1;
    const choices = choicesFrom(map, run.currentNode);
    const choiceIds = new Set(choices.map((c) => c.id));

    this.add.rectangle(W / 2, H / 2, W, H, 0x1a1424);
    for (let x = 0; x < W; x += 32) for (let y = 40; y < H; y += 32) this.add.image(x + 16, y + 16, 'dungeon', 'floor_1').setScale(2).setAlpha(0.08);

    const pos = (n: MapNode) => ({ x: 30 + n.col * ((W - 60) / (map.cols - 1)), y: 78 + n.y * 210 });

    // 경로
    const g = this.add.graphics();
    for (const n of Object.values(map.nodes)) {
      for (const nx of n.next) {
        const a = pos(n), b = pos(map.nodes[nx]);
        const onPath = n.id === run.currentNode && choiceIds.has(nx);
        g.lineStyle(onPath ? 2 : 1, onPath ? 0xffe082 : 0x5c4f73, onPath ? 1 : 0.7).lineBetween(a.x, a.y, b.x, b.y);
      }
    }
    if (!run.currentNode) {
      for (const c of choices) {
        const b = pos(c);
        g.lineStyle(2, 0xffe082, 1).lineBetween(14, b.y, b.x, b.y);
      }
    }

    // 노드
    choices.forEach((c, i) => {
      if (i < HOTKEYS.length) this.input.keyboard?.on(`keydown-${HOTKEYS[i]}`, () => this.enter(c));
    });
    for (const n of Object.values(map.nodes)) {
      const p = pos(n);
      const revealed = isRevealed(map, n, Math.max(0, curCol), d.sight);
      const info = ROOM_INFO[n.type];
      const visited = curCol >= n.col && n.id === run.currentNode;
      const isChoice = choiceIds.has(n.id);
      const r = n.type === 'boss' ? 12 : map.final ? 14 : 8;
      const circle = this.add.circle(p.x, p.y, r, visited ? 0x4e3f66 : 0x241c31).setStrokeStyle(isChoice ? 2 : 1, revealed ? info.color : 0x5c4f73);
      if (revealed) {
        const gk = genKey(GEN_ROOM_ICONS[n.type]);
        const icon = this.textures.exists(gk) ? this.add.image(p.x, p.y, gk) : this.add.image(p.x, p.y, 'dungeon', info.icon);
        const s = (r * 1.6) / Math.max(icon.width, icon.height);
        icon.setScale(Math.min(1, s));
        if (n.col < curCol) icon.setAlpha(0.4);
      } else txt(this, p.x, p.y, '?', 10, COLORS.dim).setOrigin(0.5);
      if (visited) this.add.sprite(p.x, p.y - 16, 'dungeon').play('knight_m_idle');
      if (n.col < curCol) circle.setAlpha(0.4);
      if (isChoice) {
        this.tweens.add({ targets: circle, scale: 1.25, yoyo: true, repeat: -1, duration: 500 });
        const hit = this.add.circle(p.x, p.y, r + 6, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
        hit.on('pointerup', () => this.enter(n));
        hit.on('pointerover', () => tip.setText(`${revealed ? info.name : '알 수 없는 방'}`).setPosition(p.x, p.y + r + 10).setVisible(true));
        hit.on('pointerout', () => tip.setVisible(false));
      }
    }
    const tip = txt(this, 0, 0, '', 10, COLORS.gold).setOrigin(0.5, 0).setVisible(false);

    drawHud(this, run, d);
    const where = map.final ? '마왕의 탑 (최종 구간)' : `${run.floor}층 · 보스 ${run.floor - 1}/3 처치`;
    const roomNo = curCol + 1;
    txt(this, W / 2, H - 14, `${where}  |  방 ${Math.max(0, roomNo)}/${map.cols - 1}  |  다음 방: 클릭 또는 숫자키 1~${choices.length}  |  [K] 스킬  |  시야 ${d.sight}칸`, 9, COLORS.dim).setOrigin(0.5);
    button(this, W - 44, 48, 70, 18, '스킬 (K)', () => this.scene.start('Skills', { overlay: false }), { size: 9 });
    this.input.keyboard?.on('keydown-K', () => this.scene.start('Skills', { overlay: false }));
    // 범례
    const keys = Object.keys(ROOM_INFO) as (keyof typeof ROOM_INFO)[];
    keys.forEach((k, i) => {
      const x = W / 2 + (i - (keys.length - 1) / 2) * 80;
      const gk = genKey(GEN_ROOM_ICONS[k]);
      const li = this.textures.exists(gk) ? this.add.image(x - 20, H - 32, gk) : this.add.image(x - 20, H - 32, 'dungeon', ROOM_INFO[k].icon);
      li.setScale(12 / Math.max(li.width, li.height));
      txt(this, x - 12, H - 32, ROOM_INFO[k].name, 9, COLORS.dim).setOrigin(0, 0.5);
    });
  }

  private entering = false;

  private enter(n: MapNode): void {
    if (this.entering || !state.run) return;
    this.entering = true;
    sfx(this, 'select');
    state.run.currentNode = n.id;
    state.save();
    const t = n.type;
    if (t === 'battle' || t === 'elite' || t === 'boss') fadeTo(this, 'Battle', { type: t });
    else fadeTo(this, 'Room', { type: t });
  }

  init(): void {
    this.entering = false;
  }
}
