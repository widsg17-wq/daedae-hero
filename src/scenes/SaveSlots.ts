import Phaser from 'phaser';
import { sfx } from '../audio';
import { isRecovered, resumeTarget, slotSummary, SLOT_COUNT } from '../logic/save';
import { state } from '../state';
import { button, COLORS, fadeTo, H, panel, txt, W } from '../ui/ui';

type Mode = 'new' | 'continue';

/** 세이브 파일 선택 (오너): 새로 시작하기 → 빈 슬롯/덮어쓰기, 이어하기 → 저장된 슬롯 */
export class SaveSlotsScene extends Phaser.Scene {
  private mode: Mode = 'continue';
  private objs: Phaser.GameObjects.GameObject[] = [];
  private confirm: number | null = null;

  constructor() {
    super('SaveSlots');
  }

  init(data: { mode?: Mode }): void {
    this.mode = data.mode ?? 'continue';
    this.objs = [];
    this.confirm = null;
  }

  create(): void {
    this.add.rectangle(W / 2, H / 2, W, H, 0x0d0a12);
    this.cameras.main.fadeIn(200);
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, 'Title', undefined, 150));
  }

  private pick(slot: number): void {
    if (this.mode === 'new') {
      if (slotSummary(slot) && this.confirm !== slot) {
        this.confirm = slot;
        this.render();
        return;
      }
      sfx(this, 'select', 0.6);
      state.newGame(slot);
      fadeTo(this, 'Departure');
      return;
    }
    if (!state.loadSlot(slot)) return;
    sfx(this, 'select', 0.6);
    if (!state.run) state.startRun();
    state.save();
    // T016: 방 안에서 끊긴 판은 그 방을 처음부터 다시 (지도로 건너뛰기 방지)
    const t = resumeTarget(state.run!);
    fadeTo(this, t.scene, t.data);
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);
    add(txt(this, W / 2, 30, this.mode === 'new' ? '새로 시작하기 — 세이브 파일 선택' : '이어하기 — 세이브 파일 선택', 16, COLORS.gold).setOrigin(0.5));
    add(txt(this, W / 2, 52, this.mode === 'new' ? '빈 칸을 고르면 새 가문이 시작됩니다. 저장된 칸을 고르면 덮어씁니다.' : '이어서 할 가문을 고르세요.', 9, COLORS.dim).setOrigin(0.5));
    const keys = ['ONE', 'TWO', 'THREE'];
    for (let i = 1; i <= SLOT_COUNT; i++) {
      const y = 100 + (i - 1) * 70;
      const s = slotSummary(i);
      let label: string;
      if (!s) label = `${i}. 비어 있음`;
      else {
        const L = s.legacy;
        const r = s.run;
        const when = s.savedAt ? new Date(s.savedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
        const where = r ? `${r.hero.name} Lv.${r.hero.level} · ${r.floor}층 방 ${r.roomsCleared}` : '출발 대기';
        label = `${i}. ${L.familyName} 가문 ${L.generation}대 — ${where}\n영면 ${L.graves.length}명 · 영혼 ${L.souls}${when ? ` · ${when}` : ''}${isRecovered(i) ? ' · 백업에서 복구' : ''}`;
      }
      if (this.confirm === i) label = `${i}. 정말 덮어쓸까요? 한 번 더 누르면 새 가문으로 시작 (되돌릴 수 없음)`;
      const disabled = this.mode === 'continue' && !s;
      add(button(this, W / 2, y, 440, 56, label, () => this.pick(i), { size: 10, hotkey: keys[i - 1], disabled, color: this.confirm === i ? COLORS.red : undefined }));
    }
    add(panel(this, W / 2, H - 22, 120, 20));
    add(button(this, W / 2, H - 22, 120, 20, '뒤로 (ESC)', () => fadeTo(this, 'Title', undefined, 150), { size: 9 }));
  }
}
