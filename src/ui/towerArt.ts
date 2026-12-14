import Phaser from 'phaser';
import { genKey } from '../data/genAssets';

/**
 * 마왕의 탑(최종 구간)·엔딩 연출용 코드 그림 (T047).
 * 생성 그림(gen:scene_tower_bg / gen:scene_ending)이 있으면 그걸 쓰고, 없으면 여기서 그린다.
 */

type Mode = 'night' | 'dawn';

const SKY: Record<Mode, [number, number]> = {
  night: [0x1a0610, 0x4a1020], // 위: 검붉은 밤, 아래: 붉은 구름
  dawn: [0x2b3a6b, 0xffb074], // 위: 새벽 남색, 아래: 아침 노을
};

/** 하늘 + 탑 실루엣 + (밤) 붉은 창 / (새벽) 떠오르는 해·깃발. 반환: 그린 오브젝트들 */
export function drawTowerScene(scene: Phaser.Scene, w: number, h: number, mode: Mode, genId?: string): Phaser.GameObjects.GameObject[] {
  const objs: Phaser.GameObjects.GameObject[] = [];
  if (genId && scene.textures.exists(genKey(genId))) {
    objs.push(scene.add.image(w / 2, h / 2, genKey(genId)).setDisplaySize(w, h));
    return objs;
  }
  const g = scene.add.graphics();
  objs.push(g);
  const [top, bottom] = SKY[mode];
  g.fillGradientStyle(top, top, bottom, bottom, 1);
  g.fillRect(0, 0, w, h);
  // 별 / 해
  const rng = new Phaser.Math.RandomDataGenerator([mode]);
  if (mode === 'night') {
    for (let i = 0; i < 40; i++) g.fillStyle(0xffe0e0, rng.realInRange(0.2, 0.7)).fillRect(rng.between(0, w), rng.between(0, h * 0.5), 1, 1);
    g.fillStyle(0xff8a65, 0.18).fillCircle(w * 0.78, h * 0.2, 26);
    g.fillStyle(0xffccbc, 0.9).fillCircle(w * 0.78, h * 0.2, 12);
  } else {
    g.fillStyle(0xfff3c4, 0.25).fillCircle(w * 0.5, h * 0.72, 90);
    g.fillStyle(0xfff3c4, 0.4).fillCircle(w * 0.5, h * 0.72, 54);
    g.fillStyle(0xfff8e1, 1).fillCircle(w * 0.5, h * 0.72, 30);
  }
  // 먼 산·성벽
  const far = mode === 'night' ? 0x12040a : 0x3b2a4a;
  g.fillStyle(far, 1);
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w; x += 32) g.lineTo(x, h * 0.78 - Math.sin(x * 0.02) * 14 - (x % 64 ? 0 : 8));
  g.lineTo(w, h);
  g.closePath();
  g.fillPath();
  // 탑
  const cx = mode === 'night' ? w * 0.5 : w * 0.5;
  const base = h * 0.92;
  const tower = mode === 'night' ? 0x0a0206 : 0x241a30;
  g.fillStyle(tower, 1);
  g.fillRect(cx - 34, base - 170, 68, 170); // 몸통
  g.fillRect(cx - 52, base - 60, 104, 60); // 아래 넓은 단
  g.fillRect(cx - 42, base - 182, 84, 14); // 위 테두리
  for (let i = -42; i < 42; i += 14) g.fillRect(cx + i, base - 192, 8, 10); // 총안
  g.fillTriangle(cx - 30, base - 192, cx + 30, base - 192, cx, base - 246); // 뾰족 지붕
  g.fillRect(cx - 80, base - 100, 22, 100); // 옆 탑
  g.fillRect(cx + 58, base - 120, 22, 120);
  g.fillTriangle(cx - 84, base - 100, cx - 54, base - 100, cx - 69, base - 128);
  g.fillTriangle(cx + 54, base - 120, cx + 84, base - 120, cx + 69, base - 150);
  // 창
  const win = mode === 'night' ? 0xff5252 : 0xffe082;
  for (const [dx, dy] of [[-12, 150], [8, 128], [-6, 100], [12, 74], [-14, 40], [70, 90], [-70, 70]]) g.fillStyle(win, mode === 'night' ? 0.9 : 0.5).fillRect(cx + dx - 2, base - dy, 4, 7);
  if (mode === 'dawn') {
    // 지붕 꼭대기에 가문 깃발
    g.fillStyle(0x5d4037, 1).fillRect(cx - 1, base - 280, 2, 36);
    const flag = scene.add.rectangle(cx + 1, base - 278, 22, 13, 0xc62828).setOrigin(0, 0);
    objs.push(flag);
    scene.tweens.add({ targets: flag, scaleX: 0.85, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
  } else {
    // 꼭대기 붉은 빛 (맥동)
    const glow = scene.add.circle(cx, base - 250, 10, 0xff1744, 0.5);
    objs.push(glow);
    scene.tweens.add({ targets: glow, scale: 1.8, alpha: 0.1, yoyo: true, repeat: -1, duration: 1100 });
  }
  return objs;
}

/** 아래에서 올라오는 불티(밤) / 반짝이(새벽) */
export function embers(scene: Phaser.Scene, w: number, h: number, mode: Mode, depth = 3): Phaser.GameObjects.Particles.ParticleEmitter {
  if (!scene.textures.exists('ember')) {
    const t = scene.make.graphics({ x: 0, y: 0 }, false);
    t.fillStyle(0xffffff, 1).fillRect(0, 0, 2, 2);
    t.generateTexture('ember', 2, 2);
    t.destroy();
  }
  return scene.add
    .particles(0, 0, 'ember', {
      x: { min: 0, max: w },
      y: h + 4,
      speedY: { min: -34, max: -12 },
      speedX: { min: -8, max: 8 },
      lifespan: 7000,
      alpha: { start: 0.8, end: 0 },
      scale: { start: 1, end: 0.4 },
      frequency: mode === 'night' ? 160 : 260,
      tint: mode === 'night' ? [0xff7043, 0xffab40, 0xff1744] : [0xfff59d, 0xffffff, 0xffcc80],
    })
    .setDepth(depth);
}
