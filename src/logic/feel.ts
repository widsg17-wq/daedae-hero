/**
 * 타격감 (T019) — Phaser 없는 순수 계산: 화면 흔들림(트라우마), 히트스톱, 넉백, 데미지 숫자 모양.
 * 오너가 '멀미'를 호소한 적이 있어 흔들림 진폭은 아주 작게 잡는다 (최대 1.5 월드 px).
 */

export type FeelTier = 'small' | 'medium' | 'large';

/** 등급별 트라우마 증가량·히트스톱 길이(초) */
export const FEEL_TIERS: Record<FeelTier, { trauma: number; stop: number }> = {
  small: { trauma: 0.15, stop: 0 },
  medium: { trauma: 0.35, stop: 0.04 },
  large: { trauma: 0.7, stop: 0.09 },
};

/** 최대 흔들림 (월드 px, 카메라 줌이 곱해짐) · 초당 트라우마 감소량 */
export const SHAKE_MAX_OFFSET = 1.5;
export const TRAUMA_DECAY = 1.6;
/** 히트스톱 중 시간 배속 */
export const HIT_STOP_SLOW = 0.06;
/** 히트스톱 최대 길이 — 입력이 굳은 느낌이 나지 않게 */
export const HIT_STOP_MAX = 0.15;

/** 트라우마 기반 흔들림: 제곱으로 약한 타격은 거의 안 흔들림, 사인 합으로 부드럽게 */
export class Trauma {
  trauma = 0;
  private t = 0;
  constructor(private maxOffset = SHAKE_MAX_OFFSET, private decay = TRAUMA_DECAY) {}

  add(amount: number): void {
    this.trauma = Math.min(1, Math.max(0, this.trauma + amount));
  }

  /** 실제 시간(초)으로 감소 — 히트스톱 중에도 화면이 한쪽에 멈춰 있지 않게. strength 0이면 항상 0 */
  update(realDt: number, strength = 1): { x: number; y: number } {
    if (this.trauma <= 0) return { x: 0, y: 0 };
    this.trauma = Math.max(0, this.trauma - this.decay * realDt);
    this.t += realDt * 30;
    const s = this.trauma * this.trauma * strength;
    if (s <= 0) return { x: 0, y: 0 };
    return { x: this.maxOffset * s * Math.sin(this.t * 1.7), y: this.maxOffset * s * 0.7 * Math.sin(this.t * 2.3) };
  }
}

/** 히트스톱: 겹치면 더 긴 쪽까지만 (끝나는 시각 하나로 관리 → 먼저 건 것이 일찍 풀어 버리는 문제 없음) */
export class HitStop {
  remaining = 0;
  /** 새로 걸기. 이미 걸린 동안 들어온 짧은 것은 무시 */
  start(duration: number): void {
    this.remaining = Math.max(this.remaining, Math.min(HIT_STOP_MAX, Math.max(0, duration)));
  }
  get active(): boolean {
    return this.remaining > 0;
  }
  /** 실제 시간으로 진행, 이번 프레임의 시간 배속을 돌려줌 (1 = 정상) */
  update(realDt: number): number {
    if (this.remaining <= 0) return 1;
    this.remaining = Math.max(0, this.remaining - realDt);
    return this.remaining > 0 ? HIT_STOP_SLOW : 1;
  }
}

/** 넉백 속도 배율: 보스는 밀리지 않음, 정예는 절반, 큰 몹(scale)은 덜 밀림 */
export function knockbackMult(o: { isBoss?: boolean; isElite?: boolean; scale?: number }): number {
  if (o.isBoss) return 0;
  const size = Math.max(1, o.scale ?? 1);
  return (o.isElite ? 0.5 : 1) / size;
}

/** 기본 넉백 속도 (px/초) — 맞은 직후 hitCd 동안 유지 */
export const KNOCKBACK_SPEED = 140;

export interface DamageNumberStyle {
  text: string;
  size: number;
  color: string;
  /** 시작 크기 배율 (튀어나왔다가 1로) */
  pop: number;
  rise: number;
  duration: number;
}

/**
 * 데미지 숫자 모양: 치명타는 노랑·크게·'!', 체력 대비 큰 한 방은 조금 크게, 플레이어 피해는 빨강.
 * @param share 대상 최대 체력 대비 피해 비율(0~1+)
 */
export function damageNumberStyle(amount: number, opts: { crit?: boolean; share?: number; toPlayer?: boolean } = {}): DamageNumberStyle {
  const n = Math.max(0, Math.round(amount));
  if (opts.toPlayer) return { text: `-${n}`, size: 9, color: '#ff5370', pop: 1.5, rise: 14, duration: 600 };
  if (opts.crit) return { text: `${n}!`, size: 10, color: '#ffd54f', pop: 1.7, rise: 16, duration: 650 };
  const big = (opts.share ?? 0) >= 0.35;
  return { text: String(n), size: big ? 9 : 8, color: big ? '#fff3e0' : '#ffffff', pop: big ? 1.5 : 1.3, rise: 12, duration: 500 };
}
