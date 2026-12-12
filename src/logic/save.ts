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
  // v1 → v2: 스탯 5종 → 3종 개편. 진행 중인 판은 구조가 달라 폐기, 가문 기록·영혼은 유지
  // v2 → v3: 장비가 인스턴스(희귀도·고유 효과)로 바뀜. 옛 가보(문자열 id)는 호환되지 않아 정리
  if (oldVersion < 3) {
    legacy.vault = [];
    legacy.pendingHeirloom = null;
    return { legacy, run: null };
  }
  // v3 → v4: 저주·축복 단계(traitLv), 가보함 가보(hero.heirlooms) 추가 — 선택 필드라 그대로 유지
  legacy.traitLv ??= {};
  const run = d.run ?? null;
  if (run && oldVersion < 4) run.vaultChecked = true;
  return { legacy, run };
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
