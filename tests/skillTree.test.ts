import { describe, expect, it } from 'vitest';
import { SKILL_BY_ID } from '../src/data/skills';
import { densestPoint, inLineBand, meetsReq, orbitPoints, shadowBladeCount } from '../src/logic/skills';

const st = (str: number, dex: number, int: number) => ({ str, dex, int });

describe('스킬 트리 확장 (T045)', () => {
  it('3단계 스킬과 칼바람이 게임에 나온다', () => {
    for (const id of ['earthSplit', 'bladeWhirl', 'shadowBlade', 'meteor']) expect(SKILL_BY_ID[id], id).toBeTruthy();
  });

  it('3단계 스킬은 선행 스킬 + 스탯 조건이 모두 필요', () => {
    const es = SKILL_BY_ID.earthSplit;
    expect(meetsReq(es, { slash: 3, spin: 3 }, st(11, 5, 5))).toBe(false);
    expect(meetsReq(es, { slash: 3, spin: 2 }, st(20, 5, 5))).toBe(false);
    expect(meetsReq(es, { slash: 3, spin: 3 }, st(12, 5, 5))).toBe(true);
    expect(meetsReq(SKILL_BY_ID.meteor, { fireball: 3 }, st(5, 5, 14))).toBe(true);
    expect(meetsReq(SKILL_BY_ID.shadowBlade, { dagger: 3, daggerStorm: 2 }, st(5, 11, 5))).toBe(false);
  });

  it('칼바람은 힘+민첩 복합 (선행 계열 상속)', () => {
    expect(SKILL_BY_ID.bladeWhirl.family).toEqual(['str', 'dex']);
    expect(SKILL_BY_ID.bladeWhirl.req?.skills).toEqual({ spin: 2, dagger: 3 });
  });

  it('메테오는 적이 가장 많이 모인 곳을 고른다', () => {
    const pts = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 205, y: 5 }, { x: 195, y: -5 }];
    expect(densestPoint(pts, 30)).toEqual({ x: 200, y: 0 });
    expect(densestPoint([], 30)).toBeNull();
    // 사거리 밖 무리는 제외
    expect(densestPoint(pts, 30, { x: 0, y: 0 }, 100)).toEqual({ x: 0, y: 0 });
  });

  it('균열 판정: 방향·길이·폭', () => {
    const o = { x: 0, y: 0 }, dir = { x: 1, y: 0 };
    expect(inLineBand({ x: 50, y: 5 }, o, dir, 96, 12)).toBe(true);
    expect(inLineBand({ x: 50, y: 20 }, o, dir, 96, 12)).toBe(false);
    expect(inLineBand({ x: 50, y: 20 }, o, dir, 96, 12, 10)).toBe(true);
    expect(inLineBand({ x: -20, y: 0 }, o, dir, 96, 12)).toBe(false);
    expect(inLineBand({ x: 120, y: 0 }, o, dir, 96, 12)).toBe(false);
  });

  it('그림자 칼날: 레벨마다 개수, 원 위에 고르게', () => {
    expect(shadowBladeCount(1)).toBe(2);
    expect(shadowBladeCount(4)).toBe(4);
    const p = orbitPoints({ x: 10, y: 10 }, 4, 30, 0, 6);
    expect(p).toHaveLength(4);
    for (const q of p) expect(Math.hypot(q.x - 10, q.y - 10)).toBeCloseTo(30);
  });
});
