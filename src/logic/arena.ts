import type { Rng } from './rng';

/**
 * 전투 방 지형 (오너 2026-12-14: 구조가 너무 단순 — 함정·기둥·방해물·구멍 배치).
 * - 기둥: 막힘(용사·몹 모두), 상자: 막힘, 구멍: 막힘(떨어지지 않고 못 지나감), 가시 함정: 주기적으로 솟아 밟은 쪽(용사·몹)에 피해.
 * 용사 시작 자리(가운데) 주변과 벽 가장자리는 비워 둔다.
 */
export interface Rect { x: number; y: number; w: number; h: number }
export interface ArenaLayout {
  pillars: { x: number; y: number }[];
  crates: { x: number; y: number }[];
  pits: Rect[];
  spikes: { x: number; y: number }[];
}

export const ARENA = { w: 640, h: 400, top: 40, margin: 40, safeR: 80 };

/** 막힌 칸의 충돌 사각형 (기둥은 밑동, 상자는 몸통) */
export function blockRects(a: ArenaLayout): Rect[] {
  return [
    ...a.pillars.map((p) => ({ x: p.x - 7, y: p.y - 8, w: 14, h: 14 })),
    ...a.crates.map((c) => ({ x: c.x - 7, y: c.y - 6, w: 14, h: 12 })),
    ...a.pits,
  ];
}

export function inRect(x: number, y: number, r: Rect, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

export function generateArena(rng: Rng, kind: 'battle' | 'elite' | 'boss', floor: number): ArenaLayout {
  const cx = ARENA.w / 2;
  const cy = ARENA.h / 2;
  const out: ArenaLayout = { pillars: [], crates: [], pits: [], spikes: [] };
  const taken: Rect[] = [];
  const free = (r: Rect) =>
    r.x > ARENA.margin && r.x + r.w < ARENA.w - ARENA.margin && r.y > ARENA.top + ARENA.margin - 10 && r.y + r.h < ARENA.h - ARENA.margin &&
    Math.hypot(r.x + r.w / 2 - cx, r.y + r.h / 2 - cy) > ARENA.safeR &&
    !taken.some((t) => r.x < t.x + t.w + 24 && r.x + r.w + 24 > t.x && r.y < t.y + t.h + 24 && r.y + r.h + 24 > t.y);
  const place = (w: number, h: number, tries = 30): Rect | null => {
    for (let i = 0; i < tries; i++) {
      const r = { x: Math.round(rng.next() * (ARENA.w - w)), y: Math.round(ARENA.top + rng.next() * (ARENA.h - ARENA.top - h)), w, h };
      if (free(r)) {
        taken.push(r);
        return r;
      }
    }
    return null;
  };
  // 보스 방은 넓게 (기둥 몇 개만)
  const boss = kind === 'boss';
  const nPillar = boss ? 2 : rng.int(2, 4);
  const nCrate = boss ? 0 : rng.int(1, 3);
  const nPit = boss ? 0 : rng.int(0, 2) + (floor >= 2 ? 1 : 0);
  const nSpike = boss ? 2 : rng.int(2, 3) + (floor >= 3 ? 1 : 0);
  for (let i = 0; i < nPillar; i++) {
    const r = place(16, 16);
    if (r) out.pillars.push({ x: r.x + 8, y: r.y + 8 });
  }
  for (let i = 0; i < nCrate; i++) {
    const r = place(16, 16);
    if (r) out.crates.push({ x: r.x + 8, y: r.y + 8 });
  }
  for (let i = 0; i < nPit; i++) {
    const w = 16 * rng.int(2, 3);
    const h = 16 * rng.int(1, 2);
    const r = place(w, h);
    if (r) out.pits.push(r);
  }
  for (let i = 0; i < nSpike; i++) {
    // 가시 함정은 2×2칸 묶음
    const r = place(32, 32);
    if (r) out.spikes.push({ x: r.x + 8, y: r.y + 8 });
  }
  return out;
}

/** 가시 함정 주기: 1.4초 내려가 있다가 0.8초 솟음 (솟기 0.3초 전 예고) */
export const SPIKE_CYCLE = { down: 1.4, up: 0.8, warn: 0.3 };
export function spikeState(t: number): 'down' | 'warn' | 'up' {
  const c = SPIKE_CYCLE.down + SPIKE_CYCLE.up;
  const m = ((t % c) + c) % c;
  if (m >= SPIKE_CYCLE.down) return 'up';
  if (m >= SPIKE_CYCLE.down - SPIKE_CYCLE.warn) return 'warn';
  return 'down';
}
