import { describe, expect, test } from 'vitest';
import design from '../src/data/design/enemies.json';
import { FLOOR_SPAWNS } from '../src/data/enemies';
import { bestiaryEntries, bestiaryProgress, behaviorName, recordKill } from '../src/logic/bestiary';
import { newLegacy, SAVE_VERSION } from '../src/logic/lineage';
import { migrate } from '../src/logic/save';

describe('몬스터 도감 (T085)', () => {
  test('처치 기록은 가문에 누적', () => {
    const L = newLegacy('김');
    recordKill(L, 'skelet');
    recordKill(L, 'skelet');
    recordKill(L, 'boss_1');
    expect(L.kills).toEqual({ skelet: 2, boss_1: 1 });
  });

  test('목록: 모든 몬스터·보스, 일반 몹 먼저(층 순) 보스는 끝', () => {
    const es = bestiaryEntries(design.monsters, design.bosses, FLOOR_SPAWNS, { skelet: 3 });
    expect(es).toHaveLength(design.monsters.length + design.bosses.length);
    const firstBoss = es.findIndex((e) => e.boss);
    expect(es.slice(firstBoss).every((e) => e.boss)).toBe(true);
    expect(es.slice(firstBoss).map((e) => e.id)).toEqual(['boss_1', 'boss_2', 'boss_3', 'boss_final']);
    const floors = es.slice(0, firstBoss).map((e) => e.floor || 9);
    expect([...floors].sort((a, b) => a - b)).toEqual(floors);
    const sk = es.find((e) => e.id === 'skelet')!;
    expect(sk).toMatchObject({ seen: true, kills: 3, floor: 1, where: '1층부터' });
    expect(es.find((e) => e.id === 'ogre')!.seen).toBe(false);
    expect(bestiaryProgress(es)).toEqual({ seen: 1, total: es.length });
  });

  test('행동 이름', () => {
    expect(behaviorName(undefined)).toBe('추적');
    expect(behaviorName('thief')).toBe('도둑');
    expect(behaviorName('???')).toBe('추적');
  });

  test('옛 세이브(v7)는 빈 처치 기록으로 이어짐', () => {
    const old = { ...newLegacy('박'), version: 7 } as Record<string, unknown>;
    delete old.kills;
    const m = migrate({ legacy: old, run: null })!;
    expect(m.legacy.version).toBe(SAVE_VERSION);
    expect(m.legacy.kills).toEqual({});
  });
});
