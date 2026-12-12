import { upgradeLegacyItem } from './equipment';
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
  // v4 → v5: 장비가 힘·민첩·지능 대신 세부 능력치(opts)를 가짐 (오너). 옛 장비는 변환
  if (oldVersion < 5) {
    legacy.vault = (legacy.vault ?? []).map(upgradeLegacyItem);
    if (legacy.pendingHeirloom) legacy.pendingHeirloom = upgradeLegacyItem(legacy.pendingHeirloom);
    if (run) {
      const h = run.hero;
      for (const k of Object.keys(h.equipment ?? {}) as (keyof typeof h.equipment)[]) h.equipment[k] = upgradeLegacyItem(h.equipment[k]);
      h.bag = (h.bag ?? []).map(upgradeLegacyItem);
    }
  }
  return { legacy, run };
}

/** 세이브 슬롯 (오너: 새로 시작하기 / 이어하기에서 세이브 파일 선택) */
export const SLOT_COUNT = 3;
const LAST_SLOT_KEY = 'daedae-hero/lastSlot';
/** 1번 슬롯은 예전 단일 세이브 키를 그대로 사용 (기존 진행 보존) */
const keyFor = (slot: number) => (slot === 1 ? KEY : `${KEY}/${slot}`);

export function loadSave(slot = 1): SaveData | null {
  try {
    const s = localStorage.getItem(keyFor(slot));
    return s ? migrate(JSON.parse(s)) : null;
  } catch {
    return null;
  }
}

/** 슬롯 목록 화면용 요약 (마지막 저장 시각 포함) */
export function slotSummary(slot: number): (SaveData & { savedAt: number | null }) | null {
  try {
    const s = localStorage.getItem(keyFor(slot));
    if (!s) return null;
    const raw = JSON.parse(s) as { savedAt?: number };
    const d = migrate(raw);
    return d ? { ...d, savedAt: raw.savedAt ?? null } : null;
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData, slot = 1): void {
  try {
    localStorage.setItem(keyFor(slot), JSON.stringify({ ...data, savedAt: Date.now() }));
    localStorage.setItem(LAST_SLOT_KEY, String(slot));
  } catch {
    /* 저장 실패는 게임 진행을 막지 않음 */
  }
}

export function lastSlot(): number {
  try {
    const n = Number(localStorage.getItem(LAST_SLOT_KEY));
    return n >= 1 && n <= SLOT_COUNT ? n : 1;
  } catch {
    return 1;
  }
}

export function clearSave(slot = 1): void {
  try {
    localStorage.removeItem(keyFor(slot));
  } catch {
    /* noop */
  }
}
