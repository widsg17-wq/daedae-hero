/**
 * 보스 패턴 선택 (T010). Phaser 없이 다음 패턴·탄막 각도만 결정한다.
 * 씬은 고른 패턴을 연출(예고 → 실행)만 한다.
 */
import type { Rng } from './rng';

/** 돌진·소환·원형 탄막 + (T055/T071) 장판 낙하·근접 내려찍기·십자/팔방 광선 */
export type BossPattern = 'charge' | 'summon' | 'ring' | 'zone' | 'slam' | 'cross';

export interface BossConfig {
  /** 쓰는 패턴과 기본 가중치 */
  patterns: [BossPattern, number][];
  /** 패턴 사이 간격(초) — [1페이즈, 2페이즈] */
  interval: [number, number];
  /** 2페이즈로 넘어가는 체력 비율 */
  phase2At: number;
  /** 돌진: 예고 시간(초)·돌진 속도·돌진 시간(초) — [1페이즈, 2페이즈] */
  charge: { telegraph: [number, number]; speed: number; duration: number };
  /** 소환: 마리 수 [1페이즈, 2페이즈], 졸개 id, 화면 내 적이 이 수 이상이면 소환하지 않음 */
  summon: { count: [number, number]; minion: string; cap: number };
  /** 원형 탄막: 탄 수·탄속·발사 횟수 [1페이즈, 2페이즈], 예고 시간 */
  ring: { bullets: [number, number]; speed: [number, number]; waves: [number, number]; windup: number };
  /** 2페이즈부터만 쓰는 패턴 (오너: 2페이즈엔 새 패턴 추가) */
  phase2Only?: BossPattern[];
  /** 장판 낙하: 원 개수·예고 시간 [1페이즈, 2페이즈], 반지름(px), 흩어지는 범위(px) */
  zone?: { count: [number, number]; telegraph: [number, number]; radius: number; spread: number };
  /** 근접 내려찍기: 예고 시간 [1, 2페이즈], 충격파 반지름(px) */
  slam?: { telegraph: [number, number]; radius: number };
  /** 십자 광선: 줄 수 [1페이즈 십자 4, 2페이즈 팔방 8], 예고 시간, 길이·두께(px) */
  cross?: { lines: [number, number]; telegraph: [number, number]; length: number; width: number };
}

/** 근접 내려찍기를 고려하는 거리(px) — 이보다 멀면 거의 안 씀 */
export const SLAM_RANGE = 80;

export interface BossBrain {
  /** 다음 패턴까지 남은 시간 */
  timer: number;
  history: BossPattern[];
}

export function newBossBrain(firstDelay = 2): BossBrain {
  return { timer: firstDelay, history: [] };
}

/** 1 또는 2 페이즈 */
export function bossPhase(cfg: BossConfig, hpRatio: number): 1 | 2 {
  return hpRatio <= cfg.phase2At ? 2 : 1;
}

export interface BossContext {
  hpRatio: number;
  /** 플레이어까지 거리(px) */
  distance: number;
  /** 지금 살아 있는 일반 적 수 */
  minions: number;
}

/**
 * 다음 패턴 고르기.
 * - 같은 패턴 3연속 금지
 * - 적이 많으면(cap 이상) 소환 제외
 * - 플레이어가 멀면 돌진, 가까우면 탄막 가중치 ↑
 */
