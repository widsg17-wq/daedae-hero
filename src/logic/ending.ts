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
  const gen = run.hero.generation;
  const fam = `${legacy.familyName.replace(/가문$/, '')} 가문`;
  return [
    '마왕이 쓰러졌다.',
    '탑을 뒤덮던 붉은 구름이 걷히고, 처음으로 아침 해가 마왕성을 비춘다.',
    gen <= 1 ? `${fam}은 단 한 대 만에 숙원을 이루었다.` : `${gen}대에 걸친 ${fam}의 여정이 마침내 끝났다.`,
  ];
}

const graveLine = (g: Grave): string => `${g.generation}대 ${g.name} · ${g.floor >= 4 ? '마왕의 탑' : `${g.floor}층`} · Lv ${g.level} · ${g.cause}`;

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
