import Phaser from 'phaser';
import { bgm, sfx } from '../audio';
import { ENEMIES, spawnTable, type EnemyDef } from '../data/enemies';
import { SKILL_BY_ID } from '../data/skills';
import { deriveHero, type Derived, type Run } from '../logic/lineage';
import { Rng, newSeed } from '../logic/rng';
import { cooldownMult, damageTakenMult, skillDamage, xpForNextLevel } from '../logic/stats';
import { state } from '../state';

type RoomKind = 'battle' | 'elite' | 'boss';

type Enemy = Phaser.Physics.Arcade.Sprite & { def: EnemyDef; hp: number; maxHp: number; dmg: number; isBoss?: boolean; hitCd: number; special: number };
type Proj = Phaser.Physics.Arcade.Image & { dmg: number; pierce: number; kind: 'dagger' | 'fireball'; life: number; hitSet: Set<Enemy> };
type Pickup = Phaser.GameObjects.Image & { kind: 'xp' | 'soul' | 'gold'; value: number; pulled: boolean };

const WORLD_W = 640;
const WORLD_H = 400;
const BATTLE_TIME = 40;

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
  timeLeft = BATTLE_TIME;
  cleared = false;
  dead = false;
  paused = false;
  boss: Enemy | null = null;
  pendingLevels = 0;
  kills = 0;
  lastHitBy = '마왕성의 함정';
  private cds: Record<string, number> = {};
  private spawnTimer = 0;
  private invuln = 0;
  private facing = new Phaser.Math.Vector2(1, 0);
  private col = 0;
  private mult = 1;

  constructor() {
    super('Battle');
  }

  init(data: { type?: RoomKind }): void {
    this.kind = data.type ?? 'battle';
    this.pickups = [];
    this.cds = {};
    this.timeLeft = this.kind === 'elite' ? 35 : BATTLE_TIME;
    this.cleared = this.dead = this.paused = false;
    this.boss = null;
    this.pendingLevels = 0;
    this.kills = 0;
    this.spawnTimer = 0.5;
    this.invuln = 1;
  }

  create(): void {
    this.run = state.run!;
    this.d = deriveHero(this.run.hero, state.legacy);
    this.rng = new Rng(newSeed());
    const node = this.run.currentNode ? this.run.map.nodes[this.run.currentNode] : null;
    this.col = node?.col ?? 0;
    this.mult = (1 + 0.45 * (this.run.floor - 1)) * (1 + 0.07 * this.col) * this.d.enemyHpMult;

    this.cameras.main.fadeIn(300);
    bgm(this, 'bgm_castle');
    this.buildRoom();

    this.player = this.physics.add.sprite(WORLD_W / 2, WORLD_H / 2, 'dungeon', 'knight_m_idle_anim_f0').play('knight_m_idle');
    this.player.setDepth(10);
    this.player.body!.setSize(10, 10).setOffset(3, 16);
    this.player.setCollideWorldBounds(true);
    this.physics.world.setBounds(16, 32, WORLD_W - 32, WORLD_H - 48);

    this.enemies = this.physics.add.group();
    this.projs = this.physics.add.group();
    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.onTouch(e as Enemy));
    this.physics.add.overlap(this.projs, this.enemies, (p, e) => this.onProjHit(p as Proj, e as Enemy));

    const cam = this.cameras.main;
    cam.setZoom(2).setBounds(0, 0, WORLD_W, WORLD_H).startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;

    if (this.kind === 'elite') {
      this.spawn(ENEMIES.ogre, 1.0);
      if (this.run.floor >= 1 && this.col >= 7) this.spawn(ENEMIES.ogre, 1.0);
    }
    if (this.kind === 'boss') {
      this.boss = this.spawn(ENEMIES.boss_demon, 1.0, WORLD_W / 2, 70);
      if (this.boss) this.boss.isBoss = true;
    }
    this.scene.launch('BattleUI');
    this.events.once('shutdown', () => this.scene.stop('BattleUI'));
    // 씬 인스턴스는 재사용되므로 이전 방에서 등록한 리스너를 먼저 제거
    this.events.off('levelup-done');
    this.events.off('room-cleared');
    this.events.on('levelup-done', () => this.afterLevelUp());
  }

  private buildRoom(): void {
    const floors = [...Array(14).fill('floor_1'), 'floor_2', 'floor_3', 'floor_4', 'floor_5', 'floor_6', 'floor_7', 'floor_8'];
    for (let x = 0; x < WORLD_W; x += 16) {
      for (let y = 32; y < WORLD_H; y += 16) this.add.image(x + 8, y + 8, 'dungeon', this.rng.pick(floors)).setDepth(0);
      this.add.image(x + 8, 8, 'dungeon', 'wall_top_mid').setDepth(1);
      this.add.image(x + 8, 24, 'dungeon', 'wall_mid').setDepth(1);
    }
    for (let y = 32; y < WORLD_H; y += 16) {
      this.add.image(8, y + 8, 'dungeon', 'wall_mid').setDepth(1).setAlpha(0.9);
      this.add.image(WORLD_W - 8, y + 8, 'dungeon', 'wall_mid').setDepth(1).setAlpha(0.9);
    }
    for (let x = 0; x < WORLD_W; x += 16) this.add.image(x + 8, WORLD_H - 8, 'dungeon', 'wall_mid').setDepth(1).setAlpha(0.9);
    for (const x of [96, 224, 416, 544]) this.add.image(x, 24, 'dungeon', this.rng.pick(['wall_banner_red', 'wall_banner_blue', 'wall_mid'])).setDepth(2);
    // 어두운 가장자리 느낌
    this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x000000, 0).setStrokeStyle(24, 0x000000, 0.35).setDepth(50);
  }

  private spawn(def: EnemyDef, hpScale: number, x?: number, y?: number): Enemy | null {
    if (this.enemies.countActive() >= 130) return null;
    if (x === undefined || y === undefined) {
      const ang = this.rng.next() * Math.PI * 2;
      const dist = 190 + this.rng.next() * 40;
      x = Phaser.Math.Clamp(this.player.x + Math.cos(ang) * dist, 24, WORLD_W - 24);
      y = Phaser.Math.Clamp(this.player.y + Math.sin(ang) * dist, 40, WORLD_H - 24);
      if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) < 90) return null;
    }
    const e = this.enemies.create(x, y, 'dungeon', `${def.anim}_idle_anim_f0`) as Enemy;
    e.play(`${def.anim}_run`);
    e.def = def;
    e.maxHp = e.hp = Math.round(def.hp * this.mult * hpScale);
    e.dmg = def.damage * (1 + 0.25 * (this.run.floor - 1));
    e.hitCd = 0;
    e.special = 3;
    if (def.scale) e.setScale(def.scale);
    const r = def.radius;
    e.body!.setCircle(r, e.width / 2 - r, e.height - r * 2 - 1);
    e.setDepth(9);
    e.setAlpha(0);
    this.tweens.add({ targets: e, alpha: 1, duration: 250 });
    return e;
  }

  update(_t: number, dtMs: number): void {
    if (this.paused || this.dead) {
      this.player?.setVelocity(0, 0);
      return;
    }
    const dt = Math.min(dtMs, 50) / 1000;
    this.movePlayer();
    this.invuln -= dt;

    if (!this.cleared) {
      if (this.kind !== 'boss') {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) this.clearRoom();
      }
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && !this.cleared) this.spawnWave();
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
    // 마우스/터치: 누르고 있으면 그 방향으로 이동
    const ptr = this.input.activePointer;
    if (v.lengthSq() === 0 && ptr.isDown) {
      const wp = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
      v.set(wp.x - this.player.x, wp.y - this.player.y);
      if (v.length() < 6) v.set(0, 0);
    }
    if (v.lengthSq() > 0) {
      v.normalize();
      this.facing.copy(v);
      this.player.setVelocity(v.x * this.d.speed, v.y * this.d.speed);
      this.player.anims.play('knight_m_run', true);
      if (v.x !== 0) this.player.setFlipX(v.x < 0);
    } else {
      this.player.setVelocity(0, 0);
      this.player.anims.play('knight_m_idle', true);
    }
  }

  private spawnWave(): void {
    const intensity = Math.min(1, (BATTLE_TIME - this.timeLeft) / BATTLE_TIME);
    const base = this.kind === 'boss' ? 2.2 : this.kind === 'elite' ? 1.6 : 1.1;
    this.spawnTimer = base - intensity * 0.5;
    const n = 2 + Math.floor(this.col / 3) + Math.floor(intensity * 3) + (this.kind === 'elite' ? -1 : 0);
    const table = spawnTable(this.run.floor);
    for (let i = 0; i < Math.max(1, n); i++) this.spawn(ENEMIES[this.rng.weighted(table, (t) => t[1])[0]], 1);
  }

  // ───────── 스킬 ─────────
  private rangeMult(): number {
    return 1 + this.d.stats.int * 0.02;
  }

  private dmgFor(id: string): number {
    const def = SKILL_BY_ID[id];
    const lv = this.run.hero.skills[id] ?? 1;
    return skillDamage(def.base, this.d.stats[def.stat], lv) * this.d.damageMult;
  }

  private nearest(maxDist = 260): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxDist;
    for (const o of this.enemies.getChildren()) {
      const e = o as Enemy;
      if (!e.active || e.hp <= 0) continue;
      const dd = Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y);
      if (dd < bd) {
        bd = dd;
        best = e;
      }
    }
    return best;
  }

  private useSkills(dt: number): void {
    const cdm = cooldownMult(this.d.stats);
    for (const [id, lv] of Object.entries(this.run.hero.skills)) {
      const def = SKILL_BY_ID[id];
      if (!def || def.kind === 'passive' || lv <= 0) continue;
      this.cds[id] = (this.cds[id] ?? 0) - dt;
      if (this.cds[id] > 0) continue;
      this.cds[id] = def.cooldown * cdm * (def.kind === 'aura' ? Math.max(0.6, 1 - lv * 0.06) : 1);
      if (def.kind === 'slash') this.castSlash(id);
      else if (def.kind === 'spin') this.castSpin(id);
      else if (def.kind === 'dagger') this.castDagger(id, lv);
      else if (def.kind === 'fireball') this.castFireball(id);
      else if (def.kind === 'aura') this.castAura(id, lv);
    }
  }

  private castSlash(id: string): void {
    const target = this.nearest(90);
    const dir = target ? new Phaser.Math.Vector2(target.x - this.player.x, target.y - this.player.y).normalize() : this.facing.clone();
    const ang = dir.angle();
    const reach = 26 * this.rangeMult();
    const fx = this.add.image(this.player.x + dir.x * 12, this.player.y + 4 + dir.y * 12, 'slash').setRotation(ang).setDepth(500).setScale(reach / 20);
    this.tweens.add({ targets: fx, alpha: 0, scale: fx.scale * 1.2, duration: 160, onComplete: () => fx.destroy() });
    sfx(this, 'slash', 0.5, 1 + this.rng.next() * 0.2);
    const dmg = this.dmgFor(id);
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      const dx = e.x - this.player.x, dy = e.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > reach + e.def.radius) continue;
      const diff = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - ang));
      if (diff < 1.25 || dist < 10) this.hurtEnemy(e, dmg, dir);
    }
  }

  private castSpin(id: string): void {
    const reach = 38 * this.rangeMult();
    const ring = this.add.image(this.player.x, this.player.y + 4, 'ring').setDepth(500).setScale(0.2).setTint(0xb3e5fc);
    this.tweens.add({ targets: ring, scale: reach / 30, alpha: 0, duration: 220, onComplete: () => ring.destroy() });
    sfx(this, 'slash', 0.6, 0.8);
    const dmg = this.dmgFor(id);
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      const v = new Phaser.Math.Vector2(e.x - this.player.x, e.y - this.player.y);
      if (v.length() <= reach + e.def.radius) this.hurtEnemy(e, dmg, v.normalize());
    }
  }

  private castDagger(id: string, lv: number): void {
    const target = this.nearest();
    if (!target) return;
    const count = 1 + Math.floor(lv / 2);
    const baseAng = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    for (let i = 0; i < count; i++) {
      const a = baseAng + (i - (count - 1) / 2) * 0.18;
      const p = this.projs.create(this.player.x, this.player.y + 4, 'dungeon', 'weapon_knife') as Proj;
      p.setRotation(a + Math.PI / 2).setDepth(400);
      p.body!.setSize(6, 6);
      p.setVelocity(Math.cos(a) * 260, Math.sin(a) * 260);
      Object.assign(p, { dmg: this.dmgFor(id), pierce: lv >= 3 ? 2 : 0, kind: 'dagger', life: 1.2, hitSet: new Set() });
    }
  }

  private castFireball(id: string): void {
    const target = this.nearest(240);
    if (!target) return;
    const a = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    const p = this.projs.create(this.player.x, this.player.y, 'fireball') as Proj;
    p.setDepth(400);
    p.setVelocity(Math.cos(a) * 170, Math.sin(a) * 170);
    Object.assign(p, { dmg: this.dmgFor(id), pierce: 0, kind: 'fireball', life: 2, hitSet: new Set() });
  }

  private castAura(id: string, lv: number): void {
    const reach = (34 + lv * 4) * this.rangeMult();
    const ring = this.add.circle(this.player.x, this.player.y + 4, reach, 0xfff59d, 0.18).setDepth(5).setStrokeStyle(1, 0xfff59d, 0.6);
    this.tweens.add({ targets: ring, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
    const dmg = this.dmgFor(id);
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      if (Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) <= reach + e.def.radius) this.hurtEnemy(e, dmg, null);
    }
  }

  private onProjHit(p: Proj, e: Enemy): void {
    if (!p.active || !e.active || p.hitSet.has(e)) return;
    p.hitSet.add(e);
    if (p.kind === 'fireball') {
      const reach = 28 * this.rangeMult();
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
      if (this.cleared) {
        e.setVelocity(0, 0);
        continue;
      }
      if (e.hitCd > 0.15) continue; // 넉백 중
      const sp = e.def.speed * (e.isBoss ? 1 : 1);
      this.physics.moveToObject(e, this.player, sp);
      e.setFlipX(this.player.x < e.x);
      e.setDepth(e.y);
      if (e.isBoss) this.bossLogic(e, dt);
    }
  }

  /** 임시 보스 패턴: 주기적 돌진 + 졸개 소환 (T010에서 해골 왕으로 교체 예정) */
  private bossLogic(b: Enemy, dt: number): void {
    b.special -= dt;
    if (b.special > 0) return;
    b.special = 4;
    if (this.rng.chance(0.5)) {
      b.setTint(0xff8a80);
      this.time.delayedCall(450, () => {
        if (!b.active) return;
        b.clearTint();
        this.physics.moveToObject(b, this.player, 220);
        b.hitCd = 0.9;
      });
    } else {
      for (let i = 0; i < 4; i++) this.spawn(ENEMIES.skelet, 1, b.x + this.rng.int(-30, 30), b.y + this.rng.int(-20, 30));
    }
  }

  private onTouch(e: Enemy): void {
    if (this.invuln > 0 || this.dead || this.cleared || e.hp <= 0) return;
    const dmg = e.dmg * damageTakenMult(this.d.stats, this.d.armor);
    this.run.hero.hp -= dmg;
    this.lastHitBy = e.def.name;
    this.invuln = 0.6;
    sfx(this, 'hurt', 0.8);
    this.cameras.main.shake(100, 0.004);
    this.player.setTintFill(0xffffff);
    this.time.delayedCall(80, () => this.player.clearTint());
    this.floatText(this.player.x, this.player.y - 12, `-${Math.round(dmg)}`, '#ff5370');
    if (this.run.hero.hp <= 0) this.die();
  }

  hurtEnemy(e: Enemy, dmg: number, knock: Phaser.Math.Vector2 | null): void {
    if (!e.active || e.hp <= 0) return;
    const crit = this.rng.chance(0.05 + this.d.stats.dex * 0.005);
    const amount = Math.max(1, Math.round(dmg * (crit ? 1.8 : 1)));
    e.hp -= amount;
    this.floatText(e.x, e.y - 10, String(amount), crit ? '#ffd54f' : '#ffffff');
    e.setTintFill(0xffffff);
    this.time.delayedCall(60, () => e.active && e.clearTint());
    if (knock && !e.isBoss) {
      e.setVelocity(knock.x * 120, knock.y * 120);
      e.hitCd = 0.3;
    }
    if (e.hp <= 0) this.killEnemy(e);
    else sfx(this, 'hit', 0.25, 1.2);
  }

  private killEnemy(e: Enemy): void {
    this.kills++;
    sfx(this, 'hit', 0.4, 0.8);
    const def = e.def;
    this.dropPickup(e.x, e.y, 'xp', def.xp);
    if (this.rng.chance(0.18 * this.d.soulMult)) this.dropPickup(e.x + 4, e.y, 'soul', 1);
    if (this.rng.chance(0.25)) this.dropPickup(e.x - 4, e.y, 'gold', Math.max(1, Math.round(this.rng.int(1, 3) * this.d.goldMult)));
    if (e.isBoss) {
      for (let i = 0; i < 15; i++) this.dropPickup(e.x + this.rng.int(-30, 30), e.y + this.rng.int(-30, 30), 'soul', 1);
      for (let i = 0; i < 8; i++) this.dropPickup(e.x + this.rng.int(-30, 30), e.y + this.rng.int(-30, 30), 'gold', 5);
    }
    if (def.id === 'ogre') for (let i = 0; i < 3; i++) this.dropPickup(e.x + this.rng.int(-12, 12), e.y + this.rng.int(-12, 12), 'soul', 1);
    e.body!.enable = false;
    this.tweens.add({ targets: e, alpha: 0, scaleY: 0.2, duration: 220, onComplete: () => e.destroy() });
    if (e.isBoss) {
      this.boss = null;
      this.cameras.main.flash(300, 255, 255, 255);
      this.clearRoom();
    } else if (this.kind === 'elite' && def.id === 'ogre') {
      const ogresLeft = this.enemies.getChildren().some((o) => (o as Enemy).def.id === 'ogre' && (o as Enemy).hp > 0);
      if (!ogresLeft) this.timeLeft = Math.min(this.timeLeft, 3);
    }
  }

  // ───────── 픽업 ─────────
  private dropPickup(x: number, y: number, kind: Pickup['kind'], value: number): void {
    const tex = kind === 'xp' ? 'gem_xp' : kind === 'soul' ? 'soul' : 'coin';
    const p = this.add.image(x, y, tex).setDepth(3) as Pickup;
    p.kind = kind;
    p.value = value;
    p.pulled = false;
    this.tweens.add({ targets: p, y: y - 6, yoyo: true, duration: 180 });
    this.pickups.push(p);
  }

  private updatePickups(dt: number): void {
    const px = this.player.x, py = this.player.y + 6;
    const magnet = this.cleared ? 9999 : this.d.magnet;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      const dist = Phaser.Math.Distance.Between(p.x, p.y, px, py);
      if (dist < magnet) p.pulled = true;
      if (!p.pulled) continue;
      const sp = (this.cleared ? 400 : 220) * dt;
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
      h.xp += p.value;
      sfx(this, 'pickup', 0.25, 1 + this.rng.next() * 0.3);
      while (h.xp >= xpForNextLevel(h.level)) {
        h.xp -= xpForNextLevel(h.level);
        h.level++;
        this.pendingLevels++;
      }
    } else if (p.kind === 'soul') {
      this.run.soulsThisRun += p.value;
      sfx(this, 'pickup', 0.3, 0.7);
    } else {
      this.run.gold += p.value;
      sfx(this, 'coins', 0.2);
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

  private afterLevelUp(): void {
    this.pendingLevels--;
    const oldMax = this.d.maxHp;
    this.d = deriveHero(this.run.hero, state.legacy);
    if (this.d.maxHp > oldMax) this.run.hero.hp += this.d.maxHp - oldMax;
    this.run.hero.hp = Math.min(this.run.hero.hp + this.d.maxHp * 0.1, this.d.maxHp);
    if (this.pendingLevels > 0) {
      this.time.delayedCall(10, () => this.scene.launch('LevelUp'));
      return;
    }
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
    state.save();
    this.scene.stop('BattleUI');
    const lootChance = this.kind === 'elite' ? 1 : this.kind === 'boss' ? 1 : 0.12;
    if (this.kind === 'boss') this.scene.start('Room', { type: 'floorclear' });
    else if (this.rng.chance(lootChance)) this.scene.start('Room', { type: 'loot', rarity: this.kind === 'elite' ? 2 : 1 });
    else this.scene.start('Map');
  }

  private die(): void {
    if (this.dead) return;
    this.dead = true;
    this.run.hero.hp = 0;
    this.physics.pause();
    this.player.setTint(0x888888);
    this.player.anims.stop();
    this.tweens.add({ targets: this.player, angle: 90, duration: 400 });
    this.cameras.main.zoomTo(3, 900);
    this.time.timeScale = 1;
    this.time.delayedCall(1100, () => {
      this.scene.stop('BattleUI');
      this.scene.start('Death', { cause: this.lastHitBy });
    });
  }

  floatText(x: number, y: number, s: string, color: string): void {
    const t = this.add.text(x, y, s, { fontFamily: 'Galmuri9, monospace', fontSize: '8px', color, stroke: '#000', strokeThickness: 2 }).setOrigin(0.5).setDepth(900).setResolution(4);
    this.tweens.add({ targets: t, y: y - 12, alpha: 0, duration: 500, onComplete: () => t.destroy() });
  }
}

