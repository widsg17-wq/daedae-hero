/**
 * 엔딩 연출 (T047) — 마왕 토벌 후 보여 줄 문구·가문 연대기 줄. Phaser 없는 순수 로직.
 */
import type { Grave, Legacy, Run } from './lineage';

/** 연대기에 한 번에 보여 줄 선대 수 (많으면 앞쪽을 '외 N명'으로 묶음) */
export const CHRONICLE_MAX = 8;

export interface ChronicleLine {
  text: string;
  /** 이번에 마왕을 쓰러뜨린 용사 줄 */
  hero?: boolean;
}

/** 첫 장면: 마왕이 쓰러진 뒤 한 줄씩 나타나는 문구 */
export function endingIntro(legacy: Legacy, run: Run): string[] {
  const rec = conquestRecord(legacy.graves, run.hero.generation);
  const span = rec.last ?? run.hero.generation;
  const fam = `${legacy.familyName.replace(/가문$/, '')} 가문`;
  const nth = rec.count > 1 ? `${rec.count}번째 ` : '';
  return [
    `${nth}마왕이 쓰러졌다.`,
    '탑을 뒤덮던 붉은 구름이 걷히고, 처음으로 아침 해가 마왕성을 비춘다.',
    span <= 1 ? `${fam}은 단 한 대 만에 숙원을 이루었다.` : `${span}대에 걸친 ${fam}의 여정이 마침내 끝났다.`,
  ];
}

const graveLine = (g: Grave): string =>
  g.victory ? `👑 ${g.generation}대 ${g.name} · 마왕 토벌 · Lv ${g.level}` : `${g.generation}대 ${g.name} · ${g.floor >= 4 ? '마왕의 탑' : `${g.floor}층`} · Lv ${g.level} · ${g.cause}`;

/** 가문 연대기: 선대 묘비(오래된 순) + 이번 용사. 너무 길면 앞쪽을 묶는다 */
export function endingChronicle(legacy: Legacy, run: Run, max = CHRONICLE_MAX): ChronicleLine[] {
  const graves = [...legacy.graves].sort((a, b) => a.generation - b.generation);
  const lines: ChronicleLine[] = [];
  const hidden = Math.max(0, graves.length - max);
  if (hidden > 0) lines.push({ text: `… 앞선 ${hidden}명의 용사 …` });
  for (const g of graves.slice(hidden)) lines.push({ text: graveLine(g) });
  const h = run.hero;
  lines.push({ text: `${h.generation}대 ${h.name} · 마왕 토벌 · Lv ${h.level} · 방 ${run.roomsCleared}개`, hero: true });
  return lines;
}

/** 마지막 장면 문구 */
export function endingOutro(legacy: Legacy, run: Run): string {
  const fallen = legacy.graves.length;
  return fallen
    ? `먼저 간 ${fallen}명의 이름이 가문의 연대기 맨 앞에 새겨졌다.\n드워프들이 이번엔 빈 수레를 끌고 와서 축하해 주었다.`
    : `${run.hero.name}의 이름이 가문의 연대기 첫 장에 새겨졌다.\n드워프들이 이번엔 빈 수레를 끌고 와서 축하해 주었다.`;
}

/** 가문 연대기 다시 보기 (T092, 타이틀 메뉴): 모든 묘비, 토벌한 용사는 금색 */
export function familyChronicle(legacy: Legacy, max = CHRONICLE_MAX + 2): ChronicleLine[] {
  const graves = [...legacy.graves].sort((a, b) => a.generation - b.generation);
  const hidden = Math.max(0, graves.length - max);
  const lines: ChronicleLine[] = [];
  if (hidden > 0) lines.push({ text: `… 앞선 ${hidden}명의 용사 …` });
  for (const g of graves.slice(hidden)) lines.push({ text: graveLine(g), hero: !!g.victory });
  return lines;
}

/** 마왕 토벌 기록 (T092) */
export interface ConquestRecord {
  /** 토벌 횟수 */
  count: number;
  /** 가장 적은 세대로 마왕을 잡은 기록 (이전 토벌 다음 세대부터 센다). 토벌 없으면 null */
  fastest: number | null;
  /** 이번(마지막) 토벌에 걸린 세대 수. 토벌 없으면 null */
  last: number | null;
}

/**
 * 묘비에서 토벌 기록 계산 — 세이브에 따로 저장하지 않고 매번 묘비로 센다.
 * currentGen: 아직 묘비에 안 들어간 이번 토벌 용사의 세대 (엔딩 화면).
 */
export function conquestRecord(graves: Grave[], currentGen?: number): ConquestRecord {
  const wins = graves.filter((g) => g.victory).map((g) => g.generation);
  if (currentGen !== undefined && !wins.includes(currentGen)) wins.push(currentGen);
  wins.sort((a, b) => a - b);
  let prev = 0;
  let fastest: number | null = null;
  let last: number | null = null;
  for (const gen of wins) {
    last = gen - prev;
    fastest = fastest === null ? last : Math.min(fastest, last);
    prev = gen;
  }
  return { count: wins.length, fastest, last };
}

/** 기록 한 줄 (엔딩 마지막 장면·연대기 화면) */
export function conquestLine(r: ConquestRecord, lastLabel = '이번'): string {
  if (!r.count) return '아직 마왕을 쓰러뜨린 용사가 없다.';
  if (r.count === 1) return `마왕 토벌 1회 · ${r.last}대 만에`;
  const best = r.count > 1 && r.last === r.fastest ? ' (최단 기록!)' : '';
  return `마왕 토벌 ${r.count}회 · 최단 ${r.fastest}대 만에 · ${lastLabel} ${r.last}대 만에${best}`;
}
