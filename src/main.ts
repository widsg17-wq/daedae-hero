import { VaultScene } from './scenes/Vault';
import { SaveSlotsScene } from './scenes/SaveSlots';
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
import { SettingsScene } from './scenes/Settings';
import { SkillsScene } from './scenes/Skills';
import { StarterScene } from './scenes/Starter';
import { InventoryScene } from './scenes/Inventory';
import { BestiaryScene } from './scenes/Bestiary';
import { PauseScene } from './scenes/Pause';
import { EndingScene } from './scenes/Ending';
import { VictoryPickScene } from './scenes/VictoryPick';
import { volume } from './audio';
import { settings } from './settings';

volume.bgm = settings.bgmVolume;
volume.sfx = settings.sfxVolume;
import { applyUiZoom, GAME_H, GAME_W } from './ui/ui';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#0d0a12',
  pixelArt: true,
  roundPixels: true,
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, DepartureScene, MapScene, BattleScene, BattleUIScene, LevelUpScene, RoomScene, DeathScene, LegacyScene, SkillsScene, StarterScene, SettingsScene, InventoryScene, VaultScene, SaveSlotsScene, PauseScene, BestiaryScene, EndingScene, VictoryPickScene],
});

// 모든 씬: create 직후 카메라를 풀HD 배율로 (전투는 자체 줌 × UI_ZOOM)
game.events.once('ready', () => {
  for (const sc of game.scene.scenes) sc.events.on('create', () => applyUiZoom(sc));
});

/** 스모크 테스트·디버깅용 */
(globalThis as Record<string, unknown>).__game = game;
(globalThis as Record<string, unknown>).__settings = settings;
