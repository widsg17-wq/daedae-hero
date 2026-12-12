import Phaser from 'phaser';

/**
 * HD(3배) 생성 그림을 '논리 크기' 텍스처로 보이게 만든다.
 *
 * 게임 좌표는 640×360, 카메라는 3배 확대. HD 원본(예 96×60)을 그대로 쓰면 3배 크게 보이므로
 * 프레임 크기만 논리 크기(32×20)로 바꾸고 UV·캔버스 원본 영역은 HD 전체를 그대로 둔다.
 * → 쓰는 곳(setScale·setDisplaySize·물리 몸체)은 손대지 않아도 예전과 같은 크기로, 화면에는 HD 픽셀이 그려진다.
 */
export function useLogicalFrameSize(tex: Phaser.Textures.Texture, w: number, h: number): void {
  const frames = tex.frames as Record<string, Phaser.Textures.Frame>;
  for (const name of Object.keys(frames)) {
    const f = frames[name];
    const data = (f as unknown as { data: { drawImage: Record<string, number> } }).data;
    if (f.cutWidth === w && f.cutHeight === h) continue;
    const uv = { u0: f.u0, v0: f.v0, u1: f.u1, v1: f.v1 };
    const draw = { ...data.drawImage };
    f.setSize(w, h, 0, 0);
    Object.assign(f, uv);
    Object.assign(data.drawImage, draw);
  }
}
