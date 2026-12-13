import Phaser from 'phaser';
import { BOSS_SHEETS } from '../data/enemies';
import { GEN_REPLACES, genKey } from '../data/genAssets';
import { BGM_TRACKS } from '../logic/music';
import { genLoadFor, type GenLoad, type GenManifestEntry } from '../logic/genManifest';
import { useLogicalFrameSize } from '../ui/hdTexture';
import { COLORS, H, txt, W } from '../ui/ui';

const AUDIO = ['hit', 'hurt', 'slash', 'pickup', 'select', 'levelup', 'coins', 'cart'];
/** 배경음은 logic/music BGM_TRACKS — lazy 아닌 것만 부팅 때 */
const BOOT_BGM = Object.entries(BGM_TRACKS).filter(([, t]) => !t.lazy);

/** 0x72 아틀라스에서 애니메이션으로 만들 캐릭터들 */
const ANIM_CHARS = [
  'knight_m', 'knight_f', 'elf_m', 'elf_f', 'wizzard_m', 'wizzard_f', 'lizard_m', 'lizard_f', 'dwarf_m', 'dwarf_f',
  'skelet', 'tiny_zombie', 'imp', 'goblin', 'big_zombie', 'ogre', 'big_demon', 'chort', 'masked_orc', 'orc_warrior', 'orc_shaman', 'wogol',
  'doc', 'pumpkin_dude', 'angel',
];
/** idle/run 구분 없이 프레임 하나 세트만 있는 캐릭터 (x_anim_f0~3) → x_idle, x_run 둘 다 같은 프레임으로 */
const SINGLE_ANIM_CHARS = ['zombie', 'ice_zombie', 'swampy', 'muddy', 'necromancer', 'slug', 'tiny_slug'];

