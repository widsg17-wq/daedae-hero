import { Rng } from './rng';

export type RoomType = 'battle' | 'elite' | 'encounter' | 'event' | 'shop' | 'boss';

/** icon: 지도에 표시할 아틀라스 프레임 */
export const ROOM_INFO: Record<RoomType, { name: string; color: number; icon: string }> = {
  battle: { name: '전투', color: 0xc0c0c0, icon: 'skelet_idle_anim_f0' },
  elite: { name: '정예', color: 0xff7043, icon: 'masked_orc_idle_anim_f0' },
  encounter: { name: '인카운터', color: 0xb388ff, icon: 'wizzard_f_idle_anim_f0' },
  event: { name: '이벤트', color: 0x4fc3f7, icon: 'chest_full_open_anim_f0' },
  shop: { name: '상점', color: 0xffd54f, icon: 'goblin_idle_anim_f0' },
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
  cols: number;
  nodes: Record<string, MapNode>;
  columns: string[][];
}

const nid = (c: number, r: number) => `${c}-${r}`;

/**
 * 슬레이 더 스파이어식 지도 생성.
 * - 0열: 시작 선택지(전투 2~3개). 마지막 열: 보스 1개.
 * - 모든 노드는 다음 열로 1개 이상 연결, 다음 열의 모든 노드는 들어오는 길이 1개 이상.
 * - 노드당 나가는 길은 최대 3개 (GDD: 세 개 중 고르기).
 */
export function generateMap(seed: number, floor = 1, cols = 12): FloorMap {
  const rng = new Rng(seed);
  const nodes: Record<string, MapNode> = {};
  const columns: string[][] = [];

  for (let c = 0; c < cols; c++) {
    const isBoss = c === cols - 1;
    const count = isBoss ? 1 : c === 0 ? rng.int(2, 3) : rng.int(2, 4);
    const ids: string[] = [];
    for (let r = 0; r < count; r++) {
      const id = nid(c, r);
      nodes[id] = { id, col: c, row: r, y: count === 1 ? 0.5 : r / (count - 1), type: 'battle', next: [] };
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
          ['battle', 45],
          ['event', 20],
          ['encounter', 14],
          ['shop', c >= 3 ? 9 : 0],
          ['elite', c >= 4 ? 12 : 0],
        ];
        n.type = rng.weighted(table, (t) => t[1])[0];
      }
    }
  }
  // 상점 2연속 방지: 직전 노드가 상점이면 다음 상점은 이벤트로
  for (const n of Object.values(nodes)) {
    if (n.type !== 'shop') continue;
    for (const nx of n.next) if (nodes[nx].type === 'shop') nodes[nx].type = 'event';
  }

  return { seed, floor, cols, nodes, columns };
}

/** 지금 고를 수 있는 방들 */
export function choicesFrom(map: FloorMap, currentId: string | null): MapNode[] {
  if (currentId === null) return map.columns[0].map((id) => map.nodes[id]);
  return map.nodes[currentId].next.map((id) => map.nodes[id]);
}

/** 방 종류가 공개되는지 (현재 열 + sight 칸까지). 보스는 항상 공개. */
export function isRevealed(map: FloorMap, node: MapNode, currentCol: number, sight: number): boolean {
  return node.type === 'boss' || node.col <= currentCol + sight;
}
