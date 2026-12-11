import Phaser from 'phaser';
import { BattleScene } from './scenes/Battle';
import { BattleUIScene } from './scenes/BattleUI';
import { BootScene } from './scenes/Boot';
import { DeathScene } from './scenes/Death';
import { DepartureScene } from './scenes/Departure';
import { LegacyScene } from './scenes/Legacy';
import { LevelUpScene } from './scenes/LevelUp';
import { MapScene } from './scenes/Map';
import { RoomScene } from './scenes/Room';
import { TitleScene } from './scenes/Title';
import { H, W } from './ui/ui';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#0d0a12',
  pixelArt: true,
  roundPixels: true,
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, DepartureScene, MapScene, BattleScene, BattleUIScene, LevelUpScene, RoomScene, DeathScene, LegacyScene],
});

/** 스모크 테스트·디버깅용 */
(globalThis as Record<string, unknown>).__game = game;
