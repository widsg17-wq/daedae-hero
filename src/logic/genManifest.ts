/** 생성기 _manifest.json 항목 → 로드할 파일과 논리 크기 (Phaser 없음) */
export interface GenManifestEntry {
  final?: string;
  final_hd?: string;
  hd_scale?: number;
  size?: [number, number];
}

export interface GenLoad {
  file: string;
  /** HD 파일을 쓸 때만: 화면에 보일 논리 크기 */
  logical?: { w: number; h: number };
}

export function genLoadFor(v: GenManifestEntry | null | undefined): GenLoad | null {
  if (!v || typeof v.final !== 'string') return null;
  const norm = (p: string) => p.replace(/\\/g, '/');
  const s = v.size;
  const okSize = Array.isArray(s) && s.length === 2 && s.every((n) => Number.isFinite(n) && n > 0);
  if (typeof v.final_hd === 'string' && (v.hd_scale ?? 0) > 1 && okSize) {
    return { file: norm(v.final_hd), logical: { w: s![0], h: s![1] } };
  }
  return { file: norm(v.final) };
}