interface CustomManifest {
  images?: Record<string, string>;
  spritesheets?: Record<string, { file: string; frameWidth: number; frameHeight: number }>;
  audio?: Record<string, string>;
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const bar = this.add.rectangle(W / 2 - 100, H / 2, 0, 6, 0xb388ff).setOrigin(0, 0.5);
    this.add.rectangle(W / 2, H / 2, 204, 10).setStrokeStyle(1, COLORS.panelEdge);
    this.load.on('progress', (p: number) => (bar.width = 200 * p));
    this.load.atlas('dungeon', 'assets/atlas/dungeon.png', 'assets/atlas/dungeon.json');
    // 보스 전용 스프라이트시트 (Foozle Lucifer, CC0) — src/data/enemies.ts BOSS_SHEETS
    for (const sh of BOSS_SHEETS) this.load.spritesheet(sh.key, `assets/boss/${sh.file}`, { frameWidth: sh.size, frameHeight: sh.size });
    // 장비 아이콘 (16x16 RPG Item Pack, CC0) — 12×6 시트
    this.load.spritesheet('items', 'assets/atlas/items.png', { frameWidth: 16, frameHeight: 16 });
    for (const a of AUDIO) this.load.audio(a, `assets/audio/${a}.ogg`);
    for (const [k, t] of BOOT_BGM) this.load.audio(k, `assets/audio/${t.file}`);
    // 오너 제작 에셋 덮어쓰기용 (없으면 조용히 무시)
    this.load.json('custom_manifest', 'assets/custom/manifest.json');
    // 오너 PC 생성기(ComfyUI) 결과물 목록
    this.load.json('gen_manifest', 'assets/custom/gen/_manifest.json');
    this.load.on('loaderror', () => {
      /* manifest 등 선택 파일 누락 허용 */
    });
  }

  async create(): Promise<void> {
    await this.loadCustom();
    await this.loadGenerated();
    this.makeProceduralTextures();
    this.makeAnims();
    await this.loadFonts();
    txt(this, W / 2, H / 2 + 20, '', 10);
    this.scene.start('Title');
  }

  private loadCustom(): Promise<void> {
    const m = this.cache.json.get('custom_manifest') as CustomManifest | undefined;
    if (!m || typeof m !== 'object') return Promise.resolve();
    const base = 'assets/custom/';
    let queued = 0;
    for (const [key, file] of Object.entries(m.images ?? {})) {
      if (this.textures.exists(key)) this.textures.remove(key);
      this.load.image(key, base + file);
      queued++;
    }
    for (const [key, s] of Object.entries(m.spritesheets ?? {})) {
      if (this.textures.exists(key)) this.textures.remove(key);
      this.load.spritesheet(key, base + s.file, { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
      queued++;
    }
    for (const [key, file] of Object.entries(m.audio ?? {})) {
      if (this.cache.audio.exists(key)) this.cache.audio.remove(key);
      this.load.audio(key, base + file);
      queued++;
    }
    if (!queued) return Promise.resolve();
    return new Promise((res) => {
      this.load.once('complete', () => res());
      this.load.start();
    });
  }

  /** PC 생성 에셋을 'gen:<id>'로 로드하고, GEN_REPLACES에 있는 것은 기존 키를 대체 */
  private loadGenerated(): Promise<void> {
    const m = this.cache.json.get('gen_manifest') as Record<string, GenManifestEntry> | undefined;
    if (!m || typeof m !== 'object') return Promise.resolve();
    const entries = Object.entries(m)
      .map(([id, v]) => [id, genLoadFor(v)] as const)
      .filter((e): e is readonly [string, GenLoad] => !!e[1]);
    if (!entries.length) return Promise.resolve();
    for (const [id, g] of entries) this.load.image(genKey(id), `assets/custom/gen/${g.file}`);
    return new Promise((res) => {
      this.load.once('complete', () => {
        // HD(3배) 그림은 논리 크기 프레임으로 — 쓰는 곳 배율은 그대로, 화면엔 HD 픽셀
        for (const [id, g] of entries) {
          const k = genKey(id);
          if (g.logical && this.textures.exists(k)) useLogicalFrameSize(this.textures.get(k), g.logical.w, g.logical.h);
        }
        for (const [id, target] of Object.entries(GEN_REPLACES)) {
          const k = genKey(id);
          if (!this.textures.exists(k)) continue;
          if (this.textures.exists(target)) this.textures.remove(target);
          const t = this.textures.addImage(target, this.textures.get(k).getSourceImage() as HTMLImageElement);
          t?.setFilter(Phaser.Textures.FilterMode.NEAREST);
          const lg = entries.find(([eid]) => eid === id)?.[1].logical;
          if (t && lg) useLogicalFrameSize(t, lg.w, lg.h);
        }
        res();
      });
      this.load.start();
    });
  }

  private async loadFonts(): Promise<void> {
    try {
      const fonts = [new FontFace('Galmuri11', 'url(assets/fonts/Galmuri11.woff2)'), new FontFace('Galmuri9', 'url(assets/fonts/Galmuri9.woff2)')];
      const loaded = await Promise.all(fonts.map((f) => f.load()));
      loaded.forEach((f) => document.fonts.add(f));
    } catch {
      /* 폰트 실패 시 monospace 대체 */
    }
  }

  /** 오너가 아직 그리지 않은 에셋은 코드로 임시 생성 (ASSETS.md 참고) */
  private makeProceduralTextures(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const gen = (key: string, w: number, h: number, draw: () => void) => {
      if (this.textures.exists(key)) return;
      g.clear();
      draw();
      g.generateTexture(key, w, h);
    };
    gen('px', 2, 2, () => g.fillStyle(0xffffff).fillRect(0, 0, 2, 2));
    gen('shadow', 12, 4, () => g.fillStyle(0x000000, 0.35).fillEllipse(6, 2, 12, 4));
    gen('gem_xp', 6, 8, () => {
      g.fillStyle(0x4fc3f7).fillTriangle(3, 0, 6, 4, 0, 4).fillStyle(0x0288d1).fillTriangle(0, 4, 6, 4, 3, 8);
      g.fillStyle(0xe1f5fe).fillRect(2, 2, 1, 1);
    });
    gen('soul', 8, 10, () => {
      g.fillStyle(0x80deea, 0.5).fillCircle(4, 6, 4).fillStyle(0xe0f7fa).fillCircle(4, 6, 2).fillTriangle(2, 4, 6, 4, 4, 0);
    });
    gen('coin', 6, 6, () => g.fillStyle(0xffd54f).fillCircle(3, 3, 3).fillStyle(0xffa000).fillRect(2, 2, 2, 2));
    gen('slash', 32, 32, () => {
      g.lineStyle(3, 0xffffff, 0.95).beginPath().arc(16, 16, 13, -1.1, 1.1).strokePath();
      g.lineStyle(1, 0xb3e5fc, 0.8).beginPath().arc(16, 16, 10, -0.9, 0.9).strokePath();
    });
    gen('ring', 64, 64, () => g.lineStyle(2, 0xffffff, 1).strokeCircle(32, 32, 30));
    gen('boss_shot', 8, 8, () => g.fillStyle(0x7e57c2).fillCircle(4, 4, 4).fillStyle(0xe1bee7).fillCircle(4, 4, 2));
    gen('fireball', 8, 8, () => g.fillStyle(0xff7043).fillCircle(4, 4, 4).fillStyle(0xffecb3).fillCircle(4, 4, 2));
    gen('tombstone', 12, 14, () => {
      g.fillStyle(0x78909c).fillRoundedRect(1, 0, 10, 13, { tl: 5, tr: 5, bl: 0, br: 0 });
      g.fillStyle(0x455a64).fillRect(5, 3, 2, 6).fillRect(3, 5, 6, 2).fillRect(0, 12, 12, 2);
    });
    gen('cart', 32, 20, () => {
      g.fillStyle(0x5d4037).fillRect(2, 4, 26, 9).fillStyle(0x8d6e63).fillRect(2, 4, 26, 2);
      g.fillStyle(0x3e2723).fillRect(28, 7, 4, 2);
      g.fillStyle(0x212121).fillCircle(8, 15, 4).fillCircle(22, 15, 4).fillStyle(0x9e9e9e).fillCircle(8, 15, 1).fillCircle(22, 15, 1);
    });
    gen('house', 64, 64, () => {
      g.fillStyle(0x6d4c41).fillRect(8, 26, 48, 38);
      g.fillStyle(0x8e2a2a).fillTriangle(0, 28, 32, 2, 64, 28);
      g.fillStyle(0x3e2723).fillRect(26, 44, 12, 20);
      g.fillStyle(0xffe082).fillRect(13, 34, 8, 8).fillRect(43, 34, 8, 8);
      g.fillStyle(0x5d4037).fillRect(16, 34, 2, 8).fillRect(46, 34, 2, 8);
    });
    gen('heart', 7, 6, () => g.fillStyle(0xff5370).fillCircle(2, 2, 2).fillCircle(5, 2, 2).fillTriangle(0, 3, 7, 3, 3.5, 6));
    g.destroy();
  }

  private makeAnims(): void {
    const tex = this.textures.get('dungeon');
    for (const c of ANIM_CHARS) {
      for (const kind of ['idle', 'run']) {
        const frames = [0, 1, 2, 3].map((i) => `${c}_${kind}_anim_f${i}`).filter((f) => tex.has(f));
        if (frames.length) this.anims.create({ key: `${c}_${kind}`, frames: frames.map((frame) => ({ key: 'dungeon', frame })), frameRate: kind === 'run' ? 10 : 6, repeat: -1 });
      }
    }
    for (const c of SINGLE_ANIM_CHARS) {
      const frames = [0, 1, 2, 3].map((i) => `${c}_anim_f${i}`).filter((f) => tex.has(f));
      if (!frames.length) continue;
      for (const kind of ['idle', 'run']) this.anims.create({ key: `${c}_${kind}`, frames: frames.map((frame) => ({ key: 'dungeon', frame })), frameRate: kind === 'run' ? 10 : 6, repeat: -1 });
    }
    for (const sh of BOSS_SHEETS) {
      if (!this.textures.exists(sh.key)) continue;
      this.anims.create({ key: sh.key, frames: this.anims.generateFrameNumbers(sh.key), frameRate: sh.fps, repeat: sh.loop ? -1 : 0 });
    }
    const coin = [0, 1, 2, 3].map((i) => `coin_anim_f${i}`).filter((f) => tex.has(f));
    if (coin.length) this.anims.create({ key: 'coin_spin', frames: coin.map((frame) => ({ key: 'dungeon', frame })), frameRate: 8, repeat: -1 });
    if (this.textures.exists('slash') && this.textures.get('slash').frameTotal > 2) {
      this.anims.create({ key: 'slash_fx', frames: this.anims.generateFrameNumbers('slash'), frameRate: 20 });
    }
  }
}
