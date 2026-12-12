import { newLegacy, newRun, type Legacy, type Run } from './logic/lineage';
import { newSeed } from './logic/rng';
import { lastSlot, loadSave, slotSummary, SLOT_COUNT, writeSave } from './logic/save';
import { settings } from './settings';

/** 게임 전역 상태 (씬 간 공유). 씬 전환마다 save()로 저장. */
class GameState {
  legacy: Legacy;
  run: Run | null;
  /** 지금 쓰는 세이브 슬롯 (1~3) */
  slot: number;

  constructor() {
    this.slot = lastSlot();
    const s = loadSave(this.slot);
    this.legacy = s?.legacy ?? newLegacy();
    this.run = s?.run ?? null;
  }

  /** 세이브가 하나라도 있는지 */
  hasAnySave(): boolean {
    for (let i = 1; i <= SLOT_COUNT; i++) if (slotSummary(i)) return true;
    return false;
  }

  /** 이어하기: 슬롯 불러오기 */
  loadSlot(slot: number): boolean {
    const s = loadSave(slot);
    if (!s) return false;
    this.slot = slot;
    this.legacy = s.legacy;
    this.run = s.run;
    return true;
  }

  /** 새로 시작하기: 슬롯을 새 가문으로 덮어씀 */
  newGame(slot: number): void {
    this.slot = slot;
    this.legacy = newLegacy(randomFamilyName());
    this.run = null;
    this.startRun();
  }

  startRun(): Run {
    this.legacy.seedCounter += 1;
    this.run = newRun(this.legacy, newSeed(), settings.heroGender);
    this.save();
    return this.run;
  }

  save(): void {
    writeSave({ legacy: this.legacy, run: this.run }, this.slot);
  }

  reset(): void {
    this.legacy = newLegacy();
    this.run = null;
    this.save();
  }
}

const FAMILY = ['용씨', '강씨', '한씨', '백씨', '서씨', '마씨', '도씨', '남궁씨', '황보씨', '제갈씨'];
function randomFamilyName(): string {
  return FAMILY[Math.floor(Math.random() * FAMILY.length)];
}

export const state = new GameState();

/** 개발용: 브라우저 콘솔에서 window.__dd 로 상태 확인 */
(globalThis as Record<string, unknown>).__dd = state;
