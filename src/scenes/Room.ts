import Phaser from 'phaser';
import { floorTile } from '../ui/genArt';
import { anim, ATLAS, CAST } from '../data/sprites';
import { genKey } from '../data/genAssets';
import { STORY_EVENTS } from '../data/storyEvents';
import { availableEvents, cleansePrice, discounted, takeShopDiscount, fillDesc, isNeutralOption, optionDisabled, optionLabel, resolveOption, type EventCtx } from '../logic/events';
import { bossForFloor } from '../data/enemies';
import { sfx } from '../audio';
import { CATEGORY_NAME, FORGE, isPct, RARITIES, itemName, itemStatText, RARITY_INFO, ROOM_DROP_CHANCE, SUBSTAT_BY_ID, type EquipSlot, type Item } from '../data/equipment';
import { forgeChanceText, forgePreview, nextForgeStep, tryForge, type ForgeResult } from '../logic/forge';
import { drawEquipDoll, ItemTip } from '../ui/equipPanel';
import { heroSpriteKey, settings } from '../settings';
import { categoryOf, compareOpts, currentFor, freeSlotFor, generateItem, itemPrice, rollRarity, wornIds } from '../logic/equipment';
import { itemDesc, itemIcon, rarityTag } from '../ui/itemUi';
import { lvMark, MAX_TRAIT_LV, TRAITS, TRAIT_BY_ID, traitDesc, type TraitDef } from '../data/traits';
import { destroyEquipped, pickUpItem, replaceItem, addTrait, removeTrait, traitLevel, upgradeTrait, applyRoomClearHeal, deriveHero } from '../logic/lineage';
import { mapForFloor, NORMAL_FLOORS } from '../logic/map';
import { Rng, newSeed } from '../logic/rng';
import { state } from '../state';
import { button, COLORS, fadeTo, H, HOTKEYS, panel, txt, W } from '../ui/ui';
import { drawHud, type Hud } from '../ui/hud';

type RoomType = 'encounter' | 'event' | 'shop' | 'forge' | 'loot' | 'floorclear' | 'ending' | 'result';

/** 기존(이야기 이벤트 이전) 방 제목 → 삽화 id (gen:<id>) */
const TITLE_ART: Record<string, string> = {
  '떠도는 성직자': 'event_priest',
  '마녀의 거래': 'event_witch',
  '운명의 점쟁이': 'event_fortune',
  '봉인된 관': 'event_coffin',
  '정화의 제단': 'event_purify_altar',
  '피의 성배': 'event_blood_grail',
  '타락한 우상': 'event_corrupt_idol',
  '망각의 샘': 'event_lethe_spring',
  '조용한 분수': 'event_fountain',
  '수상한 보물상자': 'event_chest',
  '쓰러진 선조의 흔적': 'event_ancestor_mark',
  '고블린 상점': 'scene_shop',
};

interface Option {
  label: string;
  run: () => string | void;
  disabled?: boolean;
}

/**
 * 비전투 방. M1에서는 간단한 선택지 형태.
 * TODO(T030~T032): 인카운터/이벤트/상점 정식 구현으로 교체
 */
