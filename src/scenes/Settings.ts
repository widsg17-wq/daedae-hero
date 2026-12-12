import Phaser from 'phaser';
import { sfx, volume } from '../audio';
import { saveSettings, settings, type GenderSetting, HERO_LOOKS, LOOK_NAME, type LookSetting } from '../settings';
import { button, COLORS, fadeTo, H, txt, W } from '../ui/ui';

/** 설정 화면 (GDD 7.1) */
export class SettingsScene extends Phaser.Scene {
  private objs: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Settings');
  }

  create(): void {
    this.objs = [];
    this.add.rectangle(W / 2, H / 2, W, H, 0x120d1a);
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => this.back());
  }

  private back(): void {
    saveSettings();
    fadeTo(this, 'Title', undefined, 150);
  }

  private render(): void {
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    const on = (b: boolean) => (b ? '켜짐' : '꺼짐');
    const genderName: Record<GenderSetting, string> = { random: '랜덤', m: '남자 고정', f: '여자 고정' };
    const nextGender: Record<GenderSetting, GenderSetting> = { random: 'm', m: 'f', f: 'random' };
    const rows: [string, () => void][] = [
      [`사망 연출 (드워프 수레): ${on(settings.showDeathScene)}`, () => (settings.showDeathScene = !settings.showDeathScene)],
      [`출발 연출 (가족 배웅): ${on(settings.showDepartureScene)}`, () => (settings.showDepartureScene = !settings.showDepartureScene)],
      [`용사 성별: ${genderName[settings.heroGender]}`, () => (settings.heroGender = nextGender[settings.heroGender])],
      [`용사 외형: ${LOOK_NAME[settings.heroLook]}  ◀ ▶`, () => {
        const order: LookSetting[] = [...HERO_LOOKS, 'random'];
        settings.heroLook = order[(order.indexOf(settings.heroLook) + 1) % order.length];
      }],
      [`화면 흔들림: ${on(settings.screenShake)}`, () => (settings.screenShake = !settings.screenShake)],
      [`배경음 볼륨: ${Math.round(settings.bgmVolume * 100)}%`, () => (settings.bgmVolume = settings.bgmVolume >= 0.99 ? 0 : Math.round((settings.bgmVolume + 0.25) * 4) / 4)],
      [`효과음 볼륨: ${Math.round(settings.sfxVolume * 100)}%`, () => (settings.sfxVolume = settings.sfxVolume >= 0.99 ? 0 : Math.round((settings.sfxVolume + 0.25) * 4) / 4)],
    ];
    this.objs.push(txt(this, W / 2, 40, '설정', 18, COLORS.gold).setOrigin(0.5));
    rows.forEach(([label, fn], i) => {
      this.objs.push(button(this, W / 2, 80 + i * 30, 360, 24, label, () => {
        fn();
        volume.bgm = settings.bgmVolume;
        volume.sfx = settings.sfxVolume;
        saveSettings();
        sfx(this, 'select');
        this.render();
      }, { size: 11 }));
    });
    // 외형 미리보기
    const pv = settings.heroLook === 'random' ? HERO_LOOKS : [settings.heroLook];
    pv.forEach((l, i) => this.objs.push(this.add.sprite(W / 2 + 210 + (i - (pv.length - 1) / 2) * 18, 80 + 3 * 30, 'dungeon').play(`${l}_m_idle`)));
    this.objs.push(txt(this, W / 2, 318, '성별 고정은 다음에 출발하는 용사부터, 배웅하는 아이에게도 적용됩니다.', 9, COLORS.dim).setOrigin(0.5));
    this.objs.push(button(this, W / 2, H - 26, 160, 24, '돌아가기 (ESC)', () => this.back(), { size: 11 }));
  }
}
