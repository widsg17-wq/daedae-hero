import { describe, expect, it } from 'vitest';
import { conquestLine, conquestRecord, endingChronicle, endingIntro, endingOutro, familyChronicle } from '../src/logic/ending';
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

describe('토벌 기록·연대기 다시 보기 (T092)', () => {
  const g = (generation: number, victory = false) => ({ name: `x${generation}`, generation, floor: 4, level: 20, cause: victory ? '마왕 토벌 후 은퇴' : '마왕', ...(victory ? { victory } : {}) });

  it('토벌 없으면 0회·null', () => {
    expect(conquestRecord([])).toEqual({ count: 0, fastest: null, last: null });
    expect(conquestLine(conquestRecord([]))).toContain('아직');
  });

  it('세대 수는 이전 토벌 다음 세대부터 센다', () => {
    const graves = [g(1), g(2), g(3, true), g(4), g(5, true)];
    expect(conquestRecord(graves)).toEqual({ count: 2, fastest: 2, last: 2 });
    // 엔딩 중: 이번 용사(9대)는 아직 묘비 없음 → 5대 다음부터 4대
    expect(conquestRecord(graves, 9)).toEqual({ count: 3, fastest: 2, last: 4 });
    // 이미 묘비에 있으면 두 번 세지 않는다
    expect(conquestRecord(graves, 5).count).toBe(2);
  });

  it('최단 기록을 이번에 세우면 표시', () => {
    const graves = [g(1), g(2), g(3, true)];
    expect(conquestLine(conquestRecord(graves, 4))).toContain('최단 기록');
    expect(conquestLine(conquestRecord(graves, 7))).not.toContain('최단 기록');
    expect(conquestLine(conquestRecord(graves))).toBe('마왕 토벌 1회 · 3대 만에');
    expect(conquestLine(conquestRecord([...graves, g(5, true)]), '마지막')).toContain('마지막 2대');
  });

  it('두 번째 토벌부터 첫 문구에 N번째, 세대 수는 이전 토벌 이후', () => {
    const L = newLegacy('용씨');
    L.graves.push(g(1), g(2, true), g(3));
    const intro = endingIntro(L, fakeRun(4));
    expect(intro[0]).toContain('2번째');
    expect(intro[2]).toContain('2대에 걸친');
  });

  it('연대기 다시 보기는 토벌 용사를 금색(👑)으로', () => {
    const L = newLegacy();
    L.graves.push(g(2, true), g(1));
    const c = familyChronicle(L);
    expect(c.map((l) => l.hero)).toEqual([false, true]);
    expect(c[1].text).toContain('👑');
  });
});
