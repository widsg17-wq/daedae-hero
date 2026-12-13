/**
 * 오너 PC(RTX 5080 + ComfyUI)에서 생성한 에셋 연결표.
 *
 * 흐름: 기획 저장소 asset_requests.json(요청서) → PC 생성기 → 이 저장소 public/assets/custom/gen/<분류>/<id>.png
 *       + public/assets/custom/gen/_manifest.json  →  Boot가 'gen:<id>' 텍스처로 로드
 *
 * GEN_REPLACES: 생성 에셋이 있으면 기존 텍스처 키를 그대로 대체한다 (코드 수정 없이 교체됨).
 * 여기에 없는 생성 에셋은 'gen:<id>' 키로만 로드되며, 쓰는 곳에서 hasGen()으로 확인해 사용한다.
 */
export const GEN_REPLACES: Record<string, string> = {
  dwarf_cart: 'cart',
  house: 'house',
  tombstone: 'tombstone',
  gem_xp: 'gem_xp',
};

/** 지도 방 아이콘: 생성 에셋 id (없으면 0x72 아틀라스 프레임 사용) */
export const GEN_ROOM_ICONS: Record<string, string> = {
  battle: 'map_room_battle',
  elite: 'map_room_elite',
  encounter: 'map_room_encounter',
  event: 'map_room_event',
  shop: 'map_room_shop',
  forge: 'map_room_forge',
  boss: 'map_room_boss',
};

export const genKey = (id: string) => `gen:${id}`;
