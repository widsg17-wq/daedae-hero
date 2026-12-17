import { Rng } from './rng';

export type RoomType = 'battle' | 'elite' | 'encounter' | 'event' | 'shop' | 'forge' | 'boss';

/** icon: 지도에 표시할 아틀라스 프레임 */
export const ROOM_INFO: Record<RoomType, { name: string; color: number; icon: string }> = {
  battle: { name: '전투', color: 0xc0c0c0, icon: 'skelet_idle_anim_f0' },
  elite: { name: '정예', color: 0xff7043, icon: 'masked_orc_idle_anim_f0' },
  encounter: { name: '인카운터', color: 0xb388ff, icon: 'wizzard_f_idle_anim_f0' },
  event: { name: '이벤트', color: 0x4fc3f7, icon: 'chest_full_open_anim_f0' },
  shop: { name: '상점', color: 0xffd54f, icon: 'goblin_idle_anim_f0' },
  forge: { name: '대장간', color: 0xff8a65, icon: 'weapon_hammer' },
  boss: { name: '보스', color: 0xff1744, icon: 'big_demon_idle_anim_f0' },
};

export interface MapNode {
  id: string;
  col: number;
  row: number;
  /** 같은 열 안에서 0~1 세로 위치 */
  y: number;
  type: RoomType;
  next: string[];
}

export interface FloorMap {
  seed: number;
  floor: number;
  /** 최종 구간(마왕의 탑) 여부 */
  final?: boolean;
  cols: number;
  nodes: Record<string, MapNode>;
  columns: string[][];
  /** 이 열까지 방 종류 공개 (점괘 뼈 이벤트, T072) — 층마다 새 지도라 그 층에서만 */
  revealTo?: number;
  /** 이 방(from)에서는 다음 방이 to 하나뿐 (독 늪·수련 허수아비, T072) */
  forced?: { from: string | null; to: string };
}

const nid = (c: number, r: number) => `${c}-${r}`;

/** 일반 층 수 (보스 3회 클리어 후 최종 구간) — GDD 5 */
export const NORMAL_FLOORS = 3;
export const FINAL_FLOOR = NORMAL_FLOORS + 1;
/** 한 층의 방 수 (보스 제외) */
export const ROOMS_PER_FLOOR = 20;

/** 최종 구간: 지도 선택 없이 일직선 (정예 → 정예 → 상점 → 정예 → 마왕) */
export function generateFinalMap(seed: number): FloorMap {
  const types: RoomType[] = ['elite', 'elite', 'shop', 'elite', 'boss'];
  const nodes: Record<string, MapNode> = {};
  const columns: string[][] = [];
  types.forEach((type, c) => {
    const id = nid(c, 0);
    nodes[id] = { id, col: c, row: 0, y: 0.5, type, next: c < types.length - 1 ? [nid(c + 1, 0)] : [] };
    columns.push([id]);
  });
  return { seed, floor: FINAL_FLOOR, final: true, cols: types.length, nodes, columns };
}

export function mapForFloor(seed: number, floor: number): FloorMap {
  return floor >= FINAL_FLOOR ? generateFinalMap(seed) : generateMap(seed, floor);
}

/**
 * 슬레이 더 스파이어식 지도 생성.
 * - 0열: 시작 선택지(전투 2~3개). 마지막 열: 보스 1개.
 * - 모든 노드는 다음 열로 1개 이상 연결, 다음 열의 모든 노드는 들어오는 길이 1개 이상.
 * - 노드당 나가는 길은 최대 3개 (GDD: 세 개 중 고르기).
 */