export function chooseBossPattern(rng: Rng, cfg: BossConfig, brain: BossBrain, ctx: BossContext): BossPattern {
  const last2 = brain.history.slice(-2);
  const banned = last2.length === 2 && last2[0] === last2[1] ? last2[0] : null;
  const phase = bossPhase(cfg, ctx.hpRatio);
  const usable = cfg.patterns.filter(([p]) => phase === 2 || !cfg.phase2Only?.includes(p));
  const base = usable.length ? usable : cfg.patterns;
  const opts = base
    .filter(([p]) => p !== banned)
    .filter(([p]) => p !== 'summon' || ctx.minions < cfg.summon.cap)
    .map(([p, w]): [BossPattern, number] => {
      if (p === 'charge' && ctx.distance > 140) return [p, w * 1.8];
      if (p === 'ring' && ctx.distance < 90) return [p, w * 1.5];
      if (p === 'slam') return [p, ctx.distance <= SLAM_RANGE ? w * 2.5 : w * 0.1];
      if (p === 'zone' && ctx.distance > 140) return [p, w * 1.3];
      return [p, w];
    });
  const pool = opts.length ? opts : base.filter(([p]) => p !== banned);
  const pick = rng.weighted(pool.length ? pool : base, (o) => o[1])[0];
  brain.history.push(pick);
  if (brain.history.length > 6) brain.history.shift();
  brain.timer = cfg.interval[bossPhase(cfg, ctx.hpRatio) - 1];
  return pick;
}

/** 원형 탄막 각도(라디안). offset으로 웨이브마다 엇갈리게 */
export function ringAngles(count: number, offset = 0): number[] {
  const n = Math.max(1, Math.round(count));
  return Array.from({ length: n }, (_, i) => offset + (i * Math.PI * 2) / n);
}

/** 페이즈별 값 고르기 */
export function byPhase<T>(pair: [T, T], phase: 1 | 2): T {
  return pair[phase - 1];
}

/** 2페이즈 진입 순간인지 (직전 체력 비율 → 지금 비율) */
export function enteredPhase2(cfg: BossConfig, prevRatio: number, ratio: number): boolean {
  return bossPhase(cfg, prevRatio) === 1 && bossPhase(cfg, ratio) === 2;
}

export interface Pt {
  x: number;
  y: number;
}

/**
 * 장판 낙하 위치. 첫 원은 용사 자리(가만히 있으면 맞음), 나머지는 용사 주변 spread 안에 서로 겹치지 않게.
 * bounds 안으로 자름.
 */
export function zoneSpots(rng: Rng, count: number, target: Pt, spread: number, radius: number, bounds: { x0: number; y0: number; x1: number; y1: number }): Pt[] {
  const clamp = (p: Pt): Pt => ({ x: Math.min(bounds.x1, Math.max(bounds.x0, p.x)), y: Math.min(bounds.y1, Math.max(bounds.y0, p.y)) });
  const out: Pt[] = [clamp(target)];
  const n = Math.max(1, Math.round(count));
  for (let tries = 0; out.length < n && tries < n * 30; tries++) {
    const ang = rng.next() * Math.PI * 2;
    const r = spread * (0.35 + rng.next() * 0.65);
    const p = clamp({ x: target.x + Math.cos(ang) * r, y: target.y + Math.sin(ang) * r });
    // 너무 겹치면 다시 (마지막 몇 번은 그냥 받음)
    if (tries < n * 25 && out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < radius * 1.3)) continue;
    out.push(p);
  }
  return out;
}

/** 점이 원 안인지 (반지름에 맞는 쪽 크기 여유 pad) */
export function inCircle(p: Pt, c: Pt, radius: number, pad = 0): boolean {
  return Math.hypot(p.x - c.x, p.y - c.y) <= radius + pad;
}

/** 점에서 선분까지 거리 */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** 십자(4)/팔방(8) 광선 각도. 십자는 상하좌우, 팔방은 대각선 포함 */
export function crossAngles(lines: number, offset = 0): number[] {
  return ringAngles(lines, offset);
}

/** 광선에 맞았는지 — 보스 위치에서 각 방향 length 만큼, 두께 width */
export function hitByBeams(p: Pt, origin: Pt, angles: number[], length: number, width: number): boolean {
  return angles.some((a) => distToSegment(p, origin, { x: origin.x + Math.cos(a) * length, y: origin.y + Math.sin(a) * length }) <= width / 2);
}
