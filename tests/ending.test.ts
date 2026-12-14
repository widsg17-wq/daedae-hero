import { describe, expect, it } from 'vitest';
import { endingChronicle, endingIntro, endingOutro } from '../src/logic/ending';
import { newLegacy, type Run } from '../src/logic/lineage';

const fakeRun = (gen: number): Run => ({ hero: { name: '용철수', generation: gen, level: 23 }, roomsCleared: 61 } as unknown as Run);

describe('엔딩 연출 문구 (T047)', () => {
  it('세대 수에 따라 첫 장면 문구가 바뀐다', () => {
    const L = newLegacy('용씨');
    expect(endingIntro(L, fakeRun(1))[2]).toContain('한 대');
    expect(endingIntro(L, fakeRun(5))[2]).toContain('5대에 걸친');
  });

  it('연대기는 선대를 세대 순으로, 마지막에 이번 용사를 둔다', () => {
    const L = newLegacy();
    L.graves.push({ name: 'B', generation: 2, floor: 4, level: 20, cause: '마왕' });
    L.graves.push({ name: 'A', generation: 1, floor: 2, level: 9, cause: '해골왕' });
    const c = endingChronicle(L, fakeRun(3));
    expect(c.map((l) => l.text)).toEqual(['1대 A · 2층 · Lv 9 · 해골왕', '2대 B · 마왕의 탑 · Lv 20 · 마왕', '3대 용철수 · 마왕 토벌 · Lv 23 · 방 61개']);
    expect(c[2].hero).toBe(true);
  });

  it('선대가 많으면 앞쪽을 묶는다', () => {
    const L = newLegacy();
    for (let g = 1; g <= 12; g++) L.graves.push({ name: `x${g}`, generation: g, floor: 1, level: 3, cause: 'c' });
    const c = endingChronicle(L, fakeRun(13), 8);
    expect(c[0].text).toContain('앞선 4명');
    expect(c[1].text.startsWith('5대')).toBe(true);
    expect(c).toHaveLength(10);
  });

  it('마지막 문구는 선대 유무로 달라진다', () => {
    const L = newLegacy();
    expect(endingOutro(L, fakeRun(1))).toContain('첫 장');
    L.graves.push({ name: 'A', generation: 1, floor: 1, level: 1, cause: 'c' });
    expect(endingOutro(L, fakeRun(2))).toContain('1명');
  });
});
