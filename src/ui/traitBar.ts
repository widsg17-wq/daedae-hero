import { genKey } from '../data/genAssets';
import Phaser from 'phaser';
import { lvMark, MAX_TRAIT_LV, TRAIT_BY_ID, traitDesc } from '../data/traits';
import { traitLevel, type Legacy } from '../logic/lineage';
import { txt, W } from './ui';

/**
 * 화면 위쪽 저주·축복 표시줄 (오너): 축복=초록, 저주=빨강, 마우스를 올리면 효과 표시.
 * 가문 혈통이 바뀌면 스스로 다시 그린다. 스크롤되는 씬에서도 고정 (scrollFactor 0).
 */
export function drawTraitBar(scene: Phaser.Scene, legacy: Legacy, y = 36, x0 = 8, maxX = W - 180): void {
  let objs: Phaser.GameObjects.GameObject[] = [];
  let key = '';
  const tipBg = scene.add.rectangle(0, 0, 10, 10, 0x0d0a12, 0.95).setOrigin(0, 0).setStrokeStyle(1, 0x6b5a8a).setScrollFactor(0).setDepth(2001).setVisible(false);
  const tip = txt(scene, 0, 0, '', 9).setOrigin(0, 0).setScrollFactor(0).setDepth(2002).setVisible(false);
  const hideTip = () => (tipBg.setVisible(false), tip.setVisible(false));

  const render = () => {
    objs.forEach((o) => o.destroy());
    objs = [];
    hideTip();
    // 축복 먼저, 저주 다음
    const ids = [...legacy.traits].filter((t) => TRAIT_BY_ID[t]).sort((a, b) => (TRAIT_BY_ID[a].kind === TRAIT_BY_ID[b].kind ? 0 : TRAIT_BY_ID[a].kind === 'blessing' ? -1 : 1));
    let x = x0;
    for (const id of ids) {
      const t = TRAIT_BY_ID[id];
      const lv = traitLevel(legacy, id);
      const curse = t.kind === 'curse';
      const label = txt(scene, 0, 0, `${t.name}${lvMark(lv)}`, 8, curse ? '#ff8a80' : '#b9f6ca').setOrigin(0, 0.5);
      const w = label.width + 8;
      if (x + w > maxX) break;
      const bg = scene.add.rectangle(x, y, w, 13, curse ? 0x3a1420 : 0x14301f, 0.9).setOrigin(0, 0.5).setStrokeStyle(1, curse ? 0xb23a48 : 0x3fae6a);
      label.setPosition(x + 4, y);
      // 생성 아이콘 gen:icon_trait_<id> 있으면 이름표 앞에, 없으면 공용 축복/저주 아이콘(icon_blessing/icon_curse)
      const own = genKey(`icon_trait_${id}`);
      const gk = scene.textures.exists(own) ? own : genKey(curse ? 'icon_curse' : 'icon_blessing');
      if (scene.textures.exists(gk)) {
        const ic = scene.add.image(x + 6, y, gk).setDisplaySize(10, 10).setScrollFactor(0).setDepth(2000.6);
        objs.push(ic);
        label.setX(x + 13);
        bg.setSize(w + 9, 13);
        x += 9;
      }
      bg.setScrollFactor(0).setDepth(2000);
      label.setScrollFactor(0).setDepth(2000.5);
      bg.setInteractive();
      const bx = x;
      bg.on('pointerover', () => {
        tip.setText(`${curse ? '저주' : '축복'} [${t.name}] ${lv}/${MAX_TRAIT_LV}단계\n${traitDesc(t, lv)}\n(대대손손 계승)`);
        const tx = Math.min(bx, W - tip.width - 12);
        tip.setPosition(tx + 4, y + 10).setVisible(true);
        tipBg.setPosition(tx, y + 7).setSize(tip.width + 8, tip.height + 6).setVisible(true);
      });
      bg.on('pointerout', hideTip);
      objs.push(bg, label);
      x += w + 4;
    }
  };
  const check = () => {
    const k = legacy.traits.map((t) => `${t}:${traitLevel(legacy, t)}`).join(',');
    if (k !== key) {
      key = k;
      render();
    }
  };
  check();
  scene.events.on('update', check);
  scene.events.once('shutdown', () => {
    scene.events.off('update', check);
    objs = [];
  });
}
