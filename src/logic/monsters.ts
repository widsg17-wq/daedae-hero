/**
 * 몬스터 행동(T076) 순수 로직 — 돌진·분열·도둑. 화면 처리는 Battle.
 * 행동 수치 원본은 기획 저장소 data/ENEMIES.md '행동' 칸 (sync-design이 파싱).
 */

/** 돌진형: 사거리 안에 들어오면 멈춰 예고 → 직선 돌진 → 잠깐 빈틈 → 다시 추적 */
export interface ChargeCfg {
  /** 돌진을 시작하는 거리 */
  range: number;
  /** 돌진 사이 쿨다운(초) */
  cd: number;
  /** 돌진 속도(px/s) */
  speed: number;
}

export type ChargePhase = 'chase' | 'windup' | 'dash' | 'recover';

export interface ChargeState {
  phase: ChargePhase;
  /** 현재 단계 남은 시간 */
  t: number;
  /** 다음 돌진까지 남은 쿨다운 */
  cd: number;
}

export const CHARGE_WINDUP = 0.55;
export const CHARGE_RECOVER = 0.5;
/** 돌진 거리 = 사거리 × 이 값 (플레이어를 지나쳐 감) */
export const CHARGE_OVERSHOOT = 1.4;

export function newChargeState(firstCd = 1.5): ChargeState {
  return { phase: 'chase', t: 0, cd: firstCd };
}

export function dashDuration(cfg: ChargeCfg): number {
  return (cfg.range * CHARGE_OVERSHOOT) / Math.max(1, cfg.speed);
}

/**
 * 한 프레임 진행. 반환값 event: 'windup'(예고 시작 — 방향 고정), 'dash'(돌진 시작), 'end'(돌진 끝) 또는 null
 */
export function stepCharge(s: ChargeState, dt: number, dist: number, cfg: ChargeCfg): 'windup' | 'dash' | 'end' | null {
  switch (s.phase) {
    case 'chase':
      s.cd -= dt;
      if (s.cd <= 0 && dist <= cfg.range) {
        s.phase = 'windup';
        s.t = CHARGE_WINDUP;
        return 'windup';
      }
      return null;
    case 'windup':
      s.t -= dt;
      if (s.t <= 0) {
        s.phase = 'dash';
        s.t = dashDuration(cfg);
        return 'dash';
      }
      return null;
    case 'dash':
      s.t -= dt;
      if (s.t <= 0) {
        s.phase = 'recover';
        s.t = CHARGE_RECOVER;
        return 'end';
      }
      return null;
    case 'recover':
      s.t -= dt;
      if (s.t <= 0) {
        s.phase = 'chase';
        s.cd = cfg.cd;
      }
      return null;
  }
}

/** 분열형: 죽으면 작은 몹 n마리로 갈라짐 */
export interface SplitCfg {
  into: string;
  count: number;
}

/** 분열된 새끼 위치 — 부모 주변에 고르게 (반지름 r) */
export function splitOffsets(count: number, r = 8): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / Math.max(1, count) + Math.PI / 4;
    out.push({ x: Math.round(Math.cos(a) * r), y: Math.round(Math.sin(a) * r) });
  }
  return out;
}

/** 도둑형: 부딪히면 금화를 훔쳐 달아남. 잡으면 돌려받고, 놓치면 사라짐 */
export const THIEF_FLEE_TIME = 6;
export const THIEF_FLEE_SPEED = 1.25;

/** 훔치는 금화: 5 + 층×3, 가진 것보다 많이는 못 훔침 */
export function stealAmount(gold: number, floor: number): number {
  return Math.max(0, Math.min(Math.floor(gold), 5 + Math.max(1, floor) * 3));
}
