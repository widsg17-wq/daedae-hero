import Phaser from 'phaser';
import { attachLooks, floorTile, hasGen, heroLookKeys } from '../ui/genArt';
import { embers } from '../ui/towerArt';
import { anim, ATLAS, CAST, firstFrame } from '../data/sprites';
import { heroSpriteKey } from '../settings';
import { genKey } from '../data/genAssets';
import { bgm, sfx } from '../audio';
import { bossForFloor, ENEMIES, spawnTable, type EnemyDef } from '../data/enemies';
import { ROOM_DROP_CHANCE } from '../data/equipment';
import { KIND_POWER, SKILL_BY_ID, type SkillDef } from '../data/skills';
import { BOSS_ART, bossConfig } from '../data/bosses';
import { bossPhase, byPhase, chooseBossPattern, crossAngles, enteredPhase2, hitByBeams, inCircle, newBossBrain, ringAngles, zoneSpots, type BossBrain, type BossConfig, type Pt } from '../logic/boss';
import { CastSystem } from '../logic/castQueue';
import { applyRoomClearHeal, deriveHero, tickBuffs, type Derived, type Run } from '../logic/lineage';
import { Rng, newSeed } from '../logic/rng';
import { augmentDamageMult, densestPoint, frostSlow, inLineBand, orbitPoints, pickStrikeTargets, shadowBladeCount, thunderCount } from '../logic/skills';
import { newChargeState, splitOffsets, stealAmount, stepCharge, THIEF_FLEE_SPEED, THIEF_FLEE_TIME, type ChargeState } from '../logic/monsters';
import { effectSum } from '../logic/equipment';
import { recordKill } from '../logic/bestiary';
import { skillDamage, xpForNextLevel } from '../logic/stats';
import { applyRewards, type EventBattle } from '../logic/events';
import { BATTLE_TIME, clearWaveSize, DIFFICULTY, difficultyAt, ELITE_TIME, enemyXp, intensityAt, waveHpMult, waveInterval, waveSize } from '../logic/leveling';
import { blockRects, generateArena, inRect, spikeState, type ArenaLayout, type Rect } from '../logic/arena';
import { battleBgm } from '../logic/music';
import { damageNumberStyle, FEEL_TIERS, HitStop, KNOCKBACK_SPEED, knockbackMult, Trauma, type FeelTier } from '../logic/feel';
import { settings } from '../settings';
import { state } from '../state';
import { UI_ZOOM } from '../ui/ui';

type RoomKind = 'battle' | 'elite' | 'boss';
const FROST_TINT = 0x81d4fa;

type Enemy = Phaser.Physics.Arcade.Sprite & {
  /** 생성 정지 그림 사용 (애니메이션 없음) */
  genArt?: boolean; wob?: number; trapCd?: number;
  def: EnemyDef; hp: number; maxHp: number; dmg: number; isBoss?: boolean; isElite?: boolean; hitCd: number; special: number; shielded?: boolean;
  /** 돌진형 상태 (T076) */
  chg?: ChargeState; chgDir?: Phaser.Math.Vector2; chgLine?: Phaser.GameObjects.Rectangle;
  /** 도둑형: 훔친 금화, 달아나는 남은 시간 */
  stolen?: number; fleeT?: number;
  /** 타격감: 원래 크기·찌그러짐 트윈 (T019) */
  baseS?: number; squashTw?: Phaser.Tweens.Tween;
  /** 서리 고리 둔화 (T063): 남은 시간·속도 배율 */
  slowT?: number; slowF?: number;
};
/** 보스 패턴 상태: busy 동안 제자리(예고·시전), 끝나면 action 실행 */
type BossAction =
  | { kind: 'charge'; dx: number; dy: number }
  | { kind: 'ring'; waves: number; offset: number }
  | { kind: 'summon'; spots: { x: number; y: number }[] }
  | { kind: 'zone'; spots: Pt[]; radius: number }
  | { kind: 'slam'; x: number; y: number; radius: number }
  | { kind: 'cross'; x: number; y: number; angles: number[] };
type BossState = { busy: number; action: BossAction | null; charging: number; tele: Phaser.GameObjects.GameObject[]; ratio: number };
type Proj = Phaser.Physics.Arcade.Image & { dmg: number; pierce: number; kind: 'dagger' | 'fireball'; life: number; hitSet: Set<Enemy>; skillId: string };
type Pickup = Phaser.GameObjects.Image & { kind: 'xp' | 'soul' | 'gold'; value: number; pulled: boolean };

const WORLD_W = 640;
const WORLD_H = 400;

/** 뱀서라이크 전투 방 (GDD 4) */
export class BattleScene extends Phaser.Scene {
  kind: RoomKind = 'battle';
  run!: Run;
  d!: Derived;
  player!: Phaser.Physics.Arcade.Sprite;
  enemies!: Phaser.Physics.Arcade.Group;
  projs!: Phaser.Physics.Arcade.Group;
  pickups: Pickup[] = [];
  keys!: Record<string, Phaser.Input.Keyboard.Key>;
  rng = new Rng(1);
  cast = new CastSystem();
  timeLeft = BATTLE_TIME;
  cleared = false;
  dead = false;
  paused = false;
  boss: Enemy | null = null;
  private bossBrain: BossBrain = newBossBrain();
  private bossCfg: BossConfig = bossConfig('');
  private bossSt: BossState = { busy: 0, action: null, charging: 0, tele: [], ratio: 1 };
  private bossShots!: Phaser.Physics.Arcade.Group;
  pendingLevels = 0;
  kills = 0;
  /** 이번 방에서 출현한 일반 적 수 (레벨링 검증용 — __dd/스모크에서 처치율 확인) */
  spawned = 0;
  private diff = { hp: 1, dmg: 1 };
  /** 사냥 전투: 시간 제한 없이 나온 몹을 다 잡으면 끝 */
  hunt = false;
  /** 웨이브 전투 (오너 2026-12-14): 지금 웨이브(0부터), 다음 웨이브 준비 중 */
  wave = -1;
  private waveSpawning = false;
  private arena: ArenaLayout | null = null;
  private blockRects: Rect[] = [];
  private spikeImgs: Phaser.GameObjects.Image[][] = [];
  private heroGen = false;
  private huntPending = 0;
  aliveEnemies(): number {
    return this.enemies.getChildren().filter((o) => (o as Enemy).active && (o as Enemy).hp > 0).length;
  }
  private enemyShots!: Phaser.Physics.Arcade.Group;
  private lastShake = -9;
  /** 타격감 (T019): 흔들림 트라우마·히트스톱·처치 파편 */
  private trauma = new Trauma();
  private hitStop = new HitStop();
  private sparks: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  /** 캐릭터 밑 체력 바 (오너) */
  private hpBg!: Phaser.GameObjects.Rectangle;
  private hpFg!: Phaser.GameObjects.Rectangle;
  private shFg!: Phaser.GameObjects.Rectangle;
  private elapsed = 0;
  lastHitBy = '마왕성의 함정';
  private spawnTimer = 0;
  private invuln = 0;
  private prayerUsed = false;
  /** 여러 명 적중 시 주변 지속 피해 (오라 대체 — 추가 업그레이드·장비 '여진') */
  private hitWin: Record<string, { n: number; t: number; done: boolean }> = {};
  private fields: { t: number; dps: number; tick: number }[] = [];
  private fieldFx: Phaser.GameObjects.Arc | null = null;
  /** 그림자 칼날 (T045): 주위를 도는 칼날 묶음 */
  private orbits: { id: string; t: number; life: number; n: number; dmg: number; imgs: Phaser.GameObjects.Image[]; hitCd: Map<Enemy, number> }[] = [];
  /** 지금 피해를 주는 스킬 (적중 수 집계용) */
  private curSrc: string | null = null;
  /** 장비 효과 '수호막' 남은 보호막, '질주' 남은 시간 */
  private shield = 0;
  /** 이번 전투에서 얻은 금화 (전투 끝에 보여 줌) */
  battleGold = 0;
  shieldNow(): number {
    return this.shield;
  }
  private hasteT = 0;
  private facing = new Phaser.Math.Vector2(1, 0);
  private col = 0;
  private mult = 1;
  /** 용사 스프라이트 접두사 (인간 기사 + 성별) */
  private look: string = CAST.hero.m;

  constructor() {
    super('Battle');
  }

  /** 이벤트 선택에서 이어진 전투 (이기면 이벤트 보상) */
  private eventBattle: EventBattle | null = null;

  init(data: { type?: RoomKind; event?: EventBattle }): void {
    this.kind = data.type ?? 'battle';
    this.eventBattle = data.event ?? null;
    this.pickups = [];
    this.cast = new CastSystem();
    this.timeLeft = this.kind === 'elite' ? ELITE_TIME : BATTLE_TIME;
    this.elapsed = 0;
    this.spawned = 0;
    this.wave = -1;
    this.waveSpawning = false;
    this.cleared = this.dead = this.paused = false;
    this.boss = null;
    this.pendingLevels = 0;
    this.kills = 0;
    this.spawnTimer = 0.5;
    this.invuln = 1;
    this.prayerUsed = false;
    this.hitWin = {};
    this.fields = [];
    this.fieldFx = null;
    this.orbits = [];
    this.curSrc = null;
    this.shield = 0;
    this.battleGold = 0;
    this.hasteT = 0;
    this.lastShake = -9;
    this.trauma = new Trauma();
    this.hitStop = new HitStop();
    this.sparks = null;
  }

  create(): void {
    this.run = state.run!;
    this.d = deriveHero(this.run.hero, state.legacy);
    this.look = heroSpriteKey(this.run.hero);
    // 장비 효과 '수호막': 방 시작 시 최대 HP 비례 보호막
    this.shield = this.d.maxHp * effectSum(this.d.effects, 'barrier');
    this.rng = new Rng(newSeed());
    const node = this.run.currentNode ? this.run.map.nodes[this.run.currentNode] : null;
    this.col = node?.col ?? 0;
    // 진행도별 적 강화 (logic/leveling DIFFICULTY)
    this.diff = difficultyAt(this.run.floor, this.col, this.run.hero.level);
    this.mult = this.diff.hp * this.d.enemyHpMult;

    this.cameras.main.fadeIn(300);
    bgm(this, battleBgm(this.run.floor, !!this.run.map.final, this.kind));
    this.buildRoom();

    // 오너 2026-12-13: 출발 장면과 같은 용사 그림(생성 그림 gen:hero_<외형>) 사용. 정지 그림이라 걸을 때 좌우로 뒤뚱
    const heroGen = genKey(`hero_${this.look}`);
    this.heroGen = this.textures.exists(heroGen);
    if (this.heroGen) {
      this.player = this.physics.add.sprite(WORLD_W / 2, WORLD_H / 2, heroGen);
      this.player.body!.setSize(10, 10).setOffset(3, this.player.height - 12);
      attachLooks(this, this.player, heroLookKeys(this, this.run.hero)); // 전설 장비 외형 (오너 2026-12-14)
    } else {
      this.player = this.physics.add.sprite(WORLD_W / 2, WORLD_H / 2, ATLAS, firstFrame(this.look)).play(anim(this.look));
      this.player.body!.setSize(10, 10).setOffset(3, 16);
    }
    this.player.setCollideWorldBounds(true);
    this.hpBg = this.add.rectangle(0, 0, 22, 4, 0x000000, 0.75).setStrokeStyle(1, 0x000000).setDepth(990);
    this.hpFg = this.add.rectangle(0, 0, 20, 2, 0xff5370).setOrigin(0, 0.5).setDepth(991);
    this.shFg = this.add.rectangle(0, 0, 0, 1, 0x4fc3f7).setOrigin(0, 0.5).setDepth(992).setVisible(false);
    this.physics.world.setBounds(16, 32, WORLD_W - 32, WORLD_H - 48);

    this.enemies = this.physics.add.group();
    this.projs = this.physics.add.group();
    this.physics.add.collider(this.enemies, this.enemies);
    this.buildArena();
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.onTouch(e as Enemy));
    this.physics.add.overlap(this.projs, this.enemies, (p, e) => this.onProjHit(p as Proj, e as Enemy));
    // 보스 탄막 (풀링)
    this.bossShots = this.physics.add.group({ defaultKey: 'boss_shot', maxSize: 160 });
    this.physics.add.overlap(this.player, this.bossShots, (_p, s) => this.onBossShot(s as Phaser.Physics.Arcade.Image));
    // 원거리 몹 투사체 (오너 그림 gen:proj_*)
    this.enemyShots = this.physics.add.group();
    this.physics.add.overlap(this.player, this.enemyShots, (_p, o) => {
      const s = o as Phaser.Physics.Arcade.Image & { dmg: number; src: string };
      if (!s.active || this.invuln > 0 || this.dead || this.cleared) return;
      s.destroy();
      this.takeHit(s.dmg, s.src, true);
    });

