import { newLegacy, SAVE_VERSION, type Legacy, type Run } from './lineage';

const KEY = 'daedae-hero/save';

export interface SaveData {
  legacy: Legacy;
  run: Run | null;
}

export function migrate(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<SaveData>;
  if (!d.legacy || typeof d.legacy !== 'object') return null;
  const oldVersion = (d.legacy as { version?: number }).version ?? 1;
  const legacy = { ...newLegacy(), ...d.legacy, version: SAVE_VERSION };
  // v1 → v2: 스탯 5종 → 3종 개편. 진행 중인 판은 구조가 달라 폐기, 가문 기록·영혼·가보는 유지
  if (oldVersion < 2) return { legacy, run: null };
  return { legacy, run: d.run ?? null };
}

export function loadSave(): SaveData | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? migrate(JSON.parse(s)) : null;
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* 저장 실패는 게임 진행을 막지 않음 */
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}
