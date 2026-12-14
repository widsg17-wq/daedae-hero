import { upgradeLegacyItem } from './equipment';
import { newLegacy, SAVE_VERSION, type Legacy, type Run } from './lineage';
import type { RoomType } from './map';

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
  // v7 → v8: 몬스터 도감 처치 기록(kills) 추가 — 옛 세이브는 빈 기록에서 시작
  legacy.kills ??= {};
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
  // v6 → v7: 들어간 방 기록(pendingRoom) 추가 — 옛 세이브는 방 밖(지도)에 있는 것으로
  if (run && oldVersion < 7) run.pendingRoom = null;
  // v8 → v9 (오너 2026-12-13): 장비 강화 단계(plus·orig), 대장간 방, 비전 스킬이 '배우면 이어받음'으로 바뀜.
  // 새 필드는 선택이라 그대로. 진행 중인 판의 비전 스킬은 이미 배웠으면 이어받은 것으로 처리
  if (run && oldVersion < 9 && run.hero?.legacySkill) {
    const ls = run.hero.legacySkill;
    if ((run.hero.skills?.[ls.id] ?? 0) > 0) {
      run.hero.skills[ls.id] = Math.max(run.hero.skills[ls.id], ls.lv);
      ls.awakened = true;
    }
  }
  // v9 → v10 (오너 2026-12-14): run.victoryPick(마왕 토벌 보상 선택) 선택 필드 추가 — 변환 불필요
  // 손상된 판(필수 필드 없음)은 버리고 가문 기록은 살린다 (T016)
  return { legacy, run: run && isRunValid(run) ? run : null };
}

/** 판 데이터가 최소한의 모양을 갖췄는지 (용사·지도·층) */
export function isRunValid(run: unknown): run is Run {
  if (!run || typeof run !== 'object') return false;
  const r = run as Partial<Run>;
  return !!r.hero && typeof r.hero === 'object' && !!r.map && typeof r.map === 'object' && !!r.map.nodes && typeof r.map.nodes === 'object' && typeof r.floor === 'number';
}

/** 이어하기 때 갈 화면 (T016): 시작 준비 전이면 출발, 방 안에서 끊겼으면 그 방을 처음부터, 아니면 지도 */
export function resumeTarget(run: Run): { scene: 'Departure' | 'Map' | 'Battle' | 'Room'; data?: { type: RoomType } } {
  if (!run.starterChosen || run.vaultChecked === false) return { scene: 'Departure' };
  const p = run.pendingRoom;
  if (p && run.currentNode && run.map.nodes[run.currentNode]?.type === p) {
    return p === 'battle' || p === 'elite' || p === 'boss' ? { scene: 'Battle', data: { type: p } } : { scene: 'Room', data: { type: p } };
  }
  return { scene: 'Map' };
}

/** 세이브 슬롯 (오너: 새로 시작하기 / 이어하기에서 세이브 파일 선택) */
export const SLOT_COUNT = 3;
const LAST_SLOT_KEY = 'daedae-hero/lastSlot';
/** 1번 슬롯은 예전 단일 세이브 키를 그대로 사용 (기존 진행 보존) */
const keyFor = (slot: number) => (slot === 1 ? KEY : `${KEY}/${slot}`);

/** localStorage와 같은 모양 (테스트에서 가짜 저장소 주입) */
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
const NO_STORE: KV = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const ls = (): KV => {
  try {
    return globalThis.localStorage ?? NO_STORE;
  } catch {
    return NO_STORE;
  }
};
/** 직전 정상 세이브 사본 (본 세이브가 깨지면 여기서 복구) */
const bakFor = (slot: number) => `${keyFor(slot)}/bak`;

function parse(s: string | null): { data: SaveData; savedAt: number | null } | null {
  if (!s) return null;
  try {
    const raw = JSON.parse(s) as { savedAt?: number };
    const data = migrate(raw);
    return data ? { data, savedAt: raw.savedAt ?? null } : null;
  } catch {
    return null;
  }
}

/** 본 세이브 → 깨졌으면 백업 (T016) */
function read(slot: number, store: KV): { data: SaveData; savedAt: number | null; recovered: boolean } | null {
  try {
    const main = parse(store.getItem(keyFor(slot)));
    if (main) return { ...main, recovered: false };
    const bak = parse(store.getItem(bakFor(slot)));
    return bak ? { ...bak, recovered: true } : null;
  } catch {
    return null;
  }
}

export function loadSave(slot = 1, store: KV = ls()): SaveData | null {
  return read(slot, store)?.data ?? null;
}

/** 이 슬롯이 백업에서 복구되는 상태인지 (본 세이브 손상) */
export function isRecovered(slot = 1, store: KV = ls()): boolean {
  return read(slot, store)?.recovered ?? false;
}

/** 슬롯 목록 화면용 요약 (마지막 저장 시각 포함) */
export function slotSummary(slot: number, store: KV = ls()): (SaveData & { savedAt: number | null }) | null {
  const r = read(slot, store);
  return r ? { ...r.data, savedAt: r.savedAt } : null;
}

export function writeSave(data: SaveData, slot = 1, store: KV = ls()): void {
  try {
    // 덮어쓰기 전에 지금 본 세이브가 정상이면 백업으로 남긴다
    const prev = store.getItem(keyFor(slot));
    if (prev && parse(prev)) store.setItem(bakFor(slot), prev);
    store.setItem(keyFor(slot), JSON.stringify({ ...data, savedAt: Date.now() }));
    store.setItem(LAST_SLOT_KEY, String(slot));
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

export function clearSave(slot = 1, store: KV = ls()): void {
  try {
    store.removeItem(keyFor(slot));
    store.removeItem(bakFor(slot));
  } catch {
    /* noop */
  }
}
