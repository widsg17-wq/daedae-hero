/**
 * 보스 패턴 선택 (T010). Phaser 없이 다음 패턴·탄막 각도만 결정한다.
 * 씬은 고른 패턴을 연출(예고 → 실행)만 한다.
 */
import type { Rng } from './rng';

export type BossPattern = 'charge' | 'summon' | 'ring';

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
}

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
  const opts = cfg.patterns
    .filter(([p]) => p !== banned)
    .filter(([p]) => p !== 'summon' || ctx.minions < cfg.summon.cap)
    .map(([p, w]): [BossPattern, number] => {
      if (p === 'charge' && ctx.distance > 140) return [p, w * 1.8];
      if (p === 'ring' && ctx.distance < 90) return [p, w * 1.5];
      return [p, w];
    });
  const pool = opts.length ? opts : cfg.patterns.filter(([p]) => p !== banned);
  const pick = rng.weighted(pool.length ? pool : cfg.patterns, (o) => o[1])[0];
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
