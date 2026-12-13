import { EFFECT_BY_ID, effectValueText, FORGE, isPct, SUBSTAT_BY_ID, type ForgeStep, type Item, type SubStat } from '../data/equipment';
import type { Rng } from './rng';

/**
 * 장비 강화 (대장간, 오너 2026-12-13).
 * 강화하면 세부 능력치가 오르고 에픽·전설은 고유 효과도 오른다. 단계가 높을수록 성공 확률이 낮아지고, 높은 단계에선 파괴 확률이 생긴다.
 * 수치·확률은 기획 data/EQUIPMENT.md 7절.
 */
export const FORGE_MAX = Math.max(...FORGE.steps.map((s) => s.to));

/** 다음 강화 시도 정보 (최대면 null) */
export function nextForgeStep(it: Item): ForgeStep | null {
  const to = (it.plus ?? 0) + 1;
  return FORGE.steps.find((s) => s.to === to) ?? null;
}

const hasEffectGrowth = (it: Item) => it.rarity === 'epic' || it.rarity === 'legendary';

/** 강화 단계에 맞춰 수치를 원래 수치로부터 다시 계산 */
export function applyPlus(it: Item, plus: number): void {
  it.orig ??= { opts: { ...it.opts }, effects: it.effects.map((e) => e.value) };
  it.plus = plus;
  const om = 1 + FORGE.optPer * plus;
  for (const [k, v] of Object.entries(it.orig.opts) as [SubStat, number][]) {
    it.opts[k] = isPct(k) ? Math.round(v * om * 10000) / 10000 : Math.round(v * om);
  }
  const em = hasEffectGrowth(it) ? 1 + FORGE.effectPer * plus : 1;
  it.effects.forEach((e, i) => {
    const v = it.orig!.effects[i] ?? e.value;
    e.value = Number.isInteger(v) && v >= 1 ? Math.round(v * em) : Math.round(v * em * 10000) / 10000;
  });
}

export type ForgeResult = 'success' | 'fail' | 'destroyed' | 'max';

/** 강화 한 번 시도. 파괴면 호출한 쪽이 장비를 없앤다 */
export function tryForge(rng: Rng, it: Item): ForgeResult {
  const step = nextForgeStep(it);
  if (!step) return 'max';
  const r = rng.next();
  if (r < step.success) {
    applyPlus(it, step.to);
    return 'success';
  }
  if (r < step.success + step.destroy) return 'destroyed';
  return 'fail';
}

/** 강화 미리보기 문구 */
export function forgeChanceText(it: Item): string {
  const s = nextForgeStep(it);
  if (!s) return '최대 강화';
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return `+${s.to} 강화 — 성공 ${pct(s.success)}${s.destroy ? ` · 파괴 ${pct(s.destroy)}` : ''} · 실패 ${pct(1 - s.success - s.destroy)}(변화 없음)`;
}

export interface ForgeDiff {
  /** 세부 능력치 이름 또는 '✦ 효과 이름' */
  label: string;
  before: string;
  after: string;
}

const optValueText = (k: SubStat, v: number) => (isPct(k) ? `${(v * 100).toFixed(1).replace(/\.0$/, '')}%` : `+${v}`);

/** 다음 강화가 성공하면 바뀌는 수치 (강화 전/후 비교). 최대 강화면 빈 배열 */
export function forgePreview(it: Item): ForgeDiff[] {
  const s = nextForgeStep(it);
  if (!s) return [];
  const next: Item = JSON.parse(JSON.stringify(it));
  applyPlus(next, s.to);
  const out: ForgeDiff[] = [];
  for (const [k, v] of Object.entries(it.opts) as [SubStat, number][]) {
    const nv = next.opts[k] ?? v;
    const before = optValueText(k, v);
    const after = optValueText(k, nv);
    if (before !== after) out.push({ label: SUBSTAT_BY_ID[k]?.name ?? k, before, after });
  }
  it.effects.forEach((e, i) => {
    const before = effectValueText(e);
    const after = effectValueText(next.effects[i]);
    if (before !== after) out.push({ label: `✦ ${EFFECT_BY_ID[e.id]?.name ?? e.id}`, before, after });
  });
  return out;
}