export class RoomScene extends Phaser.Scene {
  private kind: RoomType = 'event';
  private item: Item | null = null;
  private boss = false;
  private elite = false;
  private next: 'floorclear' | 'ending' | null = null;
  private rng = new Rng(1);
  private objs: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Room');
  }

  /** 이벤트 전투 뒤 결과 문장 */
  private resultText = '';
  /** 이벤트 보상 장비 교체 확인 */
  private pendingPick = false;
  /** 낮은 등급 교체 확인 중 */
  private downgradeOk = false;

  init(data: { type: RoomType; item?: Item; boss?: boolean; elite?: boolean; next?: 'floorclear' | 'ending'; text?: string; pending?: boolean }): void {
    this.pendingPick = !!data.pending;
    this.kind = data.type;
    this.resultText = data.text ?? '';
    this.art = null;
    this.item = data.item ?? null;
    this.boss = !!data.boss;
    this.elite = !!data.elite;
    this.next = data.next ?? null;
    this.rng = new Rng(newSeed());
    this.objs = [];
  }

  create(): void {
    this.cameras.main.fadeIn(300);
    this.add.rectangle(W / 2, H / 2, W, H, 0x150f1d);
    for (let x = 0; x < W; x += 32) for (let y = 40; y < H; y += 32) floorTile(this, x + 16, y + 16).setScale(2).setAlpha(0.12);
    const run = state.run!;
    this.hud = drawHud(this, run, deriveHero(run.hero, state.legacy));
    if (this.kind === 'encounter') this.encounter();
    else if (this.kind === 'event') this.event();
    else if (this.kind === 'shop') this.shop();
    else if (this.kind === 'forge') this.openForge(FORGE.attempts, () => this.leave());
    else if (this.kind === 'loot') this.loot();
    else if (this.kind === 'ending') this.ending();
    else if (this.kind === 'result') {
      if (run.pendingChoice?.length) this.pickView('승리!', this.resultText);
      else this.show('승리!', this.resultText, null, [{ label: '지도로 돌아간다', run: () => this.leave() }]);
    }
    else this.floorClear();
  }

  /** 이번 화면의 삽화 id (gen:event_<id>, 없으면 스프라이트) */
  private art: string | null = null;

  private show(title: string, desc: string, sprite: string | null, options: Option[], art?: string | null): void {
    art = this.art = art !== undefined ? art : (TITLE_ART[title] ?? this.art);
    // 고를 수 있는 선택지가 하나도 없으면 막히지 않게 '떠난다'를 추가
    if (options.length && options.every((o) => o.disabled)) options = [...options, { label: '그냥 떠난다', run: () => this.leave() }];
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.input.keyboard?.removeAllListeners();
    this.objs.push(panel(this, W / 2, 200, 460, 280));
    const artKey = art ? genKey(art) : '';
    const hasArt = !!art && this.textures.exists(artKey) && options.length <= 4;
    if (hasArt) {
      this.objs.push(this.add.image(W / 2, 102, artKey).setDisplaySize(128, 72));
      sprite = null;
    }
    if (sprite) {
      // 발끝을 제목 위에 고정 (큰 보스 시트도 제목을 가리지 않게)
      const s = this.add.sprite(W / 2, 118, ATLAS).setOrigin(0.5, 1);
      if (this.anims.exists(sprite)) s.play(sprite);
      else s.setFrame(sprite);
      s.setScale(s.height > 40 ? 1.4 : 2);
      this.objs.push(s);
    }
    const ty = hasArt ? 150 : sprite ? 132 : 90;
    this.objs.push(txt(this, W / 2, ty, title, 16, COLORS.gold).setOrigin(0.5));
    const d = txt(this, W / 2, ty + 18, desc, 11).setOrigin(0.5, 0).setWordWrapWidth(420);
    this.objs.push(d);
    // 선택지가 많으면 위로, 설명이 길면 아래로
    const by = Math.max(Math.min(232, 334 - (options.length - 1) * 30), Math.ceil(d.y + d.height + 14));
    options.forEach((o, i) => {
      this.objs.push(
        button(this, W / 2, by + i * 30, 448, 26, `${i + 1}. ${o.label}`, () => {
          sfx(this, 'select');
          const result = o.run();
          if (typeof result === 'string') this.show(title, result, sprite, [{ label: '지도로 돌아간다', run: () => this.leave() }]);
        }, { size: o.label.length > 46 ? 8 : o.label.length > 34 ? 9 : 11, hotkey: HOTKEYS[i], disabled: o.disabled }),
      );
    });
  }

  private leave(): void {
    const run = state.run!;
    // 비전투 방도 방 클리어로 친다 (전투 후 보상 화면 loot/floorclear는 이미 계산됨)
    if (this.kind === 'encounter' || this.kind === 'event' || this.kind === 'shop' || this.kind === 'forge') {
      run.roomsCleared++;
      run.pendingRoom = null;
      applyRoomClearHeal(run.hero, deriveHero(run.hero, state.legacy));
    }
    run.pendingChoice = undefined;
    state.save();
    // 이벤트로 얻었는데 같은 부위가 차 있던 장비: 교체할지 하나씩 묻는다 (오너 2026-12-13)
    const pend = run.pendingLoot?.shift();
    if (pend) {
      state.save();
      return void fadeTo(this, 'Room', { type: 'loot', item: pend, pending: true, next: this.kind === 'loot' ? this.next ?? undefined : undefined });
    }
    // 보스 보상 후에는 층 클리어/엔딩으로
    if (this.kind === 'loot' && this.next) return void fadeTo(this, 'Room', { type: this.next });
    // 비전투 방도 방 클리어당 15% 장비 드랍 (GDD 6.4)
    if ((this.kind === 'encounter' || this.kind === 'event' || this.kind === 'shop') && this.rng.chance(ROOM_DROP_CHANCE)) return void fadeTo(this, 'Room', { type: 'loot' });
    fadeTo(this, 'Map');
  }

  private hud: Hud | null = null;

  /** HUD를 지금 상태로 다시 그림 (회복·구매 뒤) */
  private refreshHud(): void {
    const run = state.run;
    if (run && this.hud) this.hud.update(run, deriveHero(run.hero, state.legacy));
  }

  /** 회복 연출 (오너 2026-12-14): 회복음 + 화면 초록 번쩍임 + 체력 바 번쩍임 + '+N' 글자 */
  private healFx(n: number): void {
    if (n <= 0) return;
    sfx(this, 'heal', 0.8);
    this.cameras.main.flash(260, 120, 255, 150);
    this.refreshHud();
    const flashBar = this.add.rectangle(8, 22, 140, 8, 0xb9f6ca, 0.9).setOrigin(0, 0.5).setDepth(1001);
    this.tweens.add({ targets: flashBar, alpha: 0, duration: 500, repeat: 1, onComplete: () => flashBar.destroy() });
    const t = txt(this, 160, 40, `HP +${n}`, 14, COLORS.green).setOrigin(0, 0.5).setStroke('#000', 4).setDepth(1001);
    this.tweens.add({ targets: t, y: 28, alpha: 0, delay: 500, duration: 700, onComplete: () => t.destroy() });
  }

  private heal(ratio: number): number {
    const h = state.run!.hero;
    const max = deriveHero(h, state.legacy).maxHp;
    const before = h.hp;
    h.hp = Math.min(max, h.hp + max * ratio);
    const n = Math.round(h.hp - before);
    this.healFx(n);
    return n;
  }

  private tName(t: TraitDef, lv = traitLevel(state.legacy, t.id) || 1): string {
    return `${t.name}${lvMark(lv)}`;
  }

  /** 새 저주/축복을 얻는다. 더 얻을 게 없으면 가진 것 중 하나가 강화된다. */
  private gainTrait(kind: 'blessing' | 'curse'): string {
    const L = state.legacy;
    const word = kind === 'curse' ? '저주' : '축복';
    const fresh = TRAITS.filter((t) => t.kind === kind && !L.traits.includes(t.id));
    if (fresh.length) {
      const t = this.rng.pick(fresh);
      addTrait(L, t.id);
      return `${word} [${t.name}] — ${traitDesc(t)}`;
    }
    const up = this.owned(kind, true);
    if (up.length) {
      const t = this.rng.pick(up);
      upgradeTrait(L, t.id);
      return `${word} [${this.tName(t)}]이(가) 더 짙어졌다 — ${traitDesc(t, traitLevel(L, t.id))}`;
    }
    return '아무 일도 일어나지 않았다.';
  }

  /** 가진 저주/축복 (upgradable이면 최대 단계 제외) */
  private owned(kind: 'blessing' | 'curse', upgradable = false): TraitDef[] {
    const L = state.legacy;
    return L.traits.map((id) => TRAIT_BY_ID[id]).filter((t): t is TraitDef => !!t && t.kind === kind && (!upgradable || traitLevel(L, t.id) < MAX_TRAIT_LV));
  }

  private encounter(): void {
    const L = state.legacy;
    const owned = new Set(L.traits);
    const bless = TRAITS.filter((t) => t.kind === 'blessing' && !owned.has(t.id));
    const curse = TRAITS.filter((t) => t.kind === 'curse' && !owned.has(t.id));
    const r = this.rng;
    const run = state.run!;
    const kinds: (() => void)[] = [];

    // 떠도는 성직자: 축복 2개 중 선택
    if (bless.length)
      kinds.push(() => {
        const picks = r.shuffle([...bless]).slice(0, 2);
        const opts: Option[] = picks.map((b) => ({ label: `[${b.name}] ${traitDesc(b)}`, run: () => (addTrait(L, b.id), `가문의 피에 [${b.name}]이(가) 깃들었다.`) }));
        this.show('떠도는 성직자', '낡은 법의를 입은 노인이 당신 가문의 문장을 알아본다.\n"그 피에 축복을 내려 주지. 대대로 이어질 것이네."\n\n(선택한 축복은 대대손손 계승됩니다)', anim(CAST.cleric), opts);
      });
    // 마녀의 거래: 축복 + 저주 확정
    if (bless.length && curse.length)
      kinds.push(() => {
        const b = r.pick(bless), c = r.pick(curse);
        this.show('마녀의 거래', `"힘을 원하나? 대가는 네 자손들이 치르게 될 거야."\n\n축복 [${b.name}] ${traitDesc(b)}\n저주 [${c.name}] ${traitDesc(c)}\n(둘 다 대대손손 계승됩니다)`, anim(CAST.witch), [
          { label: `거래한다 (${b.name} + ${c.name})`, run: () => (addTrait(L, b.id), addTrait(L, c.id), `가문의 피에 [${b.name}]과(와) [${c.name}]이(가) 새겨졌다.`) },
          { label: '거절한다', run: () => '마녀가 혀를 차며 사라졌다.' },
        ]);
      });
    // 운명의 점쟁이: 확률 의존 — 50% 축복 / 50% 저주
    kinds.push(() => {
      this.show('운명의 점쟁이', '눈을 가린 점쟁이가 카드 한 장을 내민다.\n"뒤집어 보게. 운명은 반반이라네."\n\n앞면(50%): 축복을 얻는다 · 뒷면(50%): 저주를 얻는다\n(이미 다 가졌으면 가진 것이 강화 · 대대손손 계승)', anim(CAST.witch), [
        { label: '카드를 뒤집는다 (축복 50% / 저주 50%)', run: () => (r.chance(0.5) ? `앞면! ${this.gainTrait('blessing')}` : `뒷면… ${this.gainTrait('curse')}`) },
        { label: '운명을 시험하지 않는다', run: () => '"겁쟁이의 피도 피지." 점쟁이가 웃었다.' },
      ]);
    });
    // 봉인된 관: 확률 의존 — 금화는 확정, 30% 축복 / 70% 저주
    kinds.push(() => {
      const g = 25 + run.floor * 10;
      const small = Math.round(g / 3);
      this.show('봉인된 관', `쇠사슬로 묶인 관 위에 금화가 쌓여 있다.\n봉인을 뜯으면 더 많은 것이 나올지도 모른다.`, 'chest_full_open_anim_f0', [
        { label: `봉인을 뜯는다 (금화 +${g}, 축복 30% / 저주 70%)`, run: () => ((run.gold += g), r.chance(0.3) ? `빛이 새어 나왔다! ${this.gainTrait('blessing')}` : `검은 연기가 피어올랐다… ${this.gainTrait('curse')}`) },
        { label: `위에 놓인 금화만 챙긴다 (+${small})`, run: () => ((run.gold += small), '조심스럽게 금화만 챙겼다.') },
      ]);
    });
    // 이야기 인카운터(사람·존재와의 선택)가 대부분, 축복·저주 인카운터는 가끔
    if (!this.playStory('encounter', 0.7)) r.pick(kinds)();
  }

  /** 이야기 이벤트 하나를 띄운다 (확률 p). 이번 판에서 본 것은 되도록 다시 안 나옴 */
  private playStory(kind: 'encounter' | 'event', p: number): boolean {
    const run = state.run!;
    const ctx: EventCtx = { run, legacy: state.legacy, rng: this.rng };
    const pool = availableEvents(STORY_EVENTS, kind, ctx, run.seenEvents ?? []);
    if (!pool.length || !this.rng.chance(p)) return false;
    const ev = this.rng.pick(pool);
    (run.seenEvents ??= []).push(ev.id);
    const opts = ev.options.filter((o) => !o.when || o.when(ctx));
    // 떠나기 선택지 필수: 아무 결과 없는 선택지가 없으면 '그냥 지나간다' 추가
    if (!ev.noLeave && !opts.some(isNeutralOption)) opts.push({ label: '그냥 지나간다', result: { text: '발걸음을 돌렸다.' } });
    const desc = fillDesc(ev.desc, ctx);
    this.art = `event_${ev.id}`;
    this.show(
      ev.title,
      desc,
      ev.sprite,
      opts.map((o) => ({
        label: optionLabel(o, ctx),
        disabled: optionDisabled(o, ctx),
        run: () => {
          const res = resolveOption(ctx, o);
          state.save();
          if (res.battle) {
            const b = res.battle;
            this.show(ev.title, `${fillDesc(res.text, ctx)}${res.lines.length ? `\n\n${res.lines.join('\n')}` : ''}`, ev.sprite, [{ label: '싸운다!', run: () => void fadeTo(this, 'Battle', { type: b.kind, event: b }) }]);
            return;
          }
          const text = `${fillDesc(res.text, ctx)}${res.lines.length ? `\n\n${res.lines.join('\n')}` : ''}`;
          if (run.pendingChoice?.length) return void this.pickView(ev.title, text);
          return text;
        },
      })),
    );
    return true;
  }

  /** 저주·축복을 지우거나 강화하는 이벤트 (오너). 조건이 맞는 것만 후보 */
  private traitEvents(): (() => void)[] {
    const L = state.legacy;
    const run = state.run!;
    const r = this.rng;
    const out: (() => void)[] = [];
    const curses = this.owned('curse');
    const blessings = this.owned('blessing');
    const upCurse = this.owned('curse', true);
    const upBless = this.owned('blessing', true);
    if (curses.length)
      out.push(() => {
        const cost = 20 + run.floor * 10;
        const c = r.pick(curses);
        this.show('정화의 제단', `맑은 불꽃이 타오르는 제단. 가문에 얽힌 저주 하나를 태워 없앨 수 있다.\n\n저주 [${this.tName(c)}] ${traitDesc(c, traitLevel(L, c.id))}`, 'wall_fountain_mid_blue_anim_f0', [
          { label: `금화 ${cost}를 바쳐 정화한다`, disabled: run.gold < cost, run: () => ((run.gold -= cost), removeTrait(L, c.id), `저주 [${c.name}]이(가) 가문의 피에서 씻겨 나갔다.`) },
          { label: '피로 씻는다 (최대 HP의 30% 잃음)', run: () => {
            const max = deriveHero(run.hero, L).maxHp;
            run.hero.hp = Math.max(1, run.hero.hp - max * 0.3);
            removeTrait(L, c.id);
            return `고통 끝에 저주 [${c.name}]이(가) 사라졌다.`;
          } },
          { label: '지나친다', run: () => '제단의 불빛이 희미해졌다.' },
        ]);
      });
    if (upBless.length)
      out.push(() => {
        const b = r.pick(upBless);
        const lv = traitLevel(L, b.id);
        this.show('피의 성배', `붉은 액체가 담긴 성배. 마시면 가문의 축복이 짙어진다고 한다.\n\n축복 [${b.name}] ${lv}→${lv + 1}단계\n${traitDesc(b, lv)} → ${traitDesc(b, lv + 1)}`, 'flask_big_red', [
          { label: '마신다 (최대 HP의 25% 잃음)', run: () => {
            const max = deriveHero(run.hero, L).maxHp;
            run.hero.hp = Math.max(1, run.hero.hp - max * 0.25);
            upgradeTrait(L, b.id);
            return `몸이 타들어 가는 듯하다… 축복 [${this.tName(b)}]이(가) 강해졌다.`;
          } },
          { label: '내려놓는다', run: () => '성배가 바닥에 스며들어 사라졌다.' },
        ]);
      });
    if (upCurse.length)
      out.push(() => {
        const c = r.pick(upCurse);
        const lv = traitLevel(L, c.id);
        const g = 40 + run.floor * 15, so = 6 + run.floor * 2;
        this.show('타락한 우상', `검은 우상이 속삭인다. "네 저주를 키워 다오. 보상은 넉넉히 주마."\n\n저주 [${c.name}] ${lv}→${lv + 1}단계\n${traitDesc(c, lv)} → ${traitDesc(c, lv + 1)}`, 'skull', [
          { label: `받아들인다 (금화 +${g}, 영혼 +${so})`, run: () => (upgradeTrait(L, c.id), (run.gold += g), (run.soulsThisRun += so), `저주 [${this.tName(c)}]이(가) 깊어졌다. 주머니는 묵직하다.`) },
          { label: '우상을 부순다', run: () => '우상이 산산조각 났다.' },
        ]);
      });
    if (blessings.length)
      out.push(() => {
        const b = r.pick(blessings);
        const so = 10 + run.floor * 4;
        this.show('망각의 샘', `이 물을 마시면 가문의 기억 하나를 잊는 대신 힘을 되찾는다고 한다.\n\n축복 [${this.tName(b)}] 제거 (${traitDesc(b, traitLevel(L, b.id))})`, 'wall_fountain_mid_blue_anim_f0', [
          { label: `마신다 (HP 전부 회복, 영혼 +${so})`, run: () => {
            removeTrait(L, b.id);
            run.hero.hp = deriveHero(run.hero, L).maxHp;
            run.soulsThisRun += so;
            return `축복 [${b.name}]을(를) 잊었다. 대신 몸이 가볍다.`;
          } },
          { label: '마시지 않는다', run: () => '샘물이 조용히 흘러간다.' },
        ]);
      });
    return out;
  }

  private event(): void {
    const r = this.rng;
    const run = state.run!;
    const traitEv = this.traitEvents();
    // 저주·축복 이벤트는 조건이 맞으면 40% 확률로 등장
    if (traitEv.length && r.chance(0.25)) return void r.pick(traitEv)();
    // 이야기 이벤트(스탯 판정·선택)가 대부분
    if (this.playStory('event', 0.8)) return;
    const events = [
      () =>
        this.show('조용한 분수', '맑은 물이 솟는 분수가 있다. 마왕성에 이런 곳이?', 'wall_fountain_mid_blue_anim_f0', [
          { label: '금화 12를 바치고 마신다 (HP 25% 회복)', disabled: run.gold < 12, run: () => ((run.gold -= 12), `HP를 ${this.heal(0.25)} 회복했다.`) },
          { label: '동전을 던져 소원을 빈다 (금화 -5)', disabled: run.gold < 5, run: () => {
            run.gold -= 5;
            if (r.chance(0.5)) { run.soulsThisRun += 6; return '분수가 빛났다! 영혼 6개를 얻었다.'; }
            return '아무 일도 일어나지 않았다.';
          } },
        ]),
      () =>
        this.show('수상한 보물상자', '방 한가운데에 상자가 덩그러니 놓여 있다.', 'chest_full_open_anim_f0', [
          { label: '연다', run: () => {
            if (r.chance(0.3)) { run.hero.hp = Math.max(1, run.hero.hp - 15); return '미믹이었다! 손을 물렸다. (HP -15)'; }
            const g = r.int(10, 25); run.gold += g; return `금화 ${g}개를 찾았다!`;
          } },
          { label: '무시한다', run: () => '현명한 선택일지도.' },
        ]),
      () =>
        this.show('쓰러진 선조의 흔적', `벽에 "${state.legacy.familyName} 가문 여기 잠들다"라는 낙서가 있다.`, 'skull', [
          { label: '묵념한다 (영혼 +3)', run: () => ((run.soulsThisRun += 3), '선조의 영혼이 힘을 보탰다.') },
          { label: '주변을 뒤진다', run: () => {
            const g = r.int(5, 15); run.gold += g; return `선조가 남긴 금화 ${g}개를 찾았다. 조금 미안하다.`;
          } },
        ]),
    ];
    r.pick(events)();
  }

  /**
   * 상점 (오너 2026-12-12): 리스트 대신 아이콘 격자. 마우스를 올리면 아래 설명창에 상세, 클릭하면 구매(짤랑 소리).
   * 상품: 회복약 · 저주 해주(저주가 있을 때) · 장비 6개
   */
  private shop(): void {
    const run = state.run!;
    const r = this.rng;
    const stock = [0, 1, 2, 3, 4, 5].map(() => generateItem(r, run.floor, rollRarity(r), { exclude: wornIds(run.hero.equipment) }));
    const sold = new Set<string>();
    // 갇힌 포로(T072 #46): 다음 상점 한 번 할인 — 들어오는 순간 꺼내 씀
    const disc = takeShopDiscount(run);
    if (disc > 0) {
      state.save();
      this.refreshHud();
    }
    type Ware = { key: string; name: string; price: () => number; desc: () => string; icon: (x: number, y: number) => Phaser.GameObjects.GameObject; buy: () => string; soldOut?: () => boolean; confirm?: () => string | null; block?: () => string | null; color?: string };
    const flask = (x: number, y: number, gen: string, frame: string) =>
      this.textures.exists(genKey(gen)) ? this.add.image(x, y, genKey(gen)).setDisplaySize(30, 30) : this.add.image(x, y, 'dungeon', frame).setScale(1.8);
    const wares: Ware[] = [
      // 회복약 (오너 2026-12-14: 무한 구매·회복 안 됨 버그): 상점마다 2병, 두 번째는 비쌈, 체력이 가득하면 못 삼
      {
        key: 'potion',
        name: '회복약',
        price: () => (potions === 0 ? 15 : 30),
        desc: () => `HP를 최대 HP의 40% 회복한다. (남은 ${POTION_MAX - potions}병)`,
        icon: (x, y) => flask(x, y, 'icon_potion', 'flask_big_red'),
        soldOut: () => potions >= POTION_MAX,
        block: () => (run.hero.hp >= deriveHero(run.hero, state.legacy).maxHp ? '체력이 이미 가득 차 있다.' : null),
        buy: () => {
          potions++;
          return `HP를 ${this.heal(0.4)} 회복했다.`;
        },
      },
    ];
    const curses = () => state.legacy.traits.filter((id) => TRAIT_BY_ID[id]?.kind === 'curse');
    if (curses().length)
      wares.push({
        key: 'cleanse',
        name: '저주 해주',
        price: () => cleansePrice(run.cleanses ?? 0, run.floor),
        desc: () => `가문의 저주 하나를 무작위로 푼다. 살 때마다 2배로 비싸진다.\n지금 저주: ${curses().map((id) => TRAIT_BY_ID[id].name).join(', ') || '없음'}`,
        icon: (x, y) => flask(x, y, 'icon_cleanse', 'flask_big_blue'),
        soldOut: () => !curses().length,
        buy: () => {
          run.cleanses = (run.cleanses ?? 0) + 1;
          const id = this.rng.pick(curses());
          removeTrait(state.legacy, id);
          return `저주 [${TRAIT_BY_ID[id].name}]이(가) 풀렸다.`;
        },
      });
    // 강화 기회 1회 (오너 2026-12-13): 드물게 판다
    if (r.chance(FORGE.shopChance)) {
      let used = false;
      wares.push({
        key: 'forge',
        name: '강화 기회 (1회)',
        price: () => FORGE.shopPrice + 20 * (run.floor - 1),
        desc: () => '고블린이 데려온 떠돌이 드워프가 장비 하나를 한 번 강화해 준다. (대장간과 같은 확률)',
        icon: (x, y) => (this.textures.exists(genKey('icon_forge_ticket')) ? this.add.image(x, y, genKey('icon_forge_ticket')).setDisplaySize(30, 30) : this.add.image(x, y, 'dungeon', 'weapon_hammer').setScale(1.4)),
        soldOut: () => used,
        buy: () => {
          used = true;
          this.time.delayedCall(0, () => this.openForge(1, () => render('강화를 마쳤다.')));
          return '';
        },
      });
    }
    for (const it of stock)
      wares.push({
        key: it.uid,
        name: itemName(it),
        price: () => itemPrice(it),
        color: RARITY_INFO[it.rarity].color,
        desc: () => {
          const cur = currentFor(run.hero.equipment, it);
          return `${itemDesc(it)}${cur ? `\n지금 장착: ${itemDesc(cur)}` : ''}`;
        },
        confirm: () => {
          const cur = currentFor(run.hero.equipment, it);
          return cur && !freeSlotFor(run.hero.equipment, it) ? `같은 부위에 [${itemName(cur)}] 장착 중${RARITIES.indexOf(it.rarity) < RARITIES.indexOf(cur.rarity) ? ` — ⚠ 지금 것보다 낮은 등급(${RARITY_INFO[cur.rarity].name} → ${RARITY_INFO[it.rarity].name})!` : ''} — 한 번 더 클릭하면 교체하고 이전 장비는 버린다.` : null;
        },
        icon: (x, y) => itemIcon(this, x, y, it, 34),
        soldOut: () => sold.has(it.uid),
        buy: () => {
          sold.add(it.uid);
          if (pickUpItem(run.hero, it) === 'equipped') return `${itemName(it)}을(를) 빈 칸에 바로 장착했다.`;
          const old = replaceItem(state.legacy, run.hero, it);
          return `${itemName(it)}(으)로 교체했다.${old.length ? ` 이전 ${old.map(itemName).join(', ')}은(는) 버렸다.` : ''}`;
        },
      });

    let potions = 0;
    const POTION_MAX = 2;
    let confirmKey: string | null = null;
    const render = (msg = '') => {
      this.objs.forEach((o) => o.destroy());
      this.objs = [];
      this.input.keyboard?.removeAllListeners();
      const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);
      add(panel(this, W / 2, 200, 500, 290));
      if (this.textures.exists(genKey('scene_shop'))) add(this.add.image(W / 2 - 190, 100, genKey('scene_shop')).setDisplaySize(96, 54));
      else add(this.add.sprite(W / 2 - 190, 104, ATLAS).play(anim(CAST.merchant)).setScale(2));
      add(txt(this, W / 2, 78, '고블린 상점', 16, COLORS.gold).setOrigin(0.5));
      add(txt(this, W / 2, 98, disc > 0 ? `"포로를 풀어 줬다며? 킥킥, 이번만 ${Math.round(disc * 100)}% 깎아 주지."` : '"킥킥, 금화만 있으면 뭐든 팔지."', 10, disc > 0 ? COLORS.green : COLORS.dim).setOrigin(0.5));
      add(txt(this, W / 2 + 230, 72, `보유 금화 ${run.gold}`, 11, COLORS.gold).setOrigin(1, 0.5));
      // 아이콘 격자 (한 줄 6칸)
      const cols = 6, cell = 62, top = 140;
      const tipBg = add(this.add.rectangle(W / 2, 290, 476, 62, 0x0d0a12, 0.9).setStrokeStyle(1, 0x6b5a8a));
      const tip = add(txt(this, W / 2 - 228, 264, msg || '상품에 마우스를 올리면 설명이 나온다. 클릭하면 산다.', 9, msg ? COLORS.green : COLORS.dim).setOrigin(0, 0).setWordWrapWidth(456).setAlign('left'));
      void tipBg;
      wares.forEach((w, i) => {
        const x = W / 2 - ((Math.min(cols, wares.length) - 1) * cell) / 2 + (i % cols) * cell;
        const y = top + Math.floor(i / cols) * 64;
        const price = discounted(w.price(), disc);
        const out = w.soldOut?.() ?? false;
        const poor = run.gold < price;
        const slot = add(this.add.rectangle(x, y, 44, 44, 0x1c1626).setStrokeStyle(1, out ? 0x3a3346 : 0x6b5a8a));
        const ic = add(w.icon(x, y) as Phaser.GameObjects.Image);
        if (out || poor) (ic as unknown as { setAlpha: (a: number) => void }).setAlpha(out ? 0.25 : 0.55);
        add(txt(this, x, y + 30, out ? '판매됨' : `${price}G`, 9, out ? COLORS.dim : poor ? COLORS.red : COLORS.gold).setOrigin(0.5));
        slot.setInteractive({ useHandCursor: !out });
        slot.on('pointerover', () => {
          slot.setStrokeStyle(2, 0xffe082);
          tip.setColor(COLORS.text).setText(`${w.name}  —  금화 ${price}${out ? '  (판매됨)' : poor ? '  (금화 부족)' : '  · 클릭해서 구매'}\n${w.desc()}`);
        });
        slot.on('pointerout', () => slot.setStrokeStyle(1, out ? 0x3a3346 : 0x6b5a8a));
        slot.on('pointerup', () => {
          if (out) return;
          if (run.gold < price) {
            sfx(this, 'select', 0.4, 0.6);
            tip.setColor(COLORS.red).setText(`금화가 모자라다. (${price - run.gold} 더 필요)`);
            return;
          }
          const blocked = w.block?.();
          if (blocked) {
            sfx(this, 'select', 0.4, 0.6);
            tip.setColor(COLORS.red).setText(blocked);
            return;
          }
          const ask = w.confirm?.();
          if (ask && confirmKey !== w.key) {
            confirmKey = w.key;
            sfx(this, 'select', 0.5);
            tip.setColor(COLORS.gold).setText(ask);
            return;
          }
          confirmKey = null;
          run.gold -= price;
          const result = w.buy();
          this.refreshHud();
          sfx(this, 'coins', 0.8); // 짤랑 (오너)
          state.save();
          render(result);
        });
      });
      add(button(this, W / 2, 334, 160, 22, '나간다 (ESC)', () => this.leave(), { size: 11 }));
      this.input.keyboard?.once('keydown-ESC', () => this.leave());
    };
    render();
  }

  /**
   * 대장간 (오너 2026-12-13): 장착한 장비를 골라 강화. attempts번 시도. 단계가 오를수록 성공 확률이 낮아지고 높은 단계는 파괴 위험.
   * 상점 강화권(1회)도 이 화면을 쓴다 (상점 위에 겹쳐 띄움).
   */
  private openForge(attempts: number, onClose: () => void): void {
    const run = state.run!;
    let left = attempts;
    let sel: Item | null = null;
    let msg = '';
    let msgColor: string = COLORS.dim;
    let objs: Phaser.GameObjects.GameObject[] = [];
    let tip: ItemTip | null = null;
    let busy = false;
    let pop = false;
    const draw = () => {
      objs.forEach((o) => o.destroy());
      objs = [];
      tip?.destroy();
      tip = new ItemTip(this);
      this.input.keyboard?.removeAllListeners();
      const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (objs.push(o), o);
      add(this.add.rectangle(W / 2, H / 2, W, H, 0x120d18, 0.97).setInteractive());
      if (this.textures.exists(genKey('scene_forge'))) add(this.add.image(78, 62, genKey('scene_forge')).setDisplaySize(96, 54).setAlpha(0.9));
      add(txt(this, W / 2, 44, '드워프 대장간', 14, COLORS.gold).setOrigin(0.5));
      add(txt(this, W / 2, 62, `"망치질 한 번이면 돼. 운이 나쁘면… 뭐, 쇳덩이가 되는 거고."   남은 강화 ${left}번`, 9, left ? COLORS.text : COLORS.dim).setOrigin(0.5));
      objs.push(
        ...drawEquipDoll(this, 170, 236, run.hero, tip, {
          heroKey: `hero_${heroSpriteKey(run.hero)}`,
          footer: (it) => `${forgeChanceText(it)}\n클릭: 고르기`,
          onSlot: (_s, it) => {
            sel = it;
            msg = '';
            sfx(this, 'select', 0.5);
            draw();
          },
        }),
      );
      const px = 462;
      add(panel(this, px, 200, 270, 236));
      if (!sel || !Object.values(run.hero.equipment).some((x) => x?.uid === sel!.uid)) sel = null;
      if (!Object.keys(run.hero.equipment).length) add(txt(this, px, 150, '강화할 장비가 없다.', 10, COLORS.dim).setOrigin(0.5));
      else if (!sel) add(txt(this, px, 150, '왼쪽 장비창에서 강화할 장비를 고르세요.', 10, COLORS.dim).setOrigin(0.5));
      else {
        const icon = add(itemIcon(this, px, 108, sel, 32));
        if (pop) {
          // 성공: 아이콘이 튀어 오름 (T089)
          icon.setScale(1.45);
          this.tweens.add({ targets: icon, scale: 1, duration: 260, ease: 'Back.Out' });
          pop = false;
        }
        const next = nextForgeStep(sel);
        if (!next) add(txt(this, px, 130, itemDesc(sel), 9).setOrigin(0.5, 0).setWordWrapWidth(250).setAlign('center'));
        else {
          add(txt(this, px, 130, `${rarityTag(sel)} ${itemName(sel)}`, 10, RARITY_INFO[sel.rarity].color).setOrigin(0.5, 0));
          // 강화 전/후 비교 (T089)
          add(txt(this, px, 148, `+${next.to} 성공하면`, 8, COLORS.dim).setOrigin(0.5, 0));
          const diffs = forgePreview(sel);
          const lines = diffs.length ? diffs.map((d) => `${d.label}  ${d.before} → ${d.after}`) : ['(이번 단계는 수치 변화 없음 — 다음 단계에 오름)'];
          add(txt(this, px, 162, lines.join('\n'), 9, COLORS.green).setOrigin(0.5, 0).setWordWrapWidth(250).setAlign('center').setLineSpacing(2));
        }
        add(txt(this, px, 236, forgeChanceText(sel), 9, COLORS.gold).setOrigin(0.5).setWordWrapWidth(250).setAlign('center'));
        const can = left > 0 && !!next;
        const target = sel;
        add(
          button(this, px, 262, 180, 24, can ? '강화한다 (Space)' : left ? '최대 강화' : '강화 기회 없음', () => {
            if (!can || busy) return;
            busy = true;
            left--;
            const res = tryForge(this.rng, target);
            this.forgeHammer(px, 108, res, () => {
              busy = false;
              if (res === 'success') {
                msg = `성공! ${itemName(target)}`;
                msgColor = COLORS.green;
                sfx(this, 'levelup', 0.7);
                this.cameras.main.flash(120, 255, 220, 120);
                pop = true;
              } else if (res === 'destroyed') {
                destroyEquipped(run.hero, target.uid);
                msg = `쨍그랑… ${itemName(target)}이(가) 부서졌다.`;
                msgColor = COLORS.red;
                sfx(this, 'hit', 0.8, 0.6);
                if (settings.screenShake) this.cameras.main.shake(120, 0.002);
                sel = null;
              } else {
                msg = '실패… 장비는 그대로다.';
                msgColor = COLORS.dim;
                sfx(this, 'select', 0.5, 0.7);
              }
              state.save();
              draw();
            });
          }, { size: 10, hotkey: 'SPACE', color: can ? COLORS.gold : COLORS.dim }),
        );
      }
      if (msg) add(txt(this, px, 296, msg, 10, msgColor).setOrigin(0.5).setWordWrapWidth(260).setAlign('center'));
      const close = () => {
        if (busy) return;
        objs.forEach((o) => o.destroy());
        objs = [];
        tip?.destroy();
        state.save();
        onClose();
      };
      add(button(this, W / 2, H - 16, 160, 22, left ? '그만둔다 (ESC)' : '떠난다 (ESC)', close, { size: 11 }));
      this.input.keyboard?.once('keydown-ESC', close);
      objs.forEach((o) => (o as unknown as { setDepth?: (d: number) => void }).setDepth?.(200 + ((o as unknown as { depth?: number }).depth ?? 0)));
    };
    draw();
  }

  /** 강화 연출 (T089): 망치가 내려치고 불티가 튄 뒤 결과. 파괴면 파편이 흩어진다 */
  private forgeHammer(x: number, y: number, res: ForgeResult, done: () => void): void {
    const D = 400;
    const hammer = this.add.image(x + 30, y - 26, 'dungeon', 'weapon_hammer').setScale(2).setAngle(-70).setDepth(D);
    this.tweens.add({
      targets: hammer,
      angle: 10,
      x: x + 16,
      y: y - 10,
      duration: 150,
      ease: 'Quad.In',
      onComplete: () => {
        sfx(this, 'hit', 0.6, res === 'destroyed' ? 0.6 : 1.3);
        if (settings.screenShake) this.cameras.main.shake(80, 0.0015);
        const colors = res === 'destroyed' ? [0x9e9e9e, 0x6d6d6d, 0xff7043] : [0xffd54f, 0xffab40, 0xfff3c4];
        const n = res === 'destroyed' ? 14 : res === 'success' ? 12 : 6;
        for (let i = 0; i < n; i++) {
          const a = res === 'destroyed' ? Math.random() * Math.PI * 2 : Math.PI * (1.05 + Math.random() * 0.9);
          const dist = 14 + Math.random() * (res === 'destroyed' ? 34 : 24);
          const size = res === 'destroyed' ? 3 : 2;
          const p = this.add.rectangle(x + 4, y - 6, size, size, colors[i % colors.length]).setDepth(D + 1);
          this.tweens.add({ targets: p, x: p.x + Math.cos(a) * dist, y: p.y + Math.sin(a) * dist + (res === 'destroyed' ? 18 : 6), alpha: 0, duration: 280 + Math.random() * 160, ease: 'Quad.Out', onComplete: () => p.destroy() });
        }
        this.tweens.add({ targets: hammer, angle: -30, y: y - 20, alpha: 0, delay: 60, duration: 180, onComplete: () => hammer.destroy() });
        this.time.delayedCall(240, done);
      },
    });
  }

  /** 장비 발견 (오너 2026-12-13): 빈 칸이면 바로 장착, 같은 부위가 차 있으면 교체할지 묻고 교체하면 이전 장비는 버린다 */
  private loot(): void {
    const run = state.run!;
    const it = this.item ?? generateItem(this.rng, run.floor, rollRarity(this.rng, this.boss ? 'boss' : this.elite ? 'elite' : 'room'), { exclude: wornIds(run.hero.equipment) });
    const title = this.pendingPick ? '장비 획득!' : this.boss ? '보스의 전리품!' : this.elite ? '정예의 전리품!' : '장비 획득!';
    sfx(this, 'levelup', 0.5);
    if (freeSlotFor(run.hero.equipment, it)) {
      pickUpItem(run.hero, it);
      state.save();
      this.lootView(title, it, null);
      return;
    }
    const eq = run.hero.equipment;
    const twoWeapons = categoryOf(it) === 'weapon1h' && !!eq.weapon1 && !!eq.weapon2;
    this.lootView(title, it, twoWeapons ? 'weapon1' : null);
  }

  /**
   * 장비 획득 화면 (오너 2026-12-14): 획득을 크게 보여 주고(아이콘·효과), 같은 부위가 차 있으면 곧바로
   * 왼쪽 '지금 장비' / 오른쪽 '새 장비'로 아이콘·효과를 나란히 비교하는 교체 창. 교체하면 이전 장비는 버린다.
   * target: 한손 무기 두 칸이 다 찼을 때 비교·교체할 칸
   */
  private lootView(title: string, it: Item, target: EquipSlot | null): void {
    const run = state.run!;
    const eq = run.hero.equipment;
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.input.keyboard?.removeAllListeners();
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);
    const equippedNow = Object.values(eq).some((x) => x?.uid === it.uid);
    const cur = equippedNow ? undefined : target ? eq[target] : currentFor(eq, it);
    const rc = RARITY_INFO[it.rarity];
    const rcHex = `#${rc.hex.toString(16).padStart(6, '0')}`;
    add(this.add.rectangle(W / 2, H / 2 + 18, W, H - 36, 0x0d0a12, 0.92));
    // 크게: 획득 배너
    const banner = add(txt(this, W / 2, 56, title, 20, COLORS.gold).setOrigin(0.5));
    banner.setScale(0.4);
    this.tweens.add({ targets: banner, scale: 1, duration: 260, ease: 'Back.Out' });
    add(this.add.rectangle(W / 2, 74, 220, 2, rc.hex, 0.9));
    const card = (cx: number, label: string, x: Item | undefined, glow: boolean) => {
      add(this.add.rectangle(cx, 178, 250, 176, 0x1c1626).setStrokeStyle(glow ? 2 : 1, x ? RARITY_INFO[x.rarity].hex : 0x3a3346));
      add(txt(this, cx, 100, label, 9, COLORS.dim).setOrigin(0.5));
      if (!x) {
        add(txt(this, cx, 170, '(비어 있음)', 10, COLORS.dim).setOrigin(0.5));
        return;
      }
      const ic = add(itemIcon(this, cx, 128, x, 40));
      if (glow) this.tweens.add({ targets: ic, scale: { from: 0.2, to: 1 }, duration: 300, ease: 'Back.Out' });
      add(txt(this, cx, 156, itemName(x), 11, `#${RARITY_INFO[x.rarity].hex.toString(16).padStart(6, '0')}`).setOrigin(0.5));
      const body = itemDesc(x).split('\n').slice(1);
      const stats = itemStatText(x);
      add(txt(this, cx, 170, [`[${RARITY_INFO[x.rarity].name}] ${CATEGORY_NAME[categoryOf(x)]}`, stats, ...body].filter(Boolean).join('\n'), 8).setOrigin(0.5, 0).setWordWrapWidth(236).setAlign('center'));
    };
    if (equippedNow || !cur) {
      // 빈 칸에 바로 장착: 가운데 크게
      card(W / 2, '빈 칸에 바로 장착했다', it, true);
      add(button(this, W / 2, 292, 160, 24, '계속 (Enter)', () => this.leave(), { size: 11, hotkey: 'ENTER', color: COLORS.gold }));
      return;
    }
    card(180, '지금 장비', cur, false);
    card(460, '새 장비', it, true);
    add(txt(this, W / 2, 178, '→', 22, rcHex).setOrigin(0.5));
    // 세부 능력치 비교 (새 것 − 지금 것)
    const diffs = compareOpts(cur, it);
    const parts = diffs.map((d) => {
      const up = d.diff > 0;
      return `${SUBSTAT_BY_ID[d.id]?.name ?? d.id} ${up ? '▲' : '▼'}${isPct(d.id) ? `${Math.abs(d.diff * 100).toFixed(1).replace(/\.0$/, '')}%` : Math.abs(Math.round(d.diff * 10) / 10)}`;
    });
    const effNote = it.effects.length || cur.effects.length ? `   고유 효과: ${cur.effects.length}개 → ${it.effects.length}개` : '';
    add(txt(this, W / 2, 274, parts.length ? `${parts.join('   ')}${effNote}` : `능력치 차이 없음${effNote}`, 9, COLORS.text).setOrigin(0.5).setWordWrapWidth(600).setAlign('center'));
    const y = 300;
    if (target) {
      const other: EquipSlot = target === 'weapon1' ? 'weapon2' : 'weapon1';
      add(button(this, 110, y, 150, 22, `무기 ${other === 'weapon1' ? 1 : 2}과 비교 (Tab)`, () => this.lootView(title, it, other), { size: 9, hotkey: 'TAB' }));
    }
    add(
      button(this, W / 2 - 90, y, 170, 24, '교체한다 (1)', () => {
        // 더 낮은 등급으로 바꾸면 한 번 더 묻는다 (오너 2026-12-14)
        if (RARITIES.indexOf(it.rarity) < RARITIES.indexOf(cur.rarity) && !this.downgradeOk) {
          this.downgradeOk = true;
          this.input.keyboard?.removeAllListeners();
          const warn = add(this.add.rectangle(W / 2, H / 2 + 10, 380, 96, 0x1a1020, 0.97).setStrokeStyle(2, 0xff8a80).setDepth(50));
          const t = add(txt(this, W / 2, H / 2 - 12, `지금 장비보다 낮은 등급이다.\n[${RARITY_INFO[cur.rarity].name}] → [${RARITY_INFO[it.rarity].name}]  정말 교체할까?`, 10, COLORS.red).setOrigin(0.5).setAlign('center').setDepth(51));
          const yes = add(button(this, W / 2 - 80, H / 2 + 34, 140, 22, '그래도 교체 (1)', () => doSwap(), { size: 10, hotkey: 'ONE' }).setDepth(52));
          const no = add(button(this, W / 2 + 80, H / 2 + 34, 140, 22, '그만둔다 (2)', () => {
            this.downgradeOk = false;
            [warn, t, yes, no].forEach((o) => o.destroy());
            this.lootView(title, it, target);
          }, { size: 10, hotkey: 'TWO' }).setDepth(52));
          return;
        }
        doSwap();
      }, { size: 11, hotkey: 'ONE', color: COLORS.gold }),
    );
    const doSwap = () => {
        this.downgradeOk = false;
        const old = replaceItem(state.legacy, run.hero, it, target ?? undefined);
        state.save();
        sfx(this, 'select', 0.7);
        this.show(title, `${itemName(it)}을(를) 장착했다.${old.length ? `\n이전 ${old.map(itemName).join(', ')}은(는) 버렸다.` : ''}`, null, [{ label: '계속', run: () => this.leave() }], null);
    };
    add(button(this, W / 2 + 90, y, 170, 24, '두고 간다 (2)', () => this.leave(), { size: 11, hotkey: 'TWO' }));
    add(txt(this, W / 2, y + 22, '교체하면 지금 장비는 버린다', 8, COLORS.dim).setOrigin(0.5));
  }

  /**
   * 장비 고르기 (T072 무기·갑옷 거치대): 늘어놓은 장비 카드 중 하나를 고른다.
   * 고른 것은 '장비 획득' 화면(pendingLoot)으로 넘어가 지금 장비와 비교·교체를 묻는다.
   */
  private pickView(title: string, text: string): void {
    const run = state.run!;
    const items = run.pendingChoice ?? [];
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.input.keyboard?.removeAllListeners();
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.objs.push(o), o);
    add(this.add.rectangle(W / 2, H / 2 + 18, W, H - 36, 0x0d0a12, 0.92));
    add(txt(this, W / 2, 56, `${title} — 하나를 고른다`, 16, COLORS.gold).setOrigin(0.5));
    const first = text.split('\n')[0];
    add(txt(this, W / 2, 76, first, 9, COLORS.dim).setOrigin(0.5).setWordWrapWidth(580).setAlign('center'));
    const finish = (picked: Item | null) => {
      run.pendingChoice = undefined;
      if (picked) (run.pendingLoot ??= []).push(picked);
      state.save();
      sfx(this, 'select', 0.7);
      // 결과 문장 중 고르기 안내 줄은 빼고 나머지 보상(영혼 등)은 함께 보여 준다
      const rest = text.split('\n').slice(1).filter((l) => l && !l.includes('중 하나를 고른다'));
      const head = picked ? `[${RARITY_INFO[picked.rarity].name}] ${itemName(picked)}을(를) 챙겼다.` : '아무것도 가져가지 않았다.';
      this.show(title, [head, ...rest].join('\n'), null, [{ label: '계속', run: () => this.leave() }], null);
    };
    const n = items.length;
    const cw = Math.min(196, Math.floor((W - 40) / n) - 10);
    items.forEach((it, i) => {
      const cx = W / 2 + (i - (n - 1) / 2) * (cw + 10);
      const rc = RARITY_INFO[it.rarity];
      add(this.add.rectangle(cx, 178, cw, 176, 0x1c1626).setStrokeStyle(2, rc.hex));
      const ic = add(itemIcon(this, cx, 116, it, 36));
      this.tweens.add({ targets: ic, scale: { from: 0.2, to: 1 }, duration: 260, delay: i * 80, ease: 'Back.Out' });
      add(txt(this, cx, 142, itemName(it), 10, `#${rc.hex.toString(16).padStart(6, '0')}`).setOrigin(0.5).setWordWrapWidth(cw - 8).setAlign('center'));
      const cur = currentFor(run.hero.equipment, it);
      const body = itemDesc(it).split('\n').slice(1);
      add(txt(this, cx, 154, [`[${rc.name}] ${CATEGORY_NAME[categoryOf(it)]}`, itemStatText(it), ...body, cur ? `지금: ${itemName(cur)}` : '빈 칸 — 바로 장착'].filter(Boolean).join('\n'), 8).setOrigin(0.5, 0).setWordWrapWidth(cw - 12).setAlign('center'));
      add(button(this, cx, 280, cw - 16, 24, `고른다 (${i + 1})`, () => finish(it), { size: 10, hotkey: HOTKEYS[i], color: COLORS.gold }));
    });
    add(button(this, W / 2, 312, 220, 22, `아무것도 가져가지 않는다 (${n + 1})`, () => finish(null), { size: 9, hotkey: HOTKEYS[n] }));
  }

  private floorClear(): void {
    const run = state.run!;
    const next = run.floor + 1;
    const toFinal = run.floor >= NORMAL_FLOORS;
    this.show(`${run.floor}층 보스 격파! (${run.floor}/3)`, toFinal
      ? '세 번째 수문장이 쓰러졌다.\n마침내 마왕의 탑이 열린다.\n\n짧고 험한 길 끝에 마왕이 기다린다.'
      : `마왕성 ${run.floor}층의 보스를 쓰러뜨렸다.\n더 깊은 곳으로 내려간다…\n\n(체력은 자동으로 회복되지 않습니다)`, anim(bossForFloor(run.floor).anim), [
      { label: toFinal ? '마왕의 탑으로' : `${next}층으로`, run: () => {
        run.floor = next;
        run.map = mapForFloor(newSeed(), next);
        run.currentNode = null;
        state.save();
        fadeTo(this, 'Map');
      } },
    ]);
  }

  /** 마왕 토벌 → 엔딩 연출 씬 (T047) */
  private ending(): void {
    fadeTo(this, 'Ending', undefined, 800);
  }
}

