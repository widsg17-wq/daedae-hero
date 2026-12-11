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
  const legacy = { ...newLegacy(), ...d.legacy, version: SAVE_VERSION };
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
