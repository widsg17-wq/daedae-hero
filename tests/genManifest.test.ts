import { describe, expect, it } from 'vitest';
import { genLoadFor } from '../src/logic/genManifest';
import manifest from '../public/assets/custom/gen/_manifest.json';

describe('생성 에셋 HD 로드', () => {
  it('final_hd·hd_scale·size가 있으면 HD 파일 + 논리 크기', () => {
    expect(genLoadFor({ final: 'items/a.png', final_hd: 'items/a@3x.png', hd_scale: 3, size: [32, 20] })).toEqual({ file: 'items/a@3x.png', logical: { w: 32, h: 20 } });
  });
  it('HD 정보가 없거나 불완전하면 final 폴백', () => {
    expect(genLoadFor({ final: 'items\\a.png' })).toEqual({ file: 'items/a.png' });
    expect(genLoadFor({ final: 'a.png', final_hd: 'a@3x.png', hd_scale: 3 })).toEqual({ file: 'a.png' });
    expect(genLoadFor({ final: 'a.png', final_hd: 'a@3x.png', hd_scale: 1, size: [8, 8] })).toEqual({ file: 'a.png' });
    expect(genLoadFor({})).toBeNull();
    expect(genLoadFor(null)).toBeNull();
  });
  it('실제 매니페스트 항목은 모두 해석된다', () => {
    for (const v of Object.values(manifest as Record<string, unknown>)) expect(genLoadFor(v as never)).not.toBeNull();
  });
});