export function generateMap(seed: number, floor = 1, cols = ROOMS_PER_FLOOR + 1): FloorMap {
  const rng = new Rng(seed);
  const nodes: Record<string, MapNode> = {};
  const columns: string[][] = [];

  for (let c = 0; c < cols; c++) {
    const isBoss = c === cols - 1;
    // 복잡도: 한 열에 3~6개 (오너 요청: 세 줄보다 많게), 세로 위치에 약간의 흔들림 (6개일 때도 노드가 겹치지 않게 칸의 15% 이내)
    const count = isBoss ? 1 : c === 0 ? rng.int(3, 4) : rng.int(3, 6);
    const ids: string[] = [];
    for (let r = 0; r < count; r++) {
      const id = nid(c, r);
      const slot = 1 / count;
      const y = count === 1 ? 0.5 : Math.min(1, Math.max(0, (r + 0.5) * slot + (rng.next() - 0.5) * slot * 0.15));
      nodes[id] = { id, col: c, row: r, y, type: 'battle', next: [] };
      ids.push(id);
    }
    columns.push(ids);
  }

  // 연결: 세로 위치가 가까운 노드끼리 (교차 최소화)
  for (let c = 0; c < cols - 1; c++) {
    const cur = columns[c].map((id) => nodes[id]);
    const nxt = columns[c + 1].map((id) => nodes[id]);
    for (const a of cur) {
      const sorted = [...nxt].sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y));
      const k = nxt.length === 1 ? 1 : rng.int(1, Math.min(2, nxt.length));
      for (let i = 0; i < k; i++) a.next.push(sorted[i].id);
    }
    // 들어오는 길이 없는 노드 보정
    for (const b of nxt) {
      if (!cur.some((a) => a.next.includes(b.id))) {
        const closest = [...cur].sort((p, q) => Math.abs(p.y - b.y) - Math.abs(q.y - b.y));
        const src = closest.find((a) => a.next.length < 3) ?? closest[0];
        src.next.push(b.id);
      }
    }
    for (const a of cur) a.next = [...new Set(a.next)].sort();
  }

  // 방 종류 배정
  for (let c = 0; c < cols; c++) {
    for (const id of columns[c]) {
      const n = nodes[id];
      if (c === cols - 1) n.type = 'boss';
      else if (c === 0) n.type = 'battle';
      else if (c === cols - 2) n.type = rng.chance(0.5) ? 'shop' : 'event';
      else {
        const table: [RoomType, number][] = [
          // 오너 피드백(2026-12-12): 전투를 줄이고 인카운터·이벤트·상점을 늘림
          ['battle', 30],
          ['event', 24],
          ['encounter', 22],
          ['shop', c >= 3 ? 13 : 0],
          // 대장간 (오너 2026-12-13): 장비 강화 3번
          ['forge', c >= 2 ? 6 : 0],
          ['elite', c >= 5 ? 9 : 0],
        ];
        n.type = rng.weighted(table, (t) => t[1])[0];
      }
    }
  }
  // 상점·대장간 2연속 방지: 직전 노드와 같으면 다음 것은 이벤트로
  for (const n of Object.values(nodes)) {
    if (n.type !== 'shop' && n.type !== 'forge') continue;
    for (const nx of n.next) if (nodes[nx].type === n.type) nodes[nx].type = 'event';
  }

  return { seed, floor, cols, nodes, columns };
}

/** 지금 고를 수 있는 방들 */
export function choicesFrom(map: FloorMap, currentId: string | null): MapNode[] {
  if (map.forced && map.forced.from === currentId && map.nodes[map.forced.to]) return [map.nodes[map.forced.to]];
  if (currentId === null) return map.columns[0].map((id) => map.nodes[id]);
  return map.nodes[currentId].next.map((id) => map.nodes[id]);
}

/** 다음 방 선택지를 무작위 하나로 좁힘 (갈림길이 없으면 아무 일 없음 → false) */
export function narrowNext(map: FloorMap, currentId: string | null, rng: Rng): boolean {
  const next = choicesFrom(map, currentId);
  if (next.length < 2) return false;
  map.forced = { from: currentId, to: rng.pick(next).id };
  return true;
}

/** 방 종류가 공개되는지 (현재 열 + sight 칸까지, 또는 점괘로 공개된 열까지). 보스는 항상 공개. */
export function isRevealed(map: FloorMap, node: MapNode, currentCol: number, sight: number): boolean {
  return !!map.final || node.type === 'boss' || node.col <= Math.max(currentCol + sight, map.revealTo ?? -1);
}

/**
 * 앞으로 건너뛸 수 있는 마지막 열: 보스 바로 앞 열(상점·이벤트)을 고르는 자리 = cols − 3.
 * 건너뛴 뒤에도 보스 앞 방 하나는 직접 고르게 한다 (차원문·문지기 해골, T072).
 */
export const skipLimitCol = (map: FloorMap) => map.cols - 3;

/** 지금 자리에서 앞으로 건너뛸 수 있는 열 수 (0이면 못 건너뜀) */
export function skipRoom(map: FloorMap, currentId: string | null): number {
  if (map.final) return 0;
  const cur = currentId ? map.nodes[currentId].col : -1;
  return Math.max(0, skipLimitCol(map) - cur);
}

/**
 * 연결된 길을 따라 n열 앞으로 건너뜀 (n = Infinity면 보스 앞 방을 고르는 자리까지). 새 자리 id, 못 건너뛰면 null.
 * 길은 무작위로 고르되 항상 이어진 노드로만 간다.
 */
export function skipAhead(map: FloorMap, currentId: string | null, n: number, rng: Rng): { id: string; skipped: number } | null {
  const steps = Math.min(n, skipRoom(map, currentId));
  if (steps <= 0) return null;
  let id = currentId;
  for (let i = 0; i < steps; i++) id = rng.pick(choicesFrom(map, id)).id;
  return id ? { id, skipped: steps } : null;
}
