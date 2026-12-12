/** 볼륨 단계 순환: 0 → 25 → 50 → 75 → 100 → 0 (중간값은 다음 25% 단위로 올림) */
export function nextVolume(v: number): number {
  if (v >= 0.99) return 0;
  return Math.min(1, Math.floor(v * 4 + 1e-6) / 4 + 0.25);
}
