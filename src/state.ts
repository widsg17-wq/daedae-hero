import { newLegacy, newRun, type Legacy, type Run } from './logic/lineage';
import { newSeed } from './logic/rng';
import { loadSave, writeSave } from './logic/save';
import { settings } from './settings';

/** 게임 전역 상태 (씬 간 공유). 씬 전환마다 save()로 저장. */
class GameState {
  legacy: Legacy;
  run: Run | null;

  constructor() {
    const s = loadSave();
    this.legacy = s?.legacy ?? newLegacy();
    this.run = s?.run ?? null;
  }

  startRun(): Run {
    this.legacy.seedCounter += 1;
    this.run = newRun(this.legacy, newSeed(), settings.heroGender);
    this.save();
    return this.run;
  }

  save(): void {
    writeSave({ legacy: this.legacy, run: this.run });
  }

  reset(): void {
    this.legacy = newLegacy();
    this.run = null;
    this.save();
  }
}

export const state = new GameState();

/** 개발용: 브라우저 콘솔에서 window.__dd 로 상태 확인 */
(globalThis as Record<string, unknown>).__dd = state;
