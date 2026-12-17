import Phaser from 'phaser';
import { attachLooks, floorTile, heroLookKeys } from '../ui/genArt';
import { drawTowerScene, embers } from '../ui/towerArt';
import { anim, ATLAS } from '../data/sprites';
import { heroSpriteKey, settings } from '../settings';
import { bgm, sfx } from '../audio';
import { floorBgm } from '../logic/music';
import { GEN_ROOM_ICONS, genKey } from '../data/genAssets';
import { choicesFrom, isRevealed, ROOM_INFO, type MapNode } from '../logic/map';
import { deriveHero } from '../logic/lineage';
import { state } from '../state';
import { drawHud } from '../ui/hud';
import { button, COLORS, fadeTo, H, HOTKEYS, txt, UI_ZOOM, W } from '../ui/ui';

const COL_GAP = 64;
const MARGIN_X = 56;
const TOP = 84;
const MAP_H = 214;
const NODE_R = 14;

/** 슬레이 더 스파이어식 지도 (GDD 5). 가로로 길어서 좌우 스크롤. */
export class MapScene extends Phaser.Scene {
  private entering = false;

  constructor() {
    super('Map');
  }

  init(): void {
    this.entering = false;
  }

  create(): void {
    const run = state.run;
    if (!run) return void this.scene.start('Title');
    if (!run.starterChosen) return void this.scene.start('Starter');
    this.cameras.main.fadeIn(300);
    bgm(this, floorBgm(run.floor, !!run.map.final));
    const map = run.map;
    const d = deriveHero(run.hero, state.legacy);
    const curCol = run.currentNode ? map.nodes[run.currentNode].col : -1;
    const choices = choicesFrom(map, run.currentNode);
    const choiceIds = new Set(choices.map((c) => c.id));
    const worldW = Math.max(W, MARGIN_X * 2 + (map.cols - 1) * COL_GAP);
    const pos = (n: MapNode) => ({ x: MARGIN_X + n.col * COL_GAP, y: TOP + n.y * MAP_H });

    // 배경
    if (map.final) {
      // 마왕의 탑 (T047): 붉은 밤하늘과 탑 실루엣을 화면에 고정, 불티가 올라온다
      for (const o of drawTowerScene(this, W, H, 'night', 'scene_tower_bg')) (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
      this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.35).setScrollFactor(0);
      embers(this, W, H, 'night', 1).setScrollFactor(0);
    } else {
      this.add.rectangle(worldW / 2, H / 2, worldW, H, 0x1a1424);
      for (let x = 0; x < worldW; x += 32) for (let y = 40; y < H; y += 32) floorTile(this, x + 16, y + 16).setScale(2).setAlpha(0.07);
    }

    // 경로
    const g = this.add.graphics();
    for (const n of Object.values(map.nodes)) {
      for (const nx of n.next) {
        const a = pos(n), b = pos(map.nodes[nx]);
        const onPath = n.id === run.currentNode && choiceIds.has(nx);
        const past = n.col < curCol;
        g.lineStyle(onPath ? 3 : 1.5, onPath ? 0xffe082 : 0x6b5a8a, onPath ? 1 : past ? 0.25 : 0.6).lineBetween(a.x, a.y, b.x, b.y);
      }
    }
    if (!run.currentNode) for (const c of choices) g.lineStyle(3, 0xffe082, 1).lineBetween(8, pos(c).y, pos(c).x - NODE_R, pos(c).y);

    // 툴팁 (모든 방에 마우스를 올리면 정보 표시 — 오너 요청)
    const tipBg = this.add.rectangle(0, 0, 10, 16, 0x000000, 0.85).setStrokeStyle(1, 0x6b5a8a).setDepth(100).setVisible(false);
    const tip = txt(this, 0, 0, '', 10, COLORS.gold).setOrigin(0.5).setDepth(101).setVisible(false);
    const showTip = (x: number, y: number, s: string) => {
      tip.setText(s).setPosition(x, y).setVisible(true);
      tipBg.setPosition(x, y).setSize(tip.width + 10, tip.height + 4).setVisible(true);
    };
    const hideTip = () => {
      tip.setVisible(false);
      tipBg.setVisible(false);
    };

    choices.forEach((c, i) => {
      if (i < HOTKEYS.length) this.input.keyboard?.on(`keydown-${HOTKEYS[i]}`, () => this.enter(c));
    });

    for (const n of Object.values(map.nodes)) {
      const p = pos(n);
      const revealed = isRevealed(map, n, Math.max(0, curCol), d.sight);
      const info = ROOM_INFO[n.type];
      const here = n.id === run.currentNode;
      const isChoice = choiceIds.has(n.id);
      const past = n.col < curCol || (n.col === curCol && !here);
      const r = n.type === 'boss' ? NODE_R + 6 : NODE_R;
      const circle = this.add.circle(p.x, p.y, r, here ? 0x4e3f66 : 0x241c31).setStrokeStyle(isChoice ? 3 : 1.5, revealed ? info.color : 0x5c4f73);
      if (revealed) {
        const gk = genKey(GEN_ROOM_ICONS[n.type]);
        const icon = this.textures.exists(gk) ? this.add.image(p.x, p.y, gk) : this.add.image(p.x, p.y, 'dungeon', info.icon);
        icon.setScale(((r - 2) * 2) / Math.max(icon.width, icon.height));
        if (past) icon.setAlpha(0.35);
      } else txt(this, p.x, p.y, '?', 13, COLORS.dim).setOrigin(0.5);
      if (past) circle.setAlpha(0.35);
      if (here) {
        const hk = genKey(`hero_${heroSpriteKey(run.hero)}`);
        if (this.textures.exists(hk)) attachLooks(this, this.add.image(p.x, p.y - r - 12, hk), heroLookKeys(this, run.hero));
        else this.add.sprite(p.x, p.y - r - 12, ATLAS).play(anim(heroSpriteKey(run.hero)));
      }
      if (isChoice) this.tweens.add({ targets: circle, scale: 1.18, yoyo: true, repeat: -1, duration: 500 });

      const hit = this.add.circle(p.x, p.y, r + 4, 0xffffff, 0.001).setInteractive({ useHandCursor: isChoice });
      const label = revealed ? `${info.name}${isChoice ? '  — 클릭해서 입장' : here ? '  (현재 위치)' : ''}` : '알 수 없는 방 (시야 밖)';
      hit.on('pointerover', () => showTip(p.x, p.y + r + 14, label));
      hit.on('pointerout', hideTip);
      if (isChoice) hit.on('pointerup', () => this.enter(n));
    }

    // 카메라: 가로 스크롤
    const cam = this.cameras.main;
    const focusX = curCol >= 0 ? MARGIN_X + curCol * COL_GAP : 0;
    cam.scrollX = Phaser.Math.Clamp(focusX - 160, 0, worldW - W);
    const scrollBy = (dx: number) => (cam.scrollX = Phaser.Math.Clamp(cam.scrollX + dx, 0, worldW - W));
    this.input.on('wheel', (_p: unknown, _o: unknown, dx: number, dy: number) => scrollBy((dx || dy) * 0.6));
    let dragX: number | null = null;
    // 포인터 좌표는 화면 픽셀 → 논리 좌표로 나눔
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => (dragX = ptr.x / UI_ZOOM));
    this.input.on('pointerup', () => (dragX = null));
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (dragX === null || !ptr.isDown) return;
      scrollBy(-(ptr.x / UI_ZOOM - dragX));
      dragX = ptr.x / UI_ZOOM;
    });
    const keys = this.input.keyboard!.addKeys('LEFT,RIGHT,A,D') as Record<string, Phaser.Input.Keyboard.Key>;
    const pan = () => {
      const v = (keys.RIGHT.isDown || keys.D.isDown ? 1 : 0) - (keys.LEFT.isDown || keys.A.isDown ? 1 : 0);
      if (v) scrollBy(v * 8);
    };
    this.events.on('update', pan);
    this.events.once('shutdown', () => this.events.off('update', pan));

    // 고정 UI
    drawHud(this, run, d);
    const where = map.final ? '마왕의 탑 (최종 구간)' : `${run.floor}층 · 보스 ${run.floor - 1}/3 처치`;
    this.add.rectangle(W / 2, H - 22, W, 44, 0x000000, 0.6).setScrollFactor(0);
    txt(this, W / 2, H - 12, `${where}  |  방 ${Math.max(0, curCol + 1)}/${map.cols - 1}  |  입장: 클릭 또는 숫자키 1~${choices.length}  |  지도 이동: 휠·드래그·←→  |  시야 ${d.sight}칸${map.forced && map.forced.from === run.currentNode ? '  |  앞길이 하나로 좁혀짐' : ''}`, 9, COLORS.dim)
      .setOrigin(0.5)
      .setScrollFactor(0);
    const keysList = Object.keys(ROOM_INFO) as (keyof typeof ROOM_INFO)[];
    keysList.forEach((k, i) => {
      const x = W / 2 + (i - (keysList.length - 1) / 2) * 84;
      const gk = genKey(GEN_ROOM_ICONS[k]);
      const li = this.textures.exists(gk) ? this.add.image(x - 22, H - 32, gk) : this.add.image(x - 22, H - 32, 'dungeon', ROOM_INFO[k].icon);
      li.setScale(12 / Math.max(li.width, li.height)).setScrollFactor(0);
      txt(this, x - 13, H - 32, ROOM_INFO[k].name, 9, COLORS.dim).setOrigin(0, 0.5).setScrollFactor(0);
    });
    button(this, W - 128, 50, 76, 20, '    스킬 (K)', () => this.scene.start('Skills', { overlay: false }), { size: 9 }).setScrollFactor(0);
    button(this, W - 46, 50, 76, 20, '    인벤토리 (I)', () => this.scene.start('Inventory'), { size: 9 }).setScrollFactor(0);
    // 버튼 생성 아이콘 (오너 2026-12-14): 가방·스킬 트리
    if (this.textures.exists(genKey('icon_inventory'))) this.add.image(W - 46 - 31, 50, genKey('icon_inventory')).setDisplaySize(13, 13).setScrollFactor(0).setDepth(10);
    if (this.textures.exists(genKey('icon_skilltree'))) this.add.image(W - 128 - 31, 50, genKey('icon_skilltree')).setDisplaySize(13, 13).setScrollFactor(0).setDepth(10);
    button(this, W - 210, 50, 76, 20, '도감 (B)', () => this.scene.start('Bestiary', { from: 'Map' }), { size: 9 }).setScrollFactor(0);
    this.input.keyboard?.on('keydown-B', () => this.scene.start('Bestiary', { from: 'Map' }));
    this.input.keyboard?.on('keydown-K', () => this.scene.start('Skills', { overlay: false }));
    this.input.keyboard?.on('keydown-I', () => this.scene.start('Inventory'));
    this.input.keyboard?.on('keydown-ESC', () => this.openPause());
    if (map.final && !run.currentNode) this.towerTitle();
  }

  /** 마왕의 탑 첫 입장 소개 띠 (T047) — 입력은 막지 않는다 */
  private towerTitle(): void {
    const band = this.add.rectangle(W / 2, H / 2 - 20, W, 74, 0x000000, 0.75).setScrollFactor(0).setDepth(200);
    const t1 = txt(this, W / 2, H / 2 - 32, '마왕의 탑', 24, '#ff8a80').setOrigin(0.5).setScrollFactor(0).setDepth(201).setStroke('#2a0000', 4);
    const t2 = txt(this, W / 2, H / 2 - 4, '되돌아갈 길은 없다. 정예의 길 끝에 마왕이 기다린다.', 10, COLORS.dim).setOrigin(0.5).setScrollFactor(0).setDepth(201);
    const all = [band, t1, t2];
    all.forEach((o) => o.setAlpha(0));
    this.tweens.add({ targets: all, alpha: 1, duration: 500 });
    this.tweens.add({ targets: t1, scale: { from: 1.25, to: 1 }, duration: 600, ease: 'Back.easeOut' });
    this.tweens.add({ targets: all, alpha: 0, delay: 2400, duration: 600, onComplete: () => all.forEach((o) => o.destroy()) });
  }

  /** 일시정지 메뉴 (T017) — 지도에서도 옵션·포기 */
  private openPause(): void {
    if (this.entering || !state.run) return;
    const p = this.scene.get('Pause');
    const cleanup = () => (p.events.off('closed', onClosed), p.events.off('giveup', onGiveUp));
    const onClosed = () => (cleanup(), this.scene.resume(), this.input.keyboard?.resetKeys());
    const onGiveUp = () => {
      cleanup();
      this.scene.start(settings.showDeathScene ? 'Death' : 'Legacy', { cause: '스스로 여정을 포기' });
    };
    p.events.on('closed', onClosed);
    p.events.on('giveup', onGiveUp);
    this.scene.pause();
    this.scene.launch('Pause', { from: 'Map' });
    this.scene.bringToTop('Pause');
  }

  private enter(n: MapNode): void {
    if (this.entering || !state.run) return;
    this.entering = true;
    sfx(this, 'select');
    state.run.currentNode = n.id;
    state.run.pendingRoom = n.type;
    state.save();
    if (n.type === 'battle' || n.type === 'elite' || n.type === 'boss') fadeTo(this, 'Battle', { type: n.type });
    else fadeTo(this, 'Room', { type: n.type });
  }
}