    const cam = this.cameras.main;
    cam.setZoom(2 * UI_ZOOM).setBounds(0, 0, WORLD_W, WORLD_H).startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);

    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    // 전투 중 스킬 트리 열람 (TAB / K) — 전투 일시정지
    this.input.keyboard!.addCapture('TAB');
    this.input.keyboard!.on('keydown-TAB', () => this.openSkillTree());
    this.input.keyboard!.on('keydown-K', () => this.openSkillTree());
    // 일시정지 메뉴 (T017)
    this.input.keyboard!.on('keydown-ESC', () => this.openPause());
    this.input.keyboard!.on('keydown-P', () => this.openPause());

    // 사냥 전투 (오너): 정예 방·이벤트 전투는 해당 몹만 나오고, 다 잡아야 끝나며, 시간 제한이 없다
    this.hunt = this.kind === 'elite' || !!this.eventBattle;
    this.huntPending = 0;
    if (this.kind === 'elite') {
      const n = Math.round((this.col >= 12 || this.run.map.final ? 2 : 1) * this.d.enemyCountMult);
      this.huntPending = n;
      for (let i = 0; i < n; i++) this.time.delayedCall(600 + i * 900, () => (this.spawnElite(), this.huntPending--));
    } else if (this.eventBattle) {
      const mobs = (this.eventBattle.mobs ?? []).filter((id) => ENEMIES[id]);
      const pool = mobs.length ? mobs : spawnTable(this.run.map.final ? 4 : this.run.floor).map(([id]) => id);
      const n = Math.round((this.eventBattle.count ?? 6 + Math.floor(this.col / 4) + (this.run.floor - 1) * 2) * this.d.enemyCountMult);
      this.huntPending = n;
      // 두세 무리로 나눠 등장 (한꺼번에 쏟아지지 않게)
      for (let i = 0; i < n; i++)
        this.time.delayedCall(500 + Math.floor(i / 4) * 1500 + (i % 4) * 120, () => {
          const def = ENEMIES[this.rng.pick(pool)];
          if (!this.cleared && !this.dead) this.spawn(def, 1);
          this.huntPending--;
        });
    }
    if (this.kind === 'boss') {
      const def = this.run.map.final ? ENEMIES.boss_final : bossForFloor(this.run.floor);
      // 보스 체력은 데이터 값 그대로 (방 위치 배율 제외)
      this.boss = this.spawn(def, (this.d.enemyHpMult * DIFFICULTY.bossHp) / this.mult, WORLD_W / 2, 110);
      if (this.boss) this.boss.isBoss = true;
      this.bossCfg = bossConfig(def.id);
      this.bossBrain = newBossBrain(2.5);
      this.bossSt = { busy: 0, action: null, charging: 0, tele: [], ratio: 1 };
    }
    this.scene.launch('BattleUI');
    this.events.once('shutdown', () => this.scene.stop('BattleUI'));
    // 씬 인스턴스는 재사용되므로 이전 방에서 등록한 리스너를 먼저 제거
    this.events.off('levelup-done');
    this.events.off('room-cleared');
    this.events.off('wave');
    this.events.off('countdown');
    this.events.on('levelup-done', () => this.afterLevelUp());
  }

  private buildRoom(): void {
    const floors = [...Array(14).fill('floor_1'), 'floor_2', 'floor_3', 'floor_4', 'floor_5', 'floor_6', 'floor_7', 'floor_8'];
    for (let x = 0; x < WORLD_W; x += 16) {
      for (let y = 32; y < WORLD_H; y += 16) floorTile(this, x + 8, y + 8, this.rng.pick(floors), this.rng.int(0, 3), this.run.map.final ? 4 : this.run.floor).setDepth(0);
      this.add.image(x + 8, 8, 'dungeon', 'wall_top_mid').setDepth(1);
      this.add.image(x + 8, 24, 'dungeon', 'wall_mid').setDepth(1);
    }
    for (let y = 32; y < WORLD_H; y += 16) {
      this.add.image(8, y + 8, 'dungeon', 'wall_mid').setDepth(1).setAlpha(0.9);
      this.add.image(WORLD_W - 8, y + 8, 'dungeon', 'wall_mid').setDepth(1).setAlpha(0.9);
    }
    for (let x = 0; x < WORLD_W; x += 16) this.add.image(x + 8, WORLD_H - 8, 'dungeon', 'wall_mid').setDepth(1).setAlpha(0.9);
    for (const x of [96, 224, 416, 544]) this.add.image(x, 24, 'dungeon', this.rng.pick(['wall_banner_red', 'wall_banner_blue', 'wall_mid'])).setDepth(2);
    // 층별 분위기
    const tint = [0, 0, 0x1b2a1b, 0x3a1010, 0x2a0d3a][Math.min(4, this.run.floor)];
    if (tint) this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, tint, 0.25).setDepth(2);
    if (this.run.map.final) embers(this, WORLD_W, WORLD_H, 'night', 3); // 마왕의 탑: 바닥에서 불티 (T047)
    this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x000000, 0).setStrokeStyle(24, 0x000000, 0.35).setDepth(50);
  }

  /** 지형 (오너 2026-12-14): 기둥·상자·구멍은 막힘, 가시 함정은 주기적으로 솟아 피해 */
  private buildArena(): void {
    const kind = this.kind === 'boss' ? 'boss' : this.kind === 'elite' ? 'elite' : 'battle';
    this.arena = generateArena(this.rng, kind, this.run.map.final ? 4 : this.run.floor);
    this.blockRects = blockRects(this.arena);
    const blockers = this.physics.add.staticGroup();
    for (const r of this.blockRects) {
      const z = this.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h);
      this.physics.add.existing(z, true);
      blockers.add(z);
    }
    for (const p of this.arena.pits) {
      for (let x = p.x; x < p.x + p.w; x += 16) for (let y = p.y; y < p.y + p.h; y += 16) this.prop(x + 8, y + 8, 'tile_pit', 'hole').setDepth(1);
    }
    for (const p of this.arena.pillars) this.prop(p.x, p.y + 8, 'prop_pillar', 'column').setOrigin(0.5, 1).setDepth(p.y + 8);
    for (const c of this.arena.crates) this.prop(c.x, c.y + 6, 'prop_crate', 'crate').setOrigin(0.5, 1).setDepth(c.y + 6);
    this.spikeImgs = this.arena.spikes.map((s) => [0, 1, 2, 3].map((i) => this.prop(s.x + (i % 2) * 16, s.y + Math.floor(i / 2) * 16, 'trap_spikes_down', 'floor_spikes_anim_f0').setDepth(1)));
    this.physics.add.collider(this.player, blockers);
    this.physics.add.collider(this.enemies, blockers);
  }

  /** 지형 그림: 생성 그림(gen:<id>) 있으면 그것, 없으면 0x72 프레임 */
  private prop(x: number, y: number, gen: string, frame: string): Phaser.GameObjects.Image {
    return this.textures.exists(genKey(gen)) ? this.add.image(x, y, genKey(gen)) : this.add.image(x, y, ATLAS, frame);
  }

  private updateSpikes(dt: number): void {
    if (!this.arena?.spikes.length) return;
    const st = spikeState(this.elapsed);
    const genUp = this.textures.exists(genKey('trap_spikes_up')) && this.textures.exists(genKey('trap_spikes_down'));
    this.spikeImgs.forEach((imgs) =>
      imgs.forEach((im) => {
        if (genUp) {
          const k = genKey(st === 'up' ? 'trap_spikes_up' : 'trap_spikes_down');
          if (im.texture.key !== k) im.setTexture(k);
          im.setTint(st === 'warn' ? 0xff8a80 : 0xffffff);
        } else {
          const frame = st === 'up' ? 'floor_spikes_anim_f3' : st === 'warn' ? 'floor_spikes_anim_f1' : 'floor_spikes_anim_f0';
          if (im.frame.name !== frame) im.setFrame(frame);
        }
      }),
    );
    if (st !== 'up' || this.cleared) return;
    const r = (s: { x: number; y: number }) => ({ x: s.x - 8, y: s.y - 8, w: 32, h: 32 });
    for (const s of this.arena.spikes) {
      const rect = r(s);
      if (inRect(this.player.x, this.player.y + 6, rect)) this.takeHit(this.d.maxHp * 0.08 + 2 * this.run.floor, '가시 함정', false);
      for (const o of this.enemies.getChildren()) {
        const e = o as Enemy;
        if (!e.active || e.hp <= 0 || e.isBoss) continue;
        e.trapCd = (e.trapCd ?? 0) - dt;
        if (e.trapCd > 0 || !inRect(e.x, e.y + 4, rect)) continue;
        e.trapCd = 0.6;
        this.hurtEnemy(e, Math.max(1, e.maxHp * 0.15), null);
      }
    }
  }

  /** 막힌 곳 앞이면 옆으로 돌아간다 (간단한 길 찾기) */
  private steerAround(e: Enemy): void {
    const b = e.body as Phaser.Physics.Arcade.Body | null;
    if (!b || !this.blockRects.length) return;
    const vx = b.velocity.x, vy = b.velocity.y;
    const sp = Math.hypot(vx, vy);
    if (sp < 1) return;
    const ax = e.x + (vx / sp) * 12, ay = e.y + 4 + (vy / sp) * 12;
    if (!this.blockRects.some((r) => inRect(ax, ay, r, 4))) return;
    const side = (this.player.x - e.x) * vy - (this.player.y - e.y) * vx > 0 ? 1 : -1;
    b.velocity.set(-vy * side, vx * side);
  }

  private spawn(def: EnemyDef, hpScale: number, x?: number, y?: number): Enemy | null {
    if (this.enemies.countActive() >= 140) return null;
    if (x === undefined || y === undefined) {
      // 자리가 막혔으면(벽 모서리·지형) 몇 번 다시 고른다 — 사냥 전투에서 몹이 조용히 빠져 수가 모자라던 문제
      let ok = false;
      for (let tries = 0; tries < 8 && !ok; tries++) {
        const ang = this.rng.next() * Math.PI * 2;
        const dist = 190 + this.rng.next() * 40;
        const px = Phaser.Math.Clamp(this.player.x + Math.cos(ang) * dist, 24, WORLD_W - 24);
        const py = Phaser.Math.Clamp(this.player.y + Math.sin(ang) * dist, 40, WORLD_H - 24);
        ok = Phaser.Math.Distance.Between(px, py, this.player.x, this.player.y) >= 90 && !this.blockRects.some((r) => inRect(px, py, r, 10));
        x = px;
        y = py;
      }
      if (!ok || x === undefined || y === undefined) return null;
    }
    const tex = this.textures.get(ATLAS);
    // 0x72 목록에는 zombie_anim_f0이 f10으로 오타 — 있는 첫 프레임 사용
    const frame0 = [`${def.anim}_idle_anim_f0`, `${def.anim}_anim_f0`, `${def.anim}_anim_f1`].find((f) => tex.has(f)) ?? `${def.anim}_anim_f1`;
    // 오너 2026-12-13: 몬스터도 생성 그림(gen:enemy_<id> → 보스 그림 gen:boss_* → gen:enemy_<anim>)이 있으면 사용. 크기는 원래 그림에 맞춤
    const gid = def.sheet ? undefined : [`enemy_${def.id}`, BOSS_ART[def.id], `enemy_${def.anim}`].find((id) => id && this.textures.exists(genKey(id)));
    let genScale = 1;
    let e: Enemy;
    if (gid) {
      e = this.enemies.create(x, y, genKey(gid)) as Enemy;
      const f = tex.get(frame0);
      const want = Math.max(18, Math.max(f.width, f.height) * 1.25);
      genScale = want / Math.max(e.width, e.height);
      e.genArt = true;
      e.wob = this.rng.next() * 10;
    } else {
      e = (def.sheet ? this.enemies.create(x, y, anim(def.anim), 0) : this.enemies.create(x, y, ATLAS, frame0)) as Enemy;
      e.play(anim(def.anim, 'run'));
      e.genArt = false;
    }
    e.def = def;
    e.maxHp = e.hp = Math.round(def.hp * this.mult * hpScale);
    e.dmg = def.damage * this.diff.dmg;
    e.shielded = false;
    e.hitCd = 0;
    e.special = 3;
    e.chg = def.charge ? newChargeState(1 + this.rng.next()) : undefined;
    e.stolen = 0;
    e.fleeT = 0;
    e.setScale((def.scale ?? 1) * genScale);
    // 몹 전용 생성 그림이면 색 덧칠은 하지 않음 (다른 몹 그림을 빌려 쓸 때만)
    if (def.tint && gid !== `enemy_${def.id}`) e.setTint(def.tint);
    e.baseS = e.scaleX;
    e.squashTw = undefined;
    const r = def.radius / genScale;
    e.body!.setCircle(r, e.width / 2 - r, e.height - r * 2 - 1);
    this.fitSheetBody(e);
    e.setDepth(9);
    e.setAlpha(0);
    this.tweens.add({ targets: e, alpha: 1, duration: 250 });
    return e;
  }

  /**
   * 정예 등장 (오너: 등장하기도 전에 죽음): 바닥 경고 → 1.2초 무적 등장, 체력·공격력 크게 강화
   */
  private spawnElite(): void {
    if (this.cleared || this.dead) return;
    const ang = this.rng.next() * Math.PI * 2;
    const x = Phaser.Math.Clamp(this.player.x + Math.cos(ang) * 120, 40, WORLD_W - 40);
    const y = Phaser.Math.Clamp(this.player.y + Math.sin(ang) * 120, 56, WORLD_H - 40);
    // 바닥 경고: 생성 그림 gen:fx_warning_circle 있으면 그것, 없으면 붉은 원
    const warn: Phaser.GameObjects.Image | Phaser.GameObjects.Arc = hasGen(this, 'fx_warning_circle')
      ? this.add.image(x, y, genKey('fx_warning_circle')).setDisplaySize(48, 48).setTint(0xff8a80).setDepth(4)
      : this.add.circle(x, y, 22, 0xff5252, 0.25).setStrokeStyle(1, 0xff5252, 0.9).setDepth(4);
    const ws = warn.scaleX;
    this.tweens.add({ targets: warn, scale: { from: ws * 0.4, to: ws * 1.2 }, alpha: { from: 0.8, to: 0.2 }, duration: 600, yoyo: true });
    this.floatText(x, y - 20, '정예 출현!', '#ff8a80');
    const def = ENEMIES[this.eventBattle?.elite ?? 'ogre'] ?? ENEMIES.ogre;
    // 작은 적이 정예로 나오면 체력 보정 (오거 기준)
    const hpFix = def.hp < ENEMIES.ogre.hp ? ENEMIES.ogre.hp / def.hp : 1;
    const e = this.spawn(def, DIFFICULTY.eliteHp * hpFix, x, y);
    if (!e) return warn.destroy();
    e.isElite = true;
    e.dmg *= DIFFICULTY.eliteDmg;
    e.shielded = true;
    e.setScale(e.scaleX * (def.hp < ENEMIES.ogre.hp ? 1.8 : 1.3)).setTint(0xff8a80);
    e.baseS = e.scaleX;
    this.time.delayedCall(1200, () => {
      warn.destroy();
      if (!e.active) return;
      e.shielded = false;
      e.clearTint();
    });
  }

  update(_t: number, dtMs: number): void {
    if (this.paused || this.dead) {
      this.player?.setVelocity(0, 0);
      if (this.hitStop.active) this.hitStop.remaining = 0;
      this.updateFeel(0);
      return;
    }
    const realDt = Math.min(dtMs, 50) / 1000;
    const slow = this.updateFeel(realDt);
    const dt = realDt * slow;
    this.movePlayer();
    this.invuln -= dt;
    this.hasteT -= dt;
    this.updateHpBar();
    this.updateHitFields(dt);
    this.updateSpikes(dt);
    this.updateOrbits(dt);

    if (!this.cleared) {
      this.elapsed += dt;
      if (this.kind !== 'boss' && !this.hunt) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) this.clearRoom();
      }
      if (!this.hunt && this.kind === 'battle') {
        // 웨이브: 지금 웨이브를 다 잡으면 다음 웨이브 (오너 2026-12-14)
        if (!this.waveSpawning && this.aliveEnemies() === 0) this.nextWave();
      } else if (!this.hunt) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && !this.cleared) this.spawnWave();
      } else if (this.huntPending <= 0 && this.elapsed > 1 && this.aliveEnemies() === 0) this.clearRoom();
      this.useSkills(dt);
    }
    this.updateEnemies(dt);
    this.updateProjs(dt);
    this.updatePickups(dt);
    this.player.setDepth(this.player.y);
  }

  private movePlayer(): void {
    const k = this.keys;
    const v = new Phaser.Math.Vector2((k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0), (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0));
    const ptr = this.input.activePointer;
    if (v.lengthSq() === 0 && ptr.isDown) {
      const wp = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
      v.set(wp.x - this.player.x, wp.y - this.player.y);
      if (v.length() < 6) v.set(0, 0);
    }
    if (v.lengthSq() > 0) {
      v.normalize();
      this.facing.copy(v);
      // 몸 기술 동작 중 이동속도 -30% (GDD 4.1.1)
      const sp = this.d.speed * (this.cast.busy ? 0.7 : 1) * (this.hasteT > 0 ? 1 + effectSum(this.d.effects, 'haste') : 1);
      this.player.setVelocity(v.x * sp, v.y * sp);
      if (this.heroGen) this.player.setAngle(Math.sin(this.time.now / 55) * 7);
      else this.player.anims.play(anim(this.look, 'run'), true);
      if (v.x !== 0) this.player.setFlipX(v.x < 0);
    } else {
      this.player.setVelocity(0, 0);
      if (this.heroGen) this.player.setAngle(0);
      else this.player.anims.play(anim(this.look), true);
    }
  }

  private nextWave(): void {
    this.waveSpawning = true;
    this.wave++;
    const n = Math.round(clearWaveSize(this.wave, this.col, this.run.floor) * this.d.enemyCountMult);
    const table = spawnTable(this.run.floor);
    this.events.emit('wave', this.wave + 1);
    let left = n;
    // 첫 웨이브는 곧바로, 다음 웨이브는 0.6초 숨 고르고. 여러 마리가 조금씩 나뉘어 등장
    this.time.delayedCall(this.wave === 0 ? 300 : 600, () => {
      for (let i = 0; i < n; i++)
        this.time.delayedCall(i * 70, () => {
          if (this.cleared || this.dead) return;
          let e: Enemy | null = null;
          for (let t = 0; t < 6 && !e; t++) e = this.spawn(ENEMIES[this.rng.weighted(table, (x) => x[1])[0]], waveHpMult(this.wave));
          if (e) this.spawned++;
          if (--left <= 0) this.waveSpawning = false;
        });
    });
  }

  private spawnWave(): void {
    const kind = this.kind === 'boss' || this.kind === 'elite' ? this.kind : 'battle';
    const intensity = intensityAt(kind, this.elapsed);
    this.spawnTimer = waveInterval(kind, intensity);
    const n = Math.round(waveSize(kind, this.col, intensity, this.run.floor) * (this.kind === 'boss' ? 1 : this.d.enemyCountMult));
    const table = spawnTable(this.run.floor);
    for (let i = 0; i < n; i++) if (this.spawn(ENEMIES[this.rng.weighted(table, (t) => t[1])[0]], 1)) this.spawned++;
  }

  // ───────── 스킬 (GDD 4.1.1 발동 구조) ─────────
  /** 장착한 스킬 정의 목록 */
  equippedDefs(): SkillDef[] {
    const h = this.run.hero;
    // 가문 비전 스킬은 배워야(해제) 이어받으므로 따로 발동하지 않는다 (오너 2026-12-13)
    return h.equipped.map((id) => SKILL_BY_ID[id]).filter((d): d is SkillDef => !!d && (h.skills[d.id] ?? 0) > 0);
  }

  /** 스킬 레벨 */
  skillLv(id: string): number {
    return Math.max(this.run.hero.skills[id] ?? 0, 1);
  }

  private rangeMult(def: SkillDef): number {
    let m = 1;
    for (const s of def.secondary ?? []) if (s.effect === 'range') m += this.d.stats[s.stat] * s.per;
    return m;
  }

  private dmgFor(def: SkillDef): number {
    const lv = this.skillLv(def.id);
    return skillDamage(def.base * KIND_POWER[def.kind], this.d.stats[def.stat] + this.d.atk, def.scaling, lv) * this.d.damageMult * augmentDamageMult(this.run.hero.augments[def.id], this.d.stats);
  }

  private nearest(maxDist = 260, exclude?: Set<Enemy>, from?: { x: number; y: number }): Enemy | null {
    const o = from ?? this.player;
    let best: Enemy | null = null;
    let bd = maxDist;
    for (const c of this.enemies.getChildren()) {
      const e = c as Enemy;
      if (!e.active || e.hp <= 0 || exclude?.has(e)) continue;
      const dd = Phaser.Math.Distance.Between(e.x, e.y, o.x, o.y);
      if (dd < bd) {
        bd = dd;
        best = e;
      }
    }
    return best;
  }

  private useSkills(dt: number): void {
    const defs = this.equippedDefs();
    const fired = this.cast.update(dt, defs, this.d.castSpeed, this.d.cdSpeed);
    for (const id of fired) {
      const def = SKILL_BY_ID[id];
      this.fire(def);
      this.applyItemEffectsOnCast(def);
      // 추가 효과: 시전 시 다른 스킬 쿨다운 감소
      for (const a of this.run.hero.augments[id] ?? []) if (a.type === 'cdOnCast') this.cast.reduceOthers(id, a.seconds);
      // 보조 스탯: 두 번 시전
      for (const s of def.secondary ?? []) {
        if (s.effect !== 'doubleCast') continue;
        const p = Math.min(s.max ?? 1, this.d.stats[s.stat] * s.per);
        if (this.rng.chance(p)) this.time.delayedCall(150, () => !this.cleared && !this.dead && this.fire(def));
      }
    }
  }

  /** 장비 고유 효과 (GDD 6.4) */
  private applyItemEffectsOnCast(def: SkillDef): void {
    const fx = this.d.effects;
    if (!fx.length) return;
    for (const e of fx) if (e.id === 'wave' && e.family && def.family.includes(e.family)) this.castWave(e.value, e.family);
    if (def.kind === 'spell') {
      const echo = effectSum(fx, 'echo');
      if (echo > 0 && this.rng.chance(echo)) this.time.delayedCall(180, () => !this.cleared && !this.dead && this.fire(def));
    }
  }

  private castWave(base: number, family: 'str' | 'dex' | 'int'): void {
    const reach = 54;
    const ring = this.add.image(this.player.x, this.player.y + 4, 'ring').setDepth(500).setScale(0.3).setTint(0xce93d8);
    this.tweens.add({ targets: ring, scale: reach / 30, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
    const dmg = (base + (this.d.stats[family] + this.d.atk) * 0.4) * this.d.damageMult;
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      if (Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) <= reach + e.def.radius) this.hurtEnemy(e, dmg, null);
    }
  }

  private fire(def: SkillDef): void {
    this.curSrc = def.id;
    try {
      this.fireInner(def);
    } finally {
      this.curSrc = null;
    }
  }

  private fireInner(def: SkillDef): void {
    const lv = this.skillLv(def.id);
    switch (def.behavior) {
      case 'slash':
        return this.castSlash(def, 0xffffff, 32); // 밸런스(오너 2026-12-13): 26→32
      case 'flameSlash':
        return this.castSlash(def, 0xff8a65, 36);
      case 'spin':
        return this.castSpin(def);
      case 'dagger':
        return this.castDagger(def, lv);
      case 'daggerStorm':
        return this.castDaggerStorm(def, lv);
      case 'fireball':
        return this.castFireball(def);
      case 'chain':
        return this.castChain(def, lv);
      case 'earthSplit':
        return this.castEarthSplit(def);
      case 'bladeWhirl':
        return this.castBladeWhirl(def, lv);
      case 'shadowBlade':
        return this.castShadowBlade(def, lv);
      case 'meteor':
        return this.castMeteor(def, lv);
      case 'frostNova':
        return this.castFrostNova(def, lv);
      case 'thunder':
        return this.castThunder(def, lv);
    }
  }

  /** 지연 판정에서도 '어느 스킬 피해인지'(여진 집계) 유지 */
  private withSrc(id: string, fn: () => void): void {
    if (this.cleared || this.dead) return;
    const prev = this.curSrc;
    this.curSrc = id;
    try {
      fn();
    } finally {
      this.curSrc = prev;
    }
  }

  /** 대지 가르기 (T045): 바라보는 방향으로 균열이 마디마디 뻗어 나감. 지능 보조로 길이 증가 */
  private castEarthSplit(def: SkillDef): void {
    const target = this.nearest(140);
    const dir = target ? new Phaser.Math.Vector2(target.x - this.player.x, target.y - this.player.y).normalize() : this.facing.clone().normalize();
    const origin = { x: this.player.x, y: this.player.y + 4 };
    const length = 96 * this.rangeMult(def);
    const segs = 4;
    const dmg = this.dmgFor(def);
    const hit = new Set<Enemy>();
    sfx(this, 'hit', 0.6, 0.55);
    if (settings.screenShake) this.trauma.add(0.12);
    for (let i = 0; i < segs; i++) {
      this.time.delayedCall(i * 55, () =>
        this.withSrc(def.id, () => {
          const from = (length * i) / segs;
          const to = (length * (i + 1)) / segs;
          const cx = origin.x + dir.x * (from + to) / 2;
          const cy = origin.y + dir.y * (from + to) / 2;
          const crack = this.add.rectangle(cx, cy, to - from + 4, 10, 0xd7a86e, 0.75).setRotation(dir.angle()).setDepth(4);
          this.tweens.add({ targets: crack, alpha: 0, scaleY: 1.8, duration: 380, onComplete: () => crack.destroy() });
          this.burst(cx, cy, 3, 0xbcaaa4);
          const segOrigin = { x: origin.x + dir.x * from, y: origin.y + dir.y * from };
          for (const o of [...this.enemies.getChildren()]) {
            const e = o as Enemy;
            if (!e.active || hit.has(e)) continue;
            if (inLineBand({ x: e.x, y: e.y }, segOrigin, dir, to - from, 12, e.def.radius)) {
              hit.add(e);
              this.hurtEnemy(e, dmg, dir.clone());
            }
          }
        }),
      );
    }
  }

  /** 칼바람 (T045, 힘+민첩): 주변 베기 + 사방으로 단검 */
  private castBladeWhirl(def: SkillDef, lv: number): void {
    this.castSpin(def);
    const n = 6 + lv;
    const off = this.rng.next() * Math.PI;
    const d = this.dmgFor(def) * 0.45;
    for (let i = 0; i < n; i++) {
      this.shootDagger(def, off + (i / n) * Math.PI * 2, 1);
      const p = this.projs.getLast(true) as Proj | null;
      if (p) p.dmg = d;
    }
  }

  /** 그림자 칼날 (T045): 3초 동안 용사 주위를 도는 칼날, 같은 적은 0.35초마다 */
  private castShadowBlade(def: SkillDef, lv: number): void {
    const n = shadowBladeCount(lv);
    const imgs: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < n; i++) imgs.push(this.add.image(this.player.x, this.player.y, ATLAS, 'weapon_katana').setTint(0x7e57c2).setDepth(520).setAlpha(0.9));
    this.orbits.push({ id: def.id, t: 0, life: 3, n, dmg: this.dmgFor(def), imgs, hitCd: new Map() });
    sfx(this, 'slash', 0.35, 1.4);
  }

  private updateOrbits(dt: number): void {
    if (!this.orbits.length) return;
    for (const ob of this.orbits) {
      ob.t += dt;
      const pts = orbitPoints({ x: this.player.x, y: this.player.y + 4 }, ob.n, 30, ob.t, 6);
      pts.forEach((pt, i) => {
        const img = ob.imgs[i];
        img.setPosition(pt.x, pt.y).setRotation(Math.atan2(pt.y - this.player.y - 4, pt.x - this.player.x) + Math.PI);
        img.setAlpha(ob.life - ob.t < 0.4 ? Math.max(0, (ob.life - ob.t) / 0.4) : 0.9);
      });
      for (const [e, cd] of ob.hitCd) ob.hitCd.set(e, cd - dt);
      if (this.cleared || this.dead) continue;
      this.withSrc(ob.id, () => {
        for (const o of [...this.enemies.getChildren()]) {
          const e = o as Enemy;
          if (!e.active || e.hp <= 0 || (ob.hitCd.get(e) ?? 0) > 0) continue;
          if (pts.some((pt) => Math.hypot(e.x - pt.x, e.y - pt.y) <= 9 + e.def.radius)) {
            ob.hitCd.set(e, 0.35);
            this.hurtEnemy(e, ob.dmg, null);
          }
        }
      });
    }
    for (const ob of this.orbits) if (ob.t >= ob.life) for (const img of ob.imgs) img.destroy();
    this.orbits = this.orbits.filter((ob) => ob.t < ob.life);
  }

  /** 서리 고리 (T063): 용사 주위로 퍼지는 고리 — 피해 + 둔화(보스는 약하게) */
  private castFrostNova(def: SkillDef, lv: number): void {
    const reach = 52 * this.rangeMult(def);
    const ring = this.add.image(this.player.x, this.player.y + 4, 'ring').setDepth(500).setScale(0.2).setTint(FROST_TINT);
    this.tweens.add({ targets: ring, scale: reach / 30, alpha: 0, duration: 360, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    this.burst(this.player.x, this.player.y + 4, 8, 0xe1f5fe);
    sfx(this, 'slash', 0.4, 1.7);
    const dmg = this.dmgFor(def);
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      if (!e.active || e.hp <= 0) continue;
      if (Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) > reach + e.def.radius) continue;
      const sl = frostSlow(lv, !!e.isBoss);
      e.slowT = Math.max(e.slowT ?? 0, sl.duration);
      e.slowF = sl.factor;
      this.hurtEnemy(e, dmg, null);
      if (e.active && e.hp > 0) this.restoreTint(e);
    }
  }

  /** 낙뢰 (T063): 사거리 안에서 체력 많은 적부터 번개가 떨어짐 (짧은 예고 후 판정) */
  private castThunder(def: SkillDef, lv: number): void {
    const live = this.enemies.getChildren().filter((o) => (o as Enemy).active && (o as Enemy).hp > 0) as Enemy[];
    const targets = pickStrikeTargets(live, { x: this.player.x, y: this.player.y }, 220, thunderCount(lv));
    if (!targets.length) return;
    const dmg = this.dmgFor(def);
    targets.forEach((e, i) => {
      this.time.delayedCall(i * 90, () =>
        this.withSrc(def.id, () => {
          if (!e.active || e.hp <= 0) return;
          const g = this.add.graphics().setDepth(650);
          g.lineStyle(3, 0xfff59d, 1);
          let x = e.x, y = e.y - 120;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 1; k <= 5; k++) {
            x = e.x + (k < 5 ? (this.rng.next() - 0.5) * 14 : 0);
            y = e.y - 120 + (120 * k) / 5;
            g.lineTo(x, y);
          }
          g.strokePath();
          this.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() });
          this.impactFx(e.x, e.y + 2, 14, 0xfff59d);
          sfx(this, 'hit', 0.45, 1.9);
          // 맞은 적 바로 옆(반지름 14)도 살짝 감전
          for (const o of [...this.enemies.getChildren()]) {
            const n = o as Enemy;
            if (n === e || !n.active || n.hp <= 0) continue;
            if (Phaser.Math.Distance.Between(n.x, n.y, e.x, e.y) <= 14 + n.def.radius) this.hurtEnemy(n, dmg * 0.4, null);
          }
          this.hurtEnemy(e, dmg, null);
        }),
      );
    });
  }

  /** 메테오 (T045): 적이 가장 붐비는 곳에 붉은 예고(0.7초) 뒤 낙하. 5레벨부터 2개 */
  private castMeteor(def: SkillDef, lv: number): void {
    const pts = this.enemies.getChildren().filter((o) => (o as Enemy).active && (o as Enemy).hp > 0).map((o) => ({ x: (o as Enemy).x, y: (o as Enemy).y }));
    const spot = densestPoint(pts, 40, { x: this.player.x, y: this.player.y }, 260);
    if (!spot) return;
    const r = 40;
    const drops = lv >= 5 ? [spot, { x: spot.x + (this.rng.next() - 0.5) * 80, y: spot.y + (this.rng.next() - 0.5) * 80 }] : [spot];
    const dmg = this.dmgFor(def);
    for (const at of drops) {
      const tele = this.warnCircle(at.x, at.y, r, 0.7, 0xff7043);
      const rock = this.add.image(at.x + 40, at.y - 140, 'fireball').setDepth(700).setScale(2.2);
      this.tweens.add({ targets: rock, x: at.x, y: at.y, duration: 700, ease: 'Quad.easeIn' });
      this.time.delayedCall(700, () => {
        for (const t of tele) t.destroy();
        rock.destroy();
        this.withSrc(def.id, () => {
          this.impactFx(at.x, at.y, r, 0xff7043);
          if (settings.screenShake) this.trauma.add(0.18);
          sfx(this, 'hit', 0.7, 0.5);
          for (const o of [...this.enemies.getChildren()]) {
            const e = o as Enemy;
            const v = new Phaser.Math.Vector2(e.x - at.x, e.y - at.y);
            if (v.length() <= r + e.def.radius) this.hurtEnemy(e, dmg, v.lengthSq() > 0 ? v.normalize() : null);
          }
        });
      });
    }
  }

  private castSlash(def: SkillDef, tint: number, baseReach: number): void {
    const target = this.nearest(90);
    const dir = target ? new Phaser.Math.Vector2(target.x - this.player.x, target.y - this.player.y).normalize() : this.facing.clone();
    const ang = dir.angle();
    const reach = baseReach * this.rangeMult(def);
    const fx = this.add.image(this.player.x + dir.x * 12, this.player.y + 4 + dir.y * 12, 'slash').setRotation(ang).setDepth(500).setScale(reach / 20).setTint(tint);
    this.tweens.add({ targets: fx, alpha: 0, scale: fx.scale * 1.2, duration: 180, onComplete: () => fx.destroy() });
    sfx(this, 'slash', 0.5, 0.9 + this.rng.next() * 0.2);
    const dmg = this.dmgFor(def);
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      const dx = e.x - this.player.x, dy = e.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > reach + e.def.radius) continue;
      const diff = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - ang));
      if (diff < 1.2 || dist < 10) this.hurtEnemy(e, dmg, dir);
    }
  }

  private castSpin(def: SkillDef): void {
    const reach = 36 * this.rangeMult(def);
    const ring = this.add.image(this.player.x, this.player.y + 4, 'ring').setDepth(500).setScale(0.2).setTint(0xb3e5fc);
    this.tweens.add({ targets: ring, scale: reach / 30, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
    sfx(this, 'slash', 0.6, 0.75);
    const dmg = this.dmgFor(def);
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      const v = new Phaser.Math.Vector2(e.x - this.player.x, e.y - this.player.y);
      if (v.length() <= reach + e.def.radius) this.hurtEnemy(e, dmg, v.normalize());
    }
  }

  private shootDagger(def: SkillDef, a: number, pierce: number): void {
    const p = this.projs.create(this.player.x, this.player.y + 4, 'dungeon', 'weapon_knife') as Proj;
    p.setRotation(a + Math.PI / 2).setDepth(400);
    p.body!.setSize(6, 6);
    p.setVelocity(Math.cos(a) * 260, Math.sin(a) * 260);
    Object.assign(p, { dmg: this.dmgFor(def), pierce, kind: 'dagger', life: 1.0, hitSet: new Set(), skillId: def.id });
  }

  private castDagger(def: SkillDef, lv: number): void {
    const target = this.nearest();
    if (!target) return;
    const count = 2 + Math.floor(lv / 2); // 다단 히트
    const baseAng = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    for (let i = 0; i < count; i++) this.time.delayedCall(i * 60, () => !this.dead && !this.cleared && this.shootDagger(def, baseAng + (this.rng.next() - 0.5) * 0.25, lv >= 3 ? 2 : 1));
  }

  private castDaggerStorm(def: SkillDef, lv: number): void {
    const n = 8 + lv * 2;
    for (let i = 0; i < n; i++) this.shootDagger(def, (i / n) * Math.PI * 2, 1);
  }

  private castFireball(def: SkillDef): void {
    const target = this.nearest(240);
    if (!target) return;
    const a = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    const p = this.projs.create(this.player.x, this.player.y, 'fireball') as Proj;
    p.setDepth(400);
    p.setVelocity(Math.cos(a) * 170, Math.sin(a) * 170);
    Object.assign(p, { dmg: this.dmgFor(def), pierce: 0, kind: 'fireball', life: 2, hitSet: new Set(), skillId: def.id });
  }

  private castChain(def: SkillDef, lv: number): void {
    let from: { x: number; y: number } = { x: this.player.x, y: this.player.y };
    const hit = new Set<Enemy>();
    const dmg = this.dmgFor(def);
    const g = this.add.graphics().setDepth(600);
    g.lineStyle(2, 0xb3e5fc, 1);
    for (let i = 0; i < 3 + lv; i++) {
      const e = this.nearest(i === 0 ? 200 : 90, hit, from);
      if (!e) break;
      g.lineBetween(from.x, from.y, e.x, e.y);
      hit.add(e);
      this.hurtEnemy(e, dmg * Math.pow(0.85, i), null);
      from = { x: e.x, y: e.y };
    }
    this.tweens.add({ targets: g, alpha: 0, duration: 180, onComplete: () => g.destroy() });
    if (hit.size) sfx(this, 'hit', 0.4, 1.6);
  }

  // ───────── 여러 명 적중 → 주변 지속 피해 ─────────
  private registerHit(src: string): void {
    const w = (this.hitWin[src] ??= { n: 0, t: 0, done: false });
    if (w.t <= 0) {
      w.n = 0;
      w.done = false;
      w.t = 0.45; // 한 번 시전으로 보는 시간 창
    }
    w.n++;
    if (w.done) return;
    const def = SKILL_BY_ID[src];
    if (!def) return;
    let started = false;
    for (const a of this.run.hero.augments[src] ?? []) {
      if (a.type === 'hitField' && w.n >= a.threshold) {
        this.startField(a.seconds, this.dmgFor(def) * a.power);
        started = true;
      }
    }
    for (const e of this.d.effects) {
      if (e.id === 'hitField' && w.n >= 5) {
        this.startField(3, (e.value + (this.d.stats[e.family ?? 'str'] + this.d.atk) * 0.3) * this.d.damageMult);
        started = true;
      }
    }
    if (started) w.done = true;
  }

  private startField(seconds: number, dps: number): void {
    this.fields.push({ t: seconds, dps, tick: 0 });
    if (!this.fieldFx) {
      this.fieldFx = this.add.circle(this.player.x, this.player.y + 4, 64, 0xb388ff, 0.14).setDepth(5).setStrokeStyle(1, 0xb388ff, 0.6);
      this.tweens.add({ targets: this.fieldFx, alpha: 0.6, yoyo: true, repeat: -1, duration: 250 });
    }
  }

  private updateHitFields(dt: number): void {
    for (const w of Object.values(this.hitWin)) w.t -= dt;
    if (!this.fields.length) return;
    this.fieldFx?.setPosition(this.player.x, this.player.y + 4);
    for (const f of this.fields) {
      f.t -= dt;
      f.tick -= dt;
      if (f.tick > 0) continue;
      f.tick = 0.5;
      for (const o of [...this.enemies.getChildren()]) {
        const e = o as Enemy;
        if (Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) <= 64 + e.def.radius) this.hurtEnemy(e, f.dps * 0.5, null);
      }
    }
    this.fields = this.fields.filter((f) => f.t > 0);
    if (!this.fields.length && this.fieldFx) {
      this.tweens.killTweensOf(this.fieldFx);
      this.fieldFx.destroy();
      this.fieldFx = null;
    }
  }

  private onProjHit(p: Proj, e: Enemy): void {
    if (!p.active || !e.active || p.hitSet.has(e)) return;
    this.curSrc = p.skillId;
    try {
      this.onProjHitInner(p, e);
    } finally {
      this.curSrc = null;
    }
  }

  private onProjHitInner(p: Proj, e: Enemy): void {
    p.hitSet.add(e);
    if (p.kind === 'fireball') {
      const def = SKILL_BY_ID[p.skillId];
      const reach = 24 * this.rangeMult(def); // 밸런스(오너: 광역기 너무 셈) 34→24
      const boom = this.add.circle(p.x, p.y, reach, 0xff7043, 0.45).setDepth(450);
      this.tweens.add({ targets: boom, alpha: 0, scale: 1.3, duration: 250, onComplete: () => boom.destroy() });
      for (const o of [...this.enemies.getChildren()]) {
        const t = o as Enemy;
        if (Phaser.Math.Distance.Between(t.x, t.y, p.x, p.y) <= reach + t.def.radius) this.hurtEnemy(t, p.dmg, null);
      }
      p.destroy();
      return;
    }
    const body = p.body as Phaser.Physics.Arcade.Body;
    this.hurtEnemy(e, p.dmg, body.velocity.clone().normalize());
    if (p.pierce-- <= 0) p.destroy();
  }

  private updateProjs(dt: number): void {
    for (const o of [...this.projs.getChildren()]) {
      const p = o as Proj;
      p.life -= dt;
      if (p.life <= 0) p.destroy();
    }
  }

  // ───────── 적 ─────────
  private updateEnemies(dt: number): void {
    for (const o of this.enemies.getChildren()) {
      const e = o as Enemy;
      if (!e.active || e.hp <= 0) continue;
      e.hitCd -= dt;
      if (e.slowT! > 0) {
        e.slowT! -= dt;
        if (e.slowT! <= 0) this.restoreTint(e);
      }
      // 정지 그림 몹은 움직일 때 좌우로 뒤뚱
      if (e.genArt && !e.isBoss) e.setAngle(e.body && e.body.velocity.lengthSq() > 4 ? Math.sin(this.time.now / 70 + e.wob!) * 8 : 0);
      if (this.cleared) {
        e.setVelocity(0, 0);
        continue;
      }
      if (e.isBoss) {
        this.bossLogic(e, dt);
        continue;
      }
      if (e.hitCd > 0.15) continue;
      if (e.def.ranged) {
        this.rangedLogic(e, dt);
        continue;
      }
      if (e.def.charge && e.chg) {
        this.chargeLogic(e, dt);
        continue;
      }
      if (e.fleeT! > 0) {
        this.thiefFlee(e, dt);
        continue;
      }
      this.physics.moveToObject(e, this.player, this.spd(e));
      this.steerAround(e);
      this.faceEnemy(e, this.player.x);
      e.setDepth(e.y);
    }
    this.updateBossShots();
    if (this.cleared && this.enemyShots.countActive()) this.enemyShots.clear(true, true);
  }

  private updateHpBar(): void {
    const x = this.player.x, y = this.player.y + 17;
    const ratio = Phaser.Math.Clamp(this.run.hero.hp / Math.max(1, this.d.maxHp), 0, 1);
    this.hpBg.setPosition(x, y);
    this.hpFg.setPosition(x - 10, y).setSize(20 * ratio, 2).setFillStyle(ratio > 0.5 ? 0x66bb6a : ratio > 0.25 ? 0xffca28 : 0xff5370);
    this.hpBg.setStrokeStyle(1, 0x000000);
    // 실드: 체력 바 위 얇은 푸른 바, 길이 = 실드/최대 체력 (오너 2026-12-14)
    const sr = Phaser.Math.Clamp(this.shield / Math.max(1, this.d.maxHp), 0, 1);
    this.shFg.setPosition(x - 10, y - 2).setSize(20 * sr, 1).setVisible(sr > 0);
  }

  /** 돌진형 (T076): 추적 → 사거리 안이면 붉게 멈칫(예고선) → 직선 돌진 → 빈틈 */
  private chargeLogic(e: Enemy, dt: number): void {
    const cfg = e.def.charge!;
    const st = e.chg!;
    const d = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y);
    const ev = stepCharge(st, dt, d, cfg);
    e.setDepth(e.y);
    if (ev === 'windup') {
      e.chgDir = new Phaser.Math.Vector2(this.player.x - e.x, this.player.y - e.y).normalize();
      const len = cfg.range * 1.4;
      e.chgLine?.destroy();
      e.chgLine = this.add.rectangle(e.x, e.y + 4, len, 6, 0xff1744, 0.22).setOrigin(0, 0.5).setRotation(e.chgDir.angle()).setDepth(5);
      this.tweens.add({ targets: e.chgLine, alpha: 0.5, yoyo: true, repeat: -1, duration: 110 });
      e.setTint(0xff8a80);
      this.faceEnemy(e, this.player.x);
    } else if (ev === 'dash') {
      this.endChargeFx(e);
      e.setVelocity(e.chgDir!.x * cfg.speed, e.chgDir!.y * cfg.speed);
    } else if (ev === 'end') e.setVelocity(0, 0);
    if (st.phase === 'chase') {
      this.physics.moveToObject(e, this.player, this.spd(e));
      this.faceEnemy(e, this.player.x);
    } else if (st.phase !== 'dash') e.setVelocity(0, 0);
  }

  private endChargeFx(e: Enemy): void {
    e.chgLine?.destroy();
    e.chgLine = undefined;
    if (e.shielded) return;
    if (e.def.tint) e.setTint(e.def.tint);
    else e.clearTint();
  }

  /** 도둑형: 금화를 들고 플레이어 반대쪽으로 달아나다가 시간이 지나면 사라짐 */
  private thiefFlee(e: Enemy, dt: number): void {
    e.fleeT! -= dt;
    const a = Math.atan2(e.y - this.player.y, e.x - this.player.x);
    const v = this.spd(e) * THIEF_FLEE_SPEED;
    e.setVelocity(Math.cos(a) * v, Math.sin(a) * v);
    this.faceEnemy(e, e.x + Math.cos(a));
    e.setDepth(e.y);
    if (e.fleeT! > 0) return;
    // 놓침: 금화와 함께 사라짐
    this.floatText(e.x, e.y - 12, `금화 ${e.stolen}을(를) 들고 도망쳤다`, '#ffcc80');
    e.hp = 0;
    e.body!.enable = false;
    this.tweens.add({ targets: e, alpha: 0, duration: 300, onComplete: () => e.destroy() });
  }

  /** 도둑형 접촉: 금화를 훔치고 달아나기 시작 (한 번만) */
  private thiefSteal(e: Enemy): void {
    if (e.stolen! > 0 || e.fleeT! > 0) return;
    const amt = stealAmount(this.run.gold, this.run.floor);
    if (amt <= 0) return;
    this.run.gold -= amt;
    e.stolen = amt;
    e.fleeT = THIEF_FLEE_TIME;
    e.setTint(0xffd54f);
    sfx(this, 'coins', 0.5, 1.3);
    this.floatText(e.x, e.y - 12, `금화 -${amt} 도둑!`, '#ffd54f');
  }

  /** 원거리형: 사거리 안이면 멈춰서 투사체, 너무 가까우면 물러남 (T070) */
  private rangedLogic(e: Enemy, dt: number): void {
    const r = e.def.ranged!;
    const d = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y);
    if (d > r.range) this.physics.moveToObject(e, this.player, this.spd(e));
    else if (d < r.range * 0.5) {
      const a = Math.atan2(e.y - this.player.y, e.x - this.player.x);
      e.setVelocity(Math.cos(a) * this.spd(e) * 0.8, Math.sin(a) * this.spd(e) * 0.8);
    } else e.setVelocity(0, 0);
    this.faceEnemy(e, this.player.x);
    e.setDepth(e.y);
    e.special -= dt;
    if (e.special <= 0 && d <= r.range * 1.1) {
      e.special = r.cd * (0.8 + this.rng.next() * 0.4);
      this.fireEnemyShot(e, r);
    }
  }

  private fireEnemyShot(e: Enemy, r: NonNullable<EnemyDef['ranged']>): void {
    const key = genKey(r.proj);
    const ang = Math.atan2(this.player.y - e.y, this.player.x - e.x);
    const s = this.enemyShots.create(e.x, e.y, this.textures.exists(key) ? key : 'boss_shot') as Phaser.Physics.Arcade.Image & { dmg: number; src: string };
    if (this.textures.exists(key)) s.setDisplaySize(10, 10);
    s.setDepth(460).setRotation(ang);
    (s.body as Phaser.Physics.Arcade.Body).setCircle(Math.min(s.width, s.height) / 2.5);
    s.setVelocity(Math.cos(ang) * r.speed, Math.sin(ang) * r.speed);
    s.dmg = e.dmg * 0.8;
    s.src = e.def.name;
    this.time.delayedCall(3500, () => s.active && s.destroy());
  }

  /** 전용 시트는 프레임 크기(48/64)가 동작마다 달라 — 캐릭터는 프레임 가운데에 있으므로 판정 원을 중심 기준으로 맞춘다 */
  private fitSheetBody(e: Enemy): void {
    if (!e.def.sheet || !e.body) return;
    const w = e.frame.width;
    (e.body as Phaser.Physics.Arcade.Body).setOffset(w / 2 - e.def.radius, w / 2 + 6 - e.def.radius);
  }

  /** 아틀라스 적은 오른쪽, 전용 시트 보스는 왼쪽을 보고 그려져 있음 */
  private faceEnemy(e: Enemy, targetX: number): void {
    e.setFlipX(e.def.sheet ? targetX > e.x : targetX < e.x);
  }

  // ───────── 보스 (T010: 패턴 선택은 logic/boss.ts, 여기는 연출만) ─────────
  private bossLogic(b: Enemy, dt: number): void {
    b.setDepth(b.y);
    this.fitSheetBody(b);
    const st = this.bossSt;
    const ratio = b.hp / b.maxHp;
    const phase = bossPhase(this.bossCfg, ratio);
    if (enteredPhase2(this.bossCfg, st.ratio, ratio)) this.bossEnrage(b);
    st.ratio = ratio;
    if (st.charging > 0) {
      st.charging -= dt;
      if (st.charging <= 0) {
        b.setVelocity(0, 0);
        st.busy = 0.45; // 돌진 후 빈틈
        this.playBoss(b, 'idle');
      }
      return;
    }
    if (st.busy > 0) {
      st.busy -= dt;
      b.setVelocity(0, 0);
      if (st.busy <= 0 && st.action) {
        const a = st.action;
        st.action = null;
        this.clearTele();
        this.runBossAction(b, a, phase);
      }
      return;
    }
    this.physics.moveToObject(b, this.player, this.spd(b) * (phase === 2 ? 1.25 : 1));
    this.faceEnemy(b, this.player.x);
    this.playBoss(b, 'run');
    this.bossBrain.timer -= dt;
    if (this.bossBrain.timer > 0) return;
    const minions = this.enemies.countActive() - 1;
    const distance = Phaser.Math.Distance.Between(b.x, b.y, this.player.x, this.player.y);
    const pattern = chooseBossPattern(this.rng, this.bossCfg, this.bossBrain, { hpRatio: b.hp / b.maxHp, distance, minions });
    b.setVelocity(0, 0);
    if (pattern === 'charge') {
      const dir = new Phaser.Math.Vector2(this.player.x - b.x, this.player.y - b.y).normalize();
      const len = this.bossCfg.charge.speed * this.bossCfg.charge.duration;
      const line = this.add.rectangle(b.x, b.y, len, 10, 0xff1744, 0.28).setOrigin(0, 0.5).setRotation(dir.angle()).setDepth(5);
      this.tweens.add({ targets: line, alpha: 0.55, yoyo: true, repeat: -1, duration: 120 });
      st.tele.push(line);
      b.setTint(0xff8a80);
      this.faceEnemy(b, this.player.x);
      this.playBoss(b, 'idle');
      st.busy = byPhase(this.bossCfg.charge.telegraph, phase);
      st.action = { kind: 'charge', dx: dir.x, dy: dir.y };
    } else if (pattern === 'ring') {
      const glow = this.add.circle(b.x, b.y, 10, 0x7e57c2, 0.35).setDepth(5);
      this.tweens.add({ targets: glow, scale: 3, alpha: 0.1, duration: this.bossCfg.ring.windup * 1000 });
      st.tele.push(glow);
      this.playBoss(b, 'cast');
      st.busy = this.bossCfg.ring.windup;
      st.action = { kind: 'ring', waves: byPhase(this.bossCfg.ring.waves, phase), offset: this.rng.next() * Math.PI };
    } else if (pattern === 'zone' && this.bossCfg.zone) {
      const z = this.bossCfg.zone;
      const spots = zoneSpots(this.rng, byPhase(z.count, phase), { x: this.player.x, y: this.player.y }, z.spread, z.radius, { x0: 20, y0: 36, x1: WORLD_W - 20, y1: WORLD_H - 20 });
      const tele = byPhase(z.telegraph, phase);
      for (const p of spots) st.tele.push(...this.warnCircle(p.x, p.y, z.radius, tele, 0xff5252));
      this.playBoss(b, 'cast');
      st.busy = tele;
      st.action = { kind: 'zone', spots, radius: z.radius };
    } else if (pattern === 'slam' && this.bossCfg.slam) {
      const sl = this.bossCfg.slam;
      const tele = byPhase(sl.telegraph, phase);
      st.tele.push(...this.warnCircle(b.x, b.y, sl.radius, tele, 0xffa040));
      b.setTint(0xffcc80);
      this.faceEnemy(b, this.player.x);
      this.playBoss(b, 'idle');
      st.busy = tele;
      st.action = { kind: 'slam', x: b.x, y: b.y, radius: sl.radius };
    } else if (pattern === 'cross' && this.bossCfg.cross) {
      const c = this.bossCfg.cross;
      const lines = byPhase(c.lines, phase);
      // 십자는 상하좌우 또는 대각선 중 하나 (번갈아 헷갈리게), 팔방은 고정
      const angles = crossAngles(lines, lines <= 4 && this.rng.chance(0.5) ? Math.PI / 4 : 0);
      for (const a of angles) {
        const line = this.add.rectangle(b.x, b.y, c.length, c.width, 0xff1744, 0.3).setOrigin(0, 0.5).setRotation(a).setDepth(5);
        this.tweens.add({ targets: line, alpha: 0.6, yoyo: true, repeat: -1, duration: 110 });
        st.tele.push(line);
      }
      this.playBoss(b, 'cast');
      st.busy = byPhase(c.telegraph, phase);
      st.action = { kind: 'cross', x: b.x, y: b.y, angles };
    } else {
      const n = byPhase(this.bossCfg.summon.count, phase);
      const spots = ringAngles(n, this.rng.next() * Math.PI).map((a) => ({
        x: Phaser.Math.Clamp(b.x + Math.cos(a) * 40, 24, WORLD_W - 24),
        y: Phaser.Math.Clamp(b.y + Math.sin(a) * 32, 40, WORLD_H - 24),
      }));
      for (const p of spots) {
        const mark = this.add.ellipse(p.x, p.y + 4, 16, 6, 0x9575cd, 0.5).setDepth(4);
        this.tweens.add({ targets: mark, scaleX: 1.4, alpha: 0.9, yoyo: true, repeat: -1, duration: 160 });
        st.tele.push(mark);
      }
      this.playBoss(b, 'cast');
      st.busy = 0.8;
      st.action = { kind: 'summon', spots };
    }
  }

  private runBossAction(b: Enemy, a: BossAction, phase: 1 | 2): void {
    const st = this.bossSt;
    if (b.def.tint) b.setTint(b.def.tint);
    else b.clearTint();
    if (a.kind === 'charge') {
      b.setVelocity(a.dx * this.bossCfg.charge.speed, a.dy * this.bossCfg.charge.speed);
      st.charging = this.bossCfg.charge.duration;
      this.playBoss(b, 'slash');
      sfx(this, 'slash', 0.6, 0.6);
    } else if (a.kind === 'ring') {
      const speed = byPhase(this.bossCfg.ring.speed, phase);
      for (const ang of ringAngles(byPhase(this.bossCfg.ring.bullets, phase), a.offset)) this.fireBossShot(b.x, b.y, ang, speed);
      sfx(this, 'hit', 0.5, 0.5);
      if (a.waves > 1) {
        // 다음 웨이브는 탄 사이로 엇갈리게
        st.busy = 0.35;
        st.action = { kind: 'ring', waves: a.waves - 1, offset: a.offset + Math.PI / byPhase(this.bossCfg.ring.bullets, phase) };
      }
    } else if (a.kind === 'zone') {
      const name = `${b.def.name}의 낙하 공격`;
      let hit = false;
      for (const p of a.spots) {
        this.impactFx(p.x, p.y, a.radius, 0xff7043);
        if (!hit && inCircle(this.player, p, a.radius, 3)) hit = true;
      }
      sfx(this, 'hit', 0.6, 0.4);
      this.feel('small', false);
      if (hit) this.takeHit(b.dmg * 0.8, name, false);
    } else if (a.kind === 'slam') {
      this.playBoss(b, 'slash');
      this.impactFx(a.x, a.y, a.radius, 0xffa040);
      sfx(this, 'slash', 0.7, 0.4);
      this.feel('medium', false);
      if (inCircle(this.player, a, a.radius, 3)) this.takeHit(b.dmg * 1.1, `${b.def.name}의 내려찍기`, false);
    } else if (a.kind === 'cross') {
      const c = this.bossCfg.cross!;
      for (const ang of a.angles) {
        const beam = this.add.rectangle(a.x, a.y, c.length, c.width, 0xffeb3b, 0.85).setOrigin(0, 0.5).setRotation(ang).setDepth(470).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: beam, alpha: 0, scaleY: 0.3, duration: 280, onComplete: () => beam.destroy() });
      }
      sfx(this, 'hit', 0.7, 0.3);
      this.feel('small', false);
      if (hitByBeams(this.player, a, a.angles, c.length, c.width + 6)) this.takeHit(b.dmg * 0.75, `${b.def.name}의 광선`, false);
    } else {
      const minion = ENEMIES[this.bossCfg.summon.minion] ?? ENEMIES[spawnTable(Math.min(this.run.floor, 4))[0][0]];
      for (const p of a.spots) this.spawn(minion, 1, p.x, p.y);
    }
  }

  /** 보스 애니메이션 (전용 시트가 있을 때만; 아틀라스 보스는 run만 있음) */
  private playBoss(b: Enemy, kind: 'idle' | 'run' | 'slash' | 'cast'): void {
    if (!b.def.sheet) return;
    const key = `${b.def.anim}_${kind}`;
    if (!this.anims.exists(key)) return;
    const cur = b.anims.currentAnim?.key;
    // 일회성 동작(베기·시전)이 재생 중이면 걷기로 덮지 않음
    if (kind === 'run' && cur && (cur.endsWith('_slash') || cur.endsWith('_cast')) && b.anims.isPlaying) return;
    b.play(key, true);
  }

  /** 2페이즈 진입 연출: 붉게 번쩍 + '격노!' + 잠깐 멈췄다가 다음 패턴을 바로 */
  private bossEnrage(b: Enemy): void {
    this.floatText(b.x, b.y - b.displayHeight / 2 - 8, '격노!', '#ff5252');
    this.cameras.main.flash(220, 255, 60, 60);
    this.feel('large', false);
    this.tweens.add({ targets: b, scale: b.scale * 1.12, yoyo: true, duration: 160, repeat: 1 });
    this.bossBrain.timer = Math.min(this.bossBrain.timer, 0.9);
  }

  /** 바닥 경고 원 (생성 그림 gen:fx_warning_circle 있으면 물들여 쓰고, 없으면 원). 예고 시간 동안 안쪽이 차오름 */
  private warnCircle(x: number, y: number, r: number, time: number, color: number): Phaser.GameObjects.GameObject[] {
    const ring: Phaser.GameObjects.Image | Phaser.GameObjects.Arc = hasGen(this, 'fx_warning_circle')
      ? this.add.image(x, y, genKey('fx_warning_circle')).setDisplaySize(r * 2, r * 2).setTint(color).setAlpha(0.75).setDepth(4)
      : this.add.circle(x, y, r, color, 0.14).setStrokeStyle(1, color, 0.9).setDepth(4);
    const fill = this.add.circle(x, y, r, color, 0.3).setDepth(4).setScale(0.05);
    this.tweens.add({ targets: fill, scale: 1, duration: time * 1000, ease: 'Sine.easeIn' });
    return [ring, fill];
  }

  /** 장판·내려찍기 터짐 */
  private impactFx(x: number, y: number, r: number, color: number): void {
    const boom = this.add.circle(x, y, r, color, 0.6).setDepth(465).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: boom, alpha: 0, scale: 1.25, duration: 260, onComplete: () => boom.destroy() });
    this.burst(x, y, 6, color);
  }

  private clearTele(): void {
    for (const t of this.bossSt.tele) t.destroy();
    this.bossSt.tele = [];
  }

  private fireBossShot(x: number, y: number, ang: number, speed: number): void {
    const s = this.bossShots.get(x, y) as Phaser.Physics.Arcade.Image | null;
    if (!s) return;
    s.enableBody(true, x, y, true, true);
    s.setDepth(460);
    (s.body as Phaser.Physics.Arcade.Body).setCircle(3, 1, 1);
    s.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
  }

  private updateBossShots(): void {
    for (const o of this.bossShots.getChildren()) {
      const s = o as Phaser.Physics.Arcade.Image;
      if (!s.active) continue;
      if (this.cleared || s.x < -8 || s.y < -8 || s.x > WORLD_W + 8 || s.y > WORLD_H + 8) s.disableBody(true, true);
    }
  }

  private onBossShot(s: Phaser.Physics.Arcade.Image): void {
    if (!s.active || this.invuln > 0 || this.dead || this.cleared) return;
    s.disableBody(true, true);
    const dmg = (this.boss?.dmg ?? 10) * 0.6;
    this.takeHit(dmg, this.boss?.def.name ?? '보스의 탄막', true);
  }

  private onTouch(e: Enemy): void {
    if (this.invuln > 0 || this.dead || this.cleared || e.hp <= 0) return;
    // 회피 (보스 돌진은 회피 불가)
    const charging = !!e.isBoss && this.bossSt.charging > 0;
    if (e.def.behavior === 'thief' && !e.isElite) this.thiefSteal(e);
    this.takeHit(e.dmg, e.def.name, !charging);
  }

  /** 플레이어 피격 공통 처리 (접촉·탄막) */
  private takeHit(rawDmg: number, source: string, dodgeable: boolean): void {
    if (this.invuln > 0 || this.dead || this.cleared) return;
    if (dodgeable && this.rng.chance(this.d.evasion)) {
      this.invuln = 0.2;
      this.floatText(this.player.x, this.player.y - 12, '회피', '#80deea');
      this.counterAttack();
      return;
    }
    // 방어력(한 대당 절대치) → 피해 감소(곱연산), 최소 1 (오너)
    let dmg = Math.max(1, (rawDmg - this.d.def) * this.d.takenMult);
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, dmg);
      this.shield -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) this.floatText(this.player.x, this.player.y - 20, `보호막 -${Math.round(absorbed)}`, '#b3e5fc');
      if (dmg <= 0) {
        this.invuln = 0.6;
        return;
      }
    }
    const h = this.run.hero;
    h.hp -= dmg;
    this.lastHitBy = source;
    this.invuln = 0.6;
    sfx(this, 'hurt', 0.8);
    // 피격 흔들림 (오너: 멀미 — 진폭 아주 작게, 연속 피격 시 0.5초에 한 번만). 큰 한 방(최대 HP 20%↑)은 히트스톱까지
    if (this.elapsed - this.lastShake > 0.5) {
      this.lastShake = this.elapsed;
      this.feel(dmg >= this.d.maxHp * 0.2 ? 'large' : 'medium', false);
    }
    this.player.setTintFill(0xffffff);
    this.time.delayedCall(80, () => this.player.clearTint());
    this.damageNumber(this.player.x, this.player.y - 12, damageNumberStyle(dmg, { toPlayer: true }));
    // 최후의 기도: 방마다 한 번, HP 30% 이하일 때 회복 (GDD 4.0 조건부 치료)
    const pray = h.skills.lastPrayer ?? 0;
    if (pray > 0 && !this.prayerUsed && h.hp > 0 && h.hp <= this.d.maxHp * 0.3) {
      this.prayerUsed = true;
      this.heal(this.d.maxHp * (0.1 + 0.05 * (pray - 1)), '최후의 기도');
    }
    // 길 잃은 요정 (이벤트 T072): 쓰러지는 순간 한 번 되살림
    if (h.hp <= 0 && h.fairy) {
      h.fairy = false;
      h.hp = Math.max(1, Math.round(this.d.maxHp * 0.3));
      this.invuln = 1.5;
      const ring = this.add.circle(this.player.x, this.player.y, 30, 0xfff59d, 0.45).setDepth(450);
      this.tweens.add({ targets: ring, alpha: 0, scale: 2.2, duration: 600, onComplete: () => ring.destroy() });
      this.floatText(this.player.x, this.player.y - 24, '요정이 되살렸다!', '#fff59d');
      return;
    }
    if (h.hp <= 0) this.die();
  }

  /** 장비 효과 '반격': 회피 시 주변 피해 */
  private counterAttack(): void {
    for (const e of this.d.effects) {
      if (e.id !== 'counter') continue;
      const dmg = (e.value + (this.d.stats[e.family ?? 'dex'] + this.d.atk) * 0.4) * this.d.damageMult;
      const ring = this.add.circle(this.player.x, this.player.y + 4, 44, 0x80deea, 0.3).setDepth(450);
      this.tweens.add({ targets: ring, alpha: 0, scale: 1.2, duration: 220, onComplete: () => ring.destroy() });
      for (const o of [...this.enemies.getChildren()]) {
        const t = o as Enemy;
        if (Phaser.Math.Distance.Between(t.x, t.y, this.player.x, this.player.y) <= 44 + t.def.radius) this.hurtEnemy(t, dmg, null);
      }
    }
  }

  /** 장비 효과 '광기'(HP 50% 이하)·'선제'(방 시작 6초) 피해 배율 */
  private effectDamageMult(): number {
    let m = 1;
    if (this.run.hero.hp <= this.d.maxHp * 0.5) m *= 1 + effectSum(this.d.effects, 'berserk');
    if (this.elapsed < 6) m *= 1 + effectSum(this.d.effects, 'opening');
    return m;
  }

  private heal(amount: number, label: string): void {
    const h = this.run.hero;
    const before = h.hp;
    h.hp = Math.min(this.d.maxHp, h.hp + amount);
    const got = Math.round(h.hp - before);
    if (got > 0) this.floatText(this.player.x, this.player.y - 20, `+${got} ${label}`, '#a5d6a7');
  }

  /** 이동 속도 (서리 고리 둔화 반영) */
  private spd(e: Enemy): number {
    return e.def.speed * (e.slowT! > 0 ? e.slowF ?? 1 : 1);
  }

  /** 원래 색으로 (둔화 중이면 서리색) */
  private restoreTint(e: Enemy): void {
    if (e.shielded) return;
    if (e.slowT! > 0) e.setTint(FROST_TINT);
    else if (e.def.tint) e.setTint(e.def.tint);
    else e.clearTint();
  }

  hurtEnemy(e: Enemy, dmg: number, knock: Phaser.Math.Vector2 | null): void {
    if (!e.active || e.hp <= 0) return;
    if (e.shielded) return void this.floatText(e.x, e.y - 10, '무적', '#90a4ae');
    const crit = this.rng.chance(0.05);
    const amount = Math.max(1, Math.round(dmg * this.effectDamageMult() * (crit ? 1.8 : 1)));
    e.hp -= amount;
    if (this.curSrc) this.registerHit(this.curSrc);
    this.damageNumber(e.x, e.y - 10, damageNumberStyle(amount, { crit, share: amount / Math.max(1, e.maxHp) }));
    this.squash(e, crit ? 0.35 : 0.2);
    if (crit) this.feel('small');
    e.setTintFill(0xffffff);
    this.time.delayedCall(60, () => e.active && this.restoreTint(e));
    const kb = knock ? knockbackMult({ isBoss: e.isBoss, isElite: e.isElite, scale: e.def.scale }) : 0;
    if (knock && kb > 0) {
      e.setVelocity(knock.x * KNOCKBACK_SPEED * kb, knock.y * KNOCKBACK_SPEED * kb);
      e.hitCd = 0.3;
    }
    if (e.hp <= 0) this.killEnemy(e);
    else sfx(this, 'hit', 0.25, 1.2);
  }

  private killEnemy(e: Enemy): void {
    this.kills++;
    recordKill(state.legacy, e.def.id);
    if (effectSum(this.d.effects, 'haste') > 0) this.hasteT = 2;
    sfx(this, 'hit', 0.4, 0.8);
    const def = e.def;
    // 처치 파편 + 정예·보스 처치는 히트스톱·흔들림
    this.burst(e.x, e.y, e.isBoss ? 36 : e.isElite ? 20 : 5, def.tint ?? 0xffffff);
    if (e.isBoss || e.isElite) this.feel('large');
    this.dropPickup(e.x, e.y, 'xp', enemyXp(def.xp, this.run.floor));
    if (this.rng.chance(0.18 * this.d.soulMult)) this.dropPickup(e.x + 4, e.y, 'soul', 1);
    if (this.rng.chance(0.25)) this.dropPickup(e.x - 4, e.y, 'gold', Math.max(1, Math.round(this.rng.int(1, 3) * this.d.goldMult)));
    if (e.isBoss) {
      for (let i = 0; i < 15; i++) this.dropPickup(e.x + this.rng.int(-30, 30), e.y + this.rng.int(-30, 30), 'soul', 1);
      for (let i = 0; i < 8; i++) this.dropPickup(e.x + this.rng.int(-30, 30), e.y + this.rng.int(-30, 30), 'gold', 5);
    }
    if (e.isElite) for (let i = 0; i < 3; i++) this.dropPickup(e.x + this.rng.int(-12, 12), e.y + this.rng.int(-12, 12), 'soul', 1);
    // 장비 효과 '폭발': 처치 시 확률 폭발
    const burst = effectSum(this.d.effects, 'deathBurst');
    if (burst > 0 && this.rng.chance(burst)) {
      const x = e.x, y = e.y;
      const boom = this.add.circle(x, y, 26, 0xff7043, 0.4).setDepth(450);
      this.tweens.add({ targets: boom, alpha: 0, scale: 1.3, duration: 220, onComplete: () => boom.destroy() });
      const st = this.d.stats;
      const dmg = (8 + (st.str + st.dex + st.int + this.d.atk) * 0.15) * this.d.damageMult;
      this.time.delayedCall(0, () => {
        for (const o of [...this.enemies.getChildren()]) {
          const t = o as Enemy;
          if (t !== e && Phaser.Math.Distance.Between(t.x, t.y, x, y) <= 26 + t.def.radius) this.hurtEnemy(t, dmg, null);
        }
      });
    }
    // 도둑: 훔친 금화 돌려받기
    if (e.stolen! > 0) {
      const back = e.stolen!;
      e.stolen = 0;
      this.dropPickup(e.x, e.y - 4, 'gold', back);
      this.floatText(e.x, e.y - 18, `금화 ${back} 되찾음`, '#ffd54f');
    }
    this.endChargeFx(e);
    // 분열: 새끼 몹 (다음 틱에 — 물리 처리 중 생성 방지)
    if (def.split && !e.isBoss) {
      const kid = ENEMIES[def.split.into];
      const x = e.x, y = e.y;
      if (kid) this.huntPending++;
      if (kid) this.time.delayedCall(0, () => {
        this.huntPending--;
        if (this.cleared || this.dead) return;
        for (const o of splitOffsets(def.split!.count)) {
          const c = this.spawn(kid, 1, Phaser.Math.Clamp(x + o.x, 24, WORLD_W - 24), Phaser.Math.Clamp(y + o.y, 40, WORLD_H - 24));
          if (c) {
            c.setAlpha(1);
            c.hitCd = 0.35;
            c.setVelocity(o.x * 12, o.y * 12);
          }
        }
      });
    }
    // 피의 맹세: 정예·보스 처치 시 회복
    const oath = this.run.hero.skills.bloodOath ?? 0;
    if (oath > 0 && (e.isBoss || e.isElite)) this.heal(this.d.maxHp * 0.04 * oath, '피의 맹세');
    e.body!.enable = false;
    e.squashTw?.stop();
    e.squashTw = undefined;
    if (e.baseS) e.setScale(e.baseS);
    if (e.isBoss && def.sheet && this.anims.exists(`${def.anim}_death`)) {
      e.setVelocity(0, 0);
      e.play(`${def.anim}_death`);
      this.tweens.add({ targets: e, alpha: 0, delay: 1100, duration: 500, onComplete: () => e.destroy() });
    } else this.tweens.add({ targets: e, alpha: 0, scaleY: 0.2, duration: 220, onComplete: () => e.destroy() });
    if (e.isBoss) {
      this.clearTele();
      this.bossSt.charging = 0;
      this.boss = null;
      this.cameras.main.flash(300, 255, 255, 255);
      this.clearRoom();
    }
  }

  // ───────── 픽업 ─────────
  private dropPickup(x: number, y: number, kind: Pickup['kind'], value: number): void {
    // 경험치·금화는 구슬·동전 없이 바로 들어온다 (오너 2026-12-14: 너무 복잡). 금화는 전투 끝에 합계로 보여 줌
    if (kind === 'xp' || kind === 'gold') {
      this.collect({ kind, value } as Pickup);
      return;
    }
    const tex = 'soul';
    const p = this.add.image(x, y, tex).setDepth(3) as Pickup;
    p.kind = kind;
    p.value = value;
    p.pulled = false;
    this.tweens.add({ targets: p, y: y - 6, yoyo: true, duration: 180 });
    this.pickups.push(p);
  }

  private updatePickups(dt: number): void {
    const px = this.player.x, py = this.player.y + 6;
    // 경험치·금화·영혼은 범위 없이 자동으로 날아와 쌓인다 (오너)
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      const dist = Phaser.Math.Distance.Between(p.x, p.y, px, py);
      p.pulled = true;
      const sp = (this.cleared ? 450 : 300) * dt;
      p.x += ((px - p.x) / Math.max(dist, 1)) * sp;
      p.y += ((py - p.y) / Math.max(dist, 1)) * sp;
      if (dist < 8) {
        this.collect(p);
        p.destroy();
        this.pickups.splice(i, 1);
      }
    }
    if (this.pendingLevels > 0 && !this.paused && !this.dead) this.openLevelUp();
  }

  private collect(p: Pickup): void {
    const h = this.run.hero;
    if (p.kind === 'xp') {
      h.xp += Math.round(p.value * this.d.xpMult);
      while (h.xp >= xpForNextLevel(h.level)) {
        h.xp -= xpForNextLevel(h.level);
        h.level++;
        this.pendingLevels++;
      }
    } else if (p.kind === 'soul') {
      // 영혼 등불(T072 #90): 이번 판 영혼 +% — 소수점은 확률로
      const v = p.value * (1 + (this.run.mods?.soulBonus ?? 0));
      this.run.soulsThisRun += Math.floor(v) + (this.rng.next() < v % 1 ? 1 : 0);
      sfx(this, 'pickup', 0.3, 0.7);
    } else {
      this.run.gold += p.value;
      this.battleGold += p.value;
    }
  }

  private openLevelUp(): void {
    this.paused = true;
    this.physics.pause();
    this.anims.pauseAll();
    sfx(this, 'levelup', 0.7);
    this.scene.launch('LevelUp');
    this.scene.bringToTop('LevelUp');
  }

  openSkillTree(): void {
    if (this.paused || this.dead || this.cleared) return;
    this.paused = true;
    this.physics.pause();
    this.anims.pauseAll();
    const sk = this.scene.get('Skills');
    sk.events.once('closed', () => {
      this.paused = false;
      this.physics.resume();
      this.anims.resumeAll();
      this.invuln = Math.max(this.invuln, 0.5);
    });
    this.scene.launch('Skills', { overlay: true, mode: 'view' });
    this.scene.bringToTop('Skills');
  }

  /** 일시정지 메뉴 (T017): 씬 자체를 멈춤 → 물리·타이머·트윈·입력 정지 */
  openPause(): void {
    if (this.paused || this.dead || this.cleared) return;
    this.paused = true;
    const p = this.scene.get('Pause');
    const cleanup = () => {
      p.events.off('closed', onClosed);
      p.events.off('giveup', onGiveUp);
    };
    const onClosed = () => {
      cleanup();
      this.scene.resume();
      this.input.keyboard?.resetKeys();
      this.paused = false;
      this.invuln = Math.max(this.invuln, 0.5);
    };
    const onGiveUp = () => {
      cleanup();
      this.scene.resume();
      this.paused = false;
      this.lastHitBy = '스스로 여정을 포기';
      this.die();
    };
    p.events.on('closed', onClosed);
    p.events.on('giveup', onGiveUp);
    this.scene.pause();
    this.scene.launch('Pause', { from: 'Battle' });
    this.scene.bringToTop('Pause');
  }

  /** 레벨업 완료. 자동 회복 없음 (GDD 4.0) — 최대 HP가 늘어난 만큼만 현재 HP도 늘어남 */
  private afterLevelUp(): void {
    this.pendingLevels--;
    const oldMax = this.d.maxHp;
    this.d = deriveHero(this.run.hero, state.legacy);
    if (this.d.maxHp > oldMax) this.run.hero.hp += this.d.maxHp - oldMax;
    this.run.hero.hp = Math.min(this.run.hero.hp, this.d.maxHp);
    if (this.pendingLevels > 0) {
      this.time.delayedCall(10, () => this.scene.launch('LevelUp'));
      return;
    }
    // 스킬 고른 뒤 바로 시작하면 맞기 쉬움 → 2초 카운트다운 (오너 2026-12-14, 설정에서 끌 수 있음)
    if (settings.resumeCountdown !== false) {
      this.events.emit('countdown', 2);
      this.time.delayedCall(2000, () => this.resumeBattle());
    } else this.resumeBattle();
  }

  private resumeBattle(): void {
    this.paused = false;
    this.physics.resume();
    this.anims.resumeAll();
    this.invuln = 0.8;
  }

  // ───────── 종료 ─────────
  private clearRoom(): void {
    if (this.cleared) return;
    this.cleared = true;
    this.timeLeft = 0;
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      if (e.hp > 0) {
        e.body!.enable = false;
        this.tweens.add({ targets: e, alpha: 0, duration: 400, onComplete: () => e.destroy() });
      }
    }
    for (const o of [...this.projs.getChildren()]) o.destroy();
    this.events.emit('room-cleared');
    this.time.delayedCall(1800, () => this.finish());
  }

  private finish(): void {
    if (this.paused) {
      this.time.delayedCall(300, () => this.finish());
      return;
    }
    for (const p of this.pickups) this.collect(p);
    this.pickups = [];
    if (this.pendingLevels > 0) {
      this.openLevelUp();
      this.time.delayedCall(300, () => this.finish());
      return;
    }
    const run = this.run;
    run.roomsCleared++;
    run.pendingRoom = null;
    applyRoomClearHeal(run.hero, deriveHero(run.hero, state.legacy));
    tickBuffs(run.hero);
    state.save();
    this.scene.stop('BattleUI');
    if (this.eventBattle) {
      const lines = applyRewards({ run, legacy: state.legacy, rng: this.rng }, this.eventBattle.reward);
      state.save();
      return void this.scene.start('Room', { type: 'result', text: `${this.eventBattle.winText}\n\n${lines.join('\n')}` });
    }
    // 장비 드랍 (GDD 6.4): 보스는 에픽 이상 확정, 정예 방은 희귀 이상 확정(T014), 그 외 방 클리어당 15%
    if (this.kind === 'boss') this.scene.start('Room', { type: 'loot', boss: true, next: run.map.final ? 'ending' : 'floorclear' });
    else if (this.kind === 'elite') this.scene.start('Room', { type: 'loot', elite: true });
    else if (this.rng.chance(ROOM_DROP_CHANCE)) this.scene.start('Room', { type: 'loot' });
    else this.scene.start('Map');
  }

  die(): void {
    if (this.dead) return;
    this.dead = true;
    this.run.hero.hp = 0;
    this.physics.pause();
    this.player.setTint(0x888888);
    this.player.anims.stop();
    this.tweens.add({ targets: this.player, angle: 90, duration: 400 });
    this.cameras.main.zoomTo(3 * UI_ZOOM, 900);
    this.time.delayedCall(1100, () => {
      this.scene.stop('BattleUI');
      this.scene.start(settings.showDeathScene ? 'Death' : 'Legacy', { cause: this.lastHitBy });
    });
  }

  // ───────── 타격감 (T019) ─────────
  /** 흔들림·히트스톱 한 번에. 흔들림은 설정으로 끌 수 있음 */
  private feel(tier: FeelTier, stop = true): void {
    const t = FEEL_TIERS[tier];
    if (settings.screenShake) this.trauma.add(t.trauma);
    if (stop && t.stop > 0) this.hitStop.start(t.stop);
  }

  /** 매 프레임: 실제 시간으로 흔들림 감소·히트스톱 진행, 이번 프레임 시간 배속 반환 */
  private updateFeel(realDt: number): number {
    const slow = this.hitStop.update(realDt);
    // Arcade timeScale은 클수록 느림
    this.physics.world.timeScale = 1 / slow;
    this.time.timeScale = slow;
    this.tweens.timeScale = slow;
    const o = this.trauma.update(realDt, settings.screenShake ? 1 : 0);
    this.cameras.main.setFollowOffset(-o.x, -o.y);
    return slow;
  }

  /** 맞은 몹 찌그러짐 (원래 크기로 정확히 돌아옴) */
  private squash(e: Enemy, amt: number): void {
    const base = e.baseS ?? 1;
    e.squashTw?.stop();
    e.setScale(base * (1 + amt), base * (1 - amt));
    e.squashTw = this.tweens.add({ targets: e, scaleX: base, scaleY: base, duration: 140, ease: 'Back.easeOut', onComplete: () => e.active && e.setScale(base) });
  }

  /** 처치 파편 */
  private burst(x: number, y: number, n: number, tint: number): void {
    if (!this.sparks) {
      this.sparks = this.add.particles(0, 0, 'px', {
        speed: { min: 30, max: 90 }, lifespan: { min: 180, max: 360 }, scale: { start: 1, end: 0 }, alpha: { start: 1, end: 0 }, emitting: false,
      }).setDepth(800);
    }
    this.sparks.setParticleTint(tint);
    this.sparks.explode(n, x, y);
  }

  /** 데미지 숫자: 튀어나왔다가(Back) 떠오르며 사라짐 */
  private damageNumber(x: number, y: number, st: ReturnType<typeof damageNumberStyle>): void {
    const jx = x + (this.rng.next() - 0.5) * 8;
    const t = this.add.text(jx, y, st.text, { fontFamily: 'Galmuri9, monospace', fontSize: `${st.size}px`, color: st.color, stroke: '#000', strokeThickness: 2 }).setOrigin(0.5).setDepth(900).setResolution(2 * UI_ZOOM).setScale(st.pop);
    this.tweens.add({ targets: t, scale: 1, duration: 120, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - st.rise, alpha: 0, delay: 120, duration: st.duration - 120, ease: 'Quad.easeIn', onComplete: () => t.destroy() });
  }

  floatText(x: number, y: number, s: string, color: string): void {
    const t = this.add.text(x, y, s, { fontFamily: 'Galmuri9, monospace', fontSize: '8px', color, stroke: '#000', strokeThickness: 2 }).setOrigin(0.5).setDepth(900).setResolution(2 * UI_ZOOM);
    this.tweens.add({ targets: t, y: y - 12, alpha: 0, duration: 500, onComplete: () => t.destroy() });
  }
}
