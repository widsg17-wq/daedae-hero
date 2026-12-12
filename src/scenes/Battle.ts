import Phaser from 'phaser';
import { bgm, sfx } from '../audio';
import { bossForFloor, ENEMIES, spawnTable, type EnemyDef } from '../data/enemies';
import { KIND_POWER, SKILL_BY_ID, type SkillDef } from '../data/skills';
import { CastSystem } from '../logic/castQueue';
import { applyRoomClearHeal, deriveHero, type Derived, type Run } from '../logic/lineage';
import { Rng, newSeed } from '../logic/rng';
import { augmentDamageMult } from '../logic/skills';
import { damageTakenMult, skillDamage, xpForNextLevel } from '../logic/stats';
import { BATTLE_TIME, ELITE_TIME, enemyXp, intensityAt, waveInterval, waveSize } from '../logic/leveling';
import { settings } from '../settings';
import { state } from '../state';

type RoomKind = 'battle' | 'elite' | 'boss';

type Enemy = Phaser.Physics.Arcade.Sprite & { def: EnemyDef; hp: number; maxHp: number; dmg: number; isBoss?: boolean; isElite?: boolean; hitCd: number; special: number };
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
  pendingLevels = 0;
  kills = 0;
  /** 이번 방에서 출현한 일반 적 수 (레벨링 검증용 — __dd/스모크에서 처치율 확인) */
  spawned = 0;
  private elapsed = 0;
  lastHitBy = '마왕성의 함정';
  private spawnTimer = 0;
  private invuln = 0;
  private prayerUsed = false;
  private facing = new Phaser.Math.Vector2(1, 0);
  private col = 0;
  private mult = 1;
  private g: 'm' | 'f' = 'm';

  constructor() {
    super('Battle');
  }

  init(data: { type?: RoomKind }): void {
    this.kind = data.type ?? 'battle';
    this.pickups = [];
    this.cast = new CastSystem();
    this.timeLeft = this.kind === 'elite' ? ELITE_TIME : BATTLE_TIME;
    this.elapsed = 0;
    this.spawned = 0;
    this.cleared = this.dead = this.paused = false;
    this.boss = null;
    this.pendingLevels = 0;
    this.kills = 0;
    this.spawnTimer = 0.5;
    this.invuln = 1;
    this.prayerUsed = false;
  }

  create(): void {
    this.run = state.run!;
    this.d = deriveHero(this.run.hero, state.legacy);
    this.g = this.run.hero.gender ?? 'm';
    this.rng = new Rng(newSeed());
    const node = this.run.currentNode ? this.run.map.nodes[this.run.currentNode] : null;
    this.col = node?.col ?? 0;
    this.mult = (1 + 0.6 * (this.run.floor - 1)) * (1 + 0.03 * this.col) * this.d.enemyHpMult;

    this.cameras.main.fadeIn(300);
    bgm(this, 'bgm_castle');
    this.buildRoom();

    this.player = this.physics.add.sprite(WORLD_W / 2, WORLD_H / 2, 'dungeon', `knight_${this.g}_idle_anim_f0`).play(`knight_${this.g}_idle`);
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

    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    // 전투 중 스킬 트리 열람 (TAB / K) — 전투 일시정지
    this.input.keyboard!.addCapture('TAB');
    this.input.keyboard!.on('keydown-TAB', () => this.openSkillTree());
    this.input.keyboard!.on('keydown-K', () => this.openSkillTree());

    if (this.kind === 'elite') {
      const e = this.spawn(ENEMIES.ogre, 1.0);
      if (e) e.isElite = true;
      if (this.col >= 12 || this.run.map.final) {
        const e2 = this.spawn(ENEMIES.ogre, 1.0);
        if (e2) e2.isElite = true;
      }
    }
    if (this.kind === 'boss') {
      const def = this.run.map.final ? ENEMIES.boss_final : bossForFloor(this.run.floor);
      // 보스 체력은 데이터 값 그대로 (방 위치 배율 제외)
      this.boss = this.spawn(def, this.d.enemyHpMult / this.mult, WORLD_W / 2, 70);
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
    // 층별 분위기
    const tint = [0, 0, 0x1b2a1b, 0x3a1010, 0x2a0d3a][Math.min(4, this.run.floor)];
    if (tint) this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, tint, 0.25).setDepth(2);
    this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x000000, 0).setStrokeStyle(24, 0x000000, 0.35).setDepth(50);
  }

  private spawn(def: EnemyDef, hpScale: number, x?: number, y?: number): Enemy | null {
    if (this.enemies.countActive() >= 140) return null;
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
    e.dmg = def.damage * (1 + 0.5 * (this.run.floor - 1));
    e.hitCd = 0;
    e.special = 3;
    if (def.scale) e.setScale(def.scale);
    if (def.tint) e.setTint(def.tint);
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
      this.elapsed += dt;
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
      const sp = this.d.speed * (this.cast.busy ? 0.7 : 1);
      this.player.setVelocity(v.x * sp, v.y * sp);
      this.player.anims.play(`knight_${this.g}_run`, true);
      if (v.x !== 0) this.player.setFlipX(v.x < 0);
    } else {
      this.player.setVelocity(0, 0);
      this.player.anims.play(`knight_${this.g}_idle`, true);
    }
  }

  private spawnWave(): void {
    const kind = this.kind === 'boss' || this.kind === 'elite' ? this.kind : 'battle';
    const intensity = intensityAt(kind, this.elapsed);
    this.spawnTimer = waveInterval(kind, intensity);
    const n = waveSize(kind, this.col, intensity);
    const table = spawnTable(this.run.floor);
    for (let i = 0; i < n; i++) if (this.spawn(ENEMIES[this.rng.weighted(table, (t) => t[1])[0]], 1)) this.spawned++;
  }

  // ───────── 스킬 (GDD 4.1.1 발동 구조) ─────────
  /** 장착한 스킬 정의 목록 */
  equippedDefs(): SkillDef[] {
    return this.run.hero.equipped.map((id) => SKILL_BY_ID[id]).filter((d): d is SkillDef => !!d && (this.run.hero.skills[d.id] ?? 0) > 0);
  }

  private rangeMult(def: SkillDef): number {
    let m = 1;
    for (const s of def.secondary ?? []) if (s.effect === 'range') m += this.d.stats[s.stat] * s.per;
    return m;
  }

  private dmgFor(def: SkillDef): number {
    const lv = this.run.hero.skills[def.id] ?? 1;
    return skillDamage(def.base * KIND_POWER[def.kind], this.d.stats[def.stat], def.scaling, lv) * this.d.damageMult * augmentDamageMult(this.run.hero.augments[def.id], this.d.stats);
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

  private fire(def: SkillDef): void {
    const lv = this.run.hero.skills[def.id] ?? 1;
    switch (def.behavior) {
      case 'slash':
        return this.castSlash(def, 0xffffff, 26);
      case 'flameSlash':
        return this.castSlash(def, 0xff8a65, 30);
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
      case 'aura':
        return this.castAura(def, lv);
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
    for (let i = 0; i < count; i++) this.time.delayedCall(i * 60, () => !this.dead && !this.cleared && this.shootDagger(def, baseAng + (this.rng.next() - 0.5) * 0.25, lv >= 3 ? 1 : 0));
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

  private castAura(def: SkillDef, lv: number): void {
    const reach = (40 + lv * 5) * this.rangeMult(def);
    const ring = this.add.circle(this.player.x, this.player.y + 4, reach, 0xfff59d, 0.18).setDepth(5).setStrokeStyle(1, 0xfff59d, 0.6);
    this.tweens.add({ targets: ring, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
    const dmg = this.dmgFor(def);
    for (const o of [...this.enemies.getChildren()]) {
      const e = o as Enemy;
      if (Phaser.Math.Distance.Between(e.x, e.y, this.player.x, this.player.y) <= reach + e.def.radius) this.hurtEnemy(e, dmg, null);
    }
  }

  private onProjHit(p: Proj, e: Enemy): void {
    if (!p.active || !e.active || p.hitSet.has(e)) return;
    p.hitSet.add(e);
    if (p.kind === 'fireball') {
      const def = SKILL_BY_ID[p.skillId];
      const reach = 34 * this.rangeMult(def);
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
      if (e.hitCd > 0.15) continue;
      this.physics.moveToObject(e, this.player, e.def.speed);
      e.setFlipX(this.player.x < e.x);
      e.setDepth(e.y);
      if (e.isBoss) this.bossLogic(e, dt);
    }
  }

  /** 임시 보스 패턴: 주기적 돌진 + 졸개 소환 (T010에서 보스별 패턴으로 교체 예정) */
  private bossLogic(b: Enemy, dt: number): void {
    b.special -= dt;
    if (b.special > 0) return;
    b.special = this.run.map.final ? 3 : 4;
    if (this.rng.chance(0.5)) {
      b.setTint(0xff8a80);
      this.time.delayedCall(450, () => {
        if (!b.active) return;
        if (b.def.tint) b.setTint(b.def.tint);
        else b.clearTint();
        this.physics.moveToObject(b, this.player, 220);
        b.hitCd = 0.9;
      });
    } else {
      const minion = spawnTable(Math.min(this.run.floor, 4))[0][0];
      for (let i = 0; i < 4; i++) this.spawn(ENEMIES[minion], 1, b.x + this.rng.int(-30, 30), b.y + this.rng.int(-20, 30));
    }
  }

  private onTouch(e: Enemy): void {
    if (this.invuln > 0 || this.dead || this.cleared || e.hp <= 0) return;
    // 회피 (보스 돌진은 회피 불가)
    const charging = e.isBoss && e.hitCd > 0.15;
    if (!charging && this.rng.chance(this.d.evasion)) {
      this.invuln = 0.2;
      this.floatText(this.player.x, this.player.y - 12, '회피', '#80deea');
      return;
    }
    const dmg = e.dmg * damageTakenMult(this.d.armor);
    const h = this.run.hero;
    h.hp -= dmg;
    this.lastHitBy = e.def.name;
    this.invuln = 0.6;
    sfx(this, 'hurt', 0.8);
    if (settings.screenShake) this.cameras.main.shake(100, 0.004);
    this.player.setTintFill(0xffffff);
    this.time.delayedCall(80, () => this.player.clearTint());
    this.floatText(this.player.x, this.player.y - 12, `-${Math.round(dmg)}`, '#ff5370');
    // 최후의 기도: 방마다 한 번, HP 30% 이하일 때 회복 (GDD 4.0 조건부 치료)
    const pray = h.skills.lastPrayer ?? 0;
    if (pray > 0 && !this.prayerUsed && h.hp > 0 && h.hp <= this.d.maxHp * 0.3) {
      this.prayerUsed = true;
      this.heal(this.d.maxHp * (0.1 + 0.05 * (pray - 1)), '최후의 기도');
    }
    if (h.hp <= 0) this.die();
  }

  private heal(amount: number, label: string): void {
    const h = this.run.hero;
    const before = h.hp;
    h.hp = Math.min(this.d.maxHp, h.hp + amount);
    const got = Math.round(h.hp - before);
    if (got > 0) this.floatText(this.player.x, this.player.y - 20, `+${got} ${label}`, '#a5d6a7');
  }

  hurtEnemy(e: Enemy, dmg: number, knock: Phaser.Math.Vector2 | null): void {
    if (!e.active || e.hp <= 0) return;
    const crit = this.rng.chance(0.05);
    const amount = Math.max(1, Math.round(dmg * (crit ? 1.8 : 1)));
    e.hp -= amount;
    this.floatText(e.x, e.y - 10, String(amount), crit ? '#ffd54f' : '#ffffff');
    e.setTintFill(0xffffff);
    this.time.delayedCall(60, () => {
      if (!e.active) return;
      if (e.def.tint) e.setTint(e.def.tint);
      else e.clearTint();
    });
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
    this.dropPickup(e.x, e.y, 'xp', enemyXp(def.xp, this.run.floor));
    if (this.rng.chance(0.18 * this.d.soulMult)) this.dropPickup(e.x + 4, e.y, 'soul', 1);
    if (this.rng.chance(0.25)) this.dropPickup(e.x - 4, e.y, 'gold', Math.max(1, Math.round(this.rng.int(1, 3) * this.d.goldMult)));
    if (e.isBoss) {
      for (let i = 0; i < 15; i++) this.dropPickup(e.x + this.rng.int(-30, 30), e.y + this.rng.int(-30, 30), 'soul', 1);
      for (let i = 0; i < 8; i++) this.dropPickup(e.x + this.rng.int(-30, 30), e.y + this.rng.int(-30, 30), 'gold', 5);
    }
    if (e.isElite) for (let i = 0; i < 3; i++) this.dropPickup(e.x + this.rng.int(-12, 12), e.y + this.rng.int(-12, 12), 'soul', 1);
    // 피의 맹세: 정예·보스 처치 시 회복
    const oath = this.run.hero.skills.bloodOath ?? 0;
    if (oath > 0 && (e.isBoss || e.isElite)) this.heal(this.d.maxHp * 0.04 * oath, '피의 맹세');
    e.body!.enable = false;
    this.tweens.add({ targets: e, alpha: 0, scaleY: 0.2, duration: 220, onComplete: () => e.destroy() });
    if (e.isBoss) {
      this.boss = null;
      this.cameras.main.flash(300, 255, 255, 255);
      this.clearRoom();
    } else if (this.kind === 'elite' && e.isElite) {
      const left = this.enemies.getChildren().some((o) => (o as Enemy).isElite && (o as Enemy).hp > 0);
      if (!left) this.timeLeft = Math.min(this.timeLeft, 3);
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
    applyRoomClearHeal(run.hero, deriveHero(run.hero, state.legacy));
    state.save();
    this.scene.stop('BattleUI');
    const lootChance = this.kind === 'elite' ? 1 : this.kind === 'boss' ? 1 : 0.12;
    if (this.kind === 'boss') this.scene.start('Room', { type: run.map.final ? 'ending' : 'floorclear' });
    else if (this.rng.chance(lootChance)) this.scene.start('Room', { type: 'loot', rarity: this.kind === 'elite' ? 2 : 1 });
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
    this.cameras.main.zoomTo(3, 900);
    this.time.delayedCall(1100, () => {
      this.scene.stop('BattleUI');
      this.scene.start(settings.showDeathScene ? 'Death' : 'Legacy', { cause: this.lastHitBy });
    });
  }

  floatText(x: number, y: number, s: string, color: string): void {
    const t = this.add.text(x, y, s, { fontFamily: 'Galmuri9, monospace', fontSize: '8px', color, stroke: '#000', strokeThickness: 2 }).setOrigin(0.5).setDepth(900).setResolution(4);
    this.tweens.add({ targets: t, y: y - 12, alpha: 0, duration: 500, onComplete: () => t.destroy() });
  }
}
