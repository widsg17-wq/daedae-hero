import Phaser from 'phaser';
import { setBgmVolume, sfx, volume } from '../audio';
import { saveSettings, settings } from '../settings';
import { nextVolume } from '../logic/options';
import { state } from '../state';
import { button, COLORS, H, HOTKEYS, panel, txt, W } from '../ui/ui';

type From = 'Battle' | 'Map';

/**
 * 일시정지 메뉴 (T017, ESC) — 전투·지도 위에 겹쳐 뜬다.
 * 아래 씬은 scene.pause로 멈춘다(물리·타이머·트윈·입력 모두 정지).
 * 계속 / 옵션(배경음·효과음 볼륨, 화면 흔들림) / 포기(확인 후 이번 용사의 여정 종료 → 사망 처리).
 */
export class PauseScene extends Phaser.Scene {
  private from: From = 'Battle';
  private objs: Phaser.GameObjects.GameObject[] = [];
  private confirming = false;

  constructor() {
    super('Pause');
  }

  init(data: { from?: From }): void {
    this.from = data.from ?? 'Battle';
    this.objs = [];
    this.confirming = false;
  }

  create(): void {
    this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6);
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => (this.confirming ? ((this.confirming = false), this.render()) : this.resume()));
  }

  private resume(): void {
    saveSettings();
    sfx(this, 'select', 0.5);
    this.events.emit('closed');
    this.scene.stop();
  }

  private giveUp(): void {
    saveSettings();
    this.events.emit('giveup');
    this.scene.stop();
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    // 이전 렌더에서 등록한 숫자키 핫키 제거 (버튼이 다시 등록함)
    for (const k of HOTKEYS) this.input.keyboard?.removeAllListeners(`keydown-${k}`);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => (this.objs.push(o), o);
    add(panel(this, W / 2, H / 2, 300, 236));
    if (this.confirming) {
      add(txt(this, W / 2, 110, '여정을 포기할까요?', 16, COLORS.red).setOrigin(0.5));
      const run = state.run;
      const who = run ? `${run.hero.name}의 여정이 여기서 끝나고` : '여정이 끝나고';
      add(txt(this, W / 2, 152, `${who}\n사망과 똑같이 처리됩니다.\n(모은 영혼은 가문에 남고, 얻은 장비가 있으면 하나가 가보함에 남습니다)`, 9, COLORS.dim).setOrigin(0.5));
      add(button(this, W / 2, 206, 200, 24, '1. 포기한다', () => this.giveUp(), { size: 11, hotkey: HOTKEYS[0], color: COLORS.red }));
      add(button(this, W / 2, 236, 200, 24, '2. 돌아가기 (ESC)', () => ((this.confirming = false), this.render()), { size: 11, hotkey: HOTKEYS[1] }));
      return;
    }
    add(txt(this, W / 2, 84, '일시정지', 18, COLORS.gold).setOrigin(0.5));
    const on = (b: boolean) => (b ? '켜짐' : '꺼짐');
    const apply = () => {
      setBgmVolume(settings.bgmVolume);
      volume.sfx = settings.sfxVolume;
      saveSettings();
      sfx(this, 'select', 0.5);
      this.render();
    };
    const rows: [string, () => void, string?][] = [
      ['계속하기 (ESC)', () => this.resume()],
      [`배경음 볼륨: ${Math.round(settings.bgmVolume * 100)}%`, () => ((settings.bgmVolume = nextVolume(settings.bgmVolume)), apply())],
      [`효과음 볼륨: ${Math.round(settings.sfxVolume * 100)}%`, () => ((settings.sfxVolume = nextVolume(settings.sfxVolume)), apply())],
      [`화면 흔들림: ${on(settings.screenShake)}`, () => ((settings.screenShake = !settings.screenShake), apply())],
      ['여정 포기', () => ((this.confirming = true), sfx(this, 'select', 0.5), this.render()), COLORS.red],
    ];
    rows.forEach(([label, fn, color], i) =>
      add(button(this, W / 2, 116 + i * 30, 240, 24, `${i + 1}. ${label}`, fn, { size: 11, hotkey: HOTKEYS[i], color })),
    );
    add(txt(this, W / 2, 274, this.from === 'Battle' ? '전투가 멈춰 있습니다' : '지도', 8, COLORS.dim).setOrigin(0.5));
  }
}
