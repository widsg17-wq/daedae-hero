import Phaser from 'phaser';
import { bossForFloor } from '../data/enemies';
import { sfx } from '../audio';
import { effectText, itemName, itemStatText, RARITY_INFO, ROOM_DROP_CHANCE, type Item, type Rarity } from '../data/equipment';
const RARITY_NAME = Object.fromEntries(Object.entries(RARITY_INFO).map(([k, v]) => [k, v.name])) as Record<Rarity, string>;
import { generateItem, itemPrice, rollRarity } from '../logic/equipment';
import { itemDesc, itemIcon } from '../ui/itemUi';
import { TRAITS } from '../data/traits';
import { addToBag, addTrait, applyRoomClearHeal, BAG_SIZE, deriveHero, equipItem } from '../logic/lineage';
import { mapForFloor, NORMAL_FLOORS } from '../logic/map';
import { Rng, newSeed } from '../logic/rng';
import { state } from '../state';
import { button, COLORS, fadeTo, H, HOTKEYS, panel, txt, W } from '../ui/ui';
import { drawHud } from '../ui/hud';

type RoomType = 'encounter' | 'event' | 'shop' | 'loot' | 'floorclear' | 'ending';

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
  private next: 'floorclear' | 'ending' | null = null;
  private rng = new Rng(1);
  private objs: Phaser.GameObjects.GameObject[] = [];
  private btnY = 232;

  constructor() {
    super('Room');
  }

  init(data: { type: RoomType; item?: Item; boss?: boolean; next?: 'floorclear' | 'ending' }): void {
    this.kind = data.type;
    this.item = data.item ?? null;
    this.boss = !!data.boss;
    this.next = data.next ?? null;
    this.rng = new Rng(newSeed());
    this.objs = [];
  }

  create(): void {
    this.cameras.main.fadeIn(300);
    this.add.rectangle(W / 2, H / 2, W, H, 0x150f1d);
    for (let x = 0; x < W; x += 32) for (let y = 40; y < H; y += 32) this.add.image(x + 16, y + 16, 'dungeon', 'floor_1').setScale(2).setAlpha(0.12);
    const run = state.run!;
    drawHud(this, run, deriveHero(run.hero, state.legacy));
    if (this.kind === 'encounter') this.encounter();
    else if (this.kind === 'event') this.event();
    else if (this.kind === 'shop') this.shop();
    else if (this.kind === 'loot') this.loot();
    else if (this.kind === 'ending') this.ending();
    else this.floorClear();
  }

  private show(title: string, desc: string, sprite: string | null, options: Option[]): void {
    // 고를 수 있는 선택지가 하나도 없으면 막히지 않게 '떠난다'를 추가
    if (options.length && options.every((o) => o.disabled)) options = [...options, { label: '그냥 떠난다', run: () => this.leave() }];
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.input.keyboard?.removeAllListeners();
    this.objs.push(panel(this, W / 2, 200, 460, 280));
    if (sprite) {
      // 발끝을 제목 위에 고정 (큰 보스 시트도 제목을 가리지 않게)
      const s = this.add.sprite(W / 2, 118, 'dungeon').setOrigin(0.5, 1);
      if (this.anims.exists(sprite)) s.play(sprite);
      else s.setFrame(sprite);
      s.setScale(s.height > 40 ? 1.4 : 2);
      this.objs.push(s);
    }
    this.objs.push(txt(this, W / 2, sprite ? 132 : 90, title, 16, COLORS.gold).setOrigin(0.5));
    const d = txt(this, W / 2, sprite ? 150 : 110, desc, 11).setOrigin(0.5, 0).setWordWrapWidth(420);
    this.objs.push(d);
    // 선택지가 많으면 위로, 설명이 길면 아래로
    const by = Math.max(Math.min(232, 334 - (options.length - 1) * 30), Math.ceil(d.y + d.height + 14));
    this.btnY = by;
    options.forEach((o, i) => {
      this.objs.push(
        button(this, W / 2, by + i * 30, 380, 26, `${i + 1}. ${o.label}`, () => {
          sfx(this, 'select');
          const result = o.run();
          if (typeof result === 'string') this.show(title, result, sprite, [{ label: '지도로 돌아간다', run: () => this.leave() }]);
        }, { size: 11, hotkey: HOTKEYS[i], disabled: o.disabled }),
      );
    });
  }

  private leave(): void {
    const run = state.run!;
    // 비전투 방도 방 클리어로 친다 (전투 후 보상 화면 loot/floorclear는 이미 계산됨)
    if (this.kind === 'encounter' || this.kind === 'event' || this.kind === 'shop') {
      run.roomsCleared++;
      applyRoomClearHeal(run.hero, deriveHero(run.hero, state.legacy));
    }
    state.save();
    // 보스 보상 후에는 층 클리어/엔딩으로
    if (this.kind === 'loot' && this.next) return void fadeTo(this, 'Room', { type: this.next });
    // 비전투 방도 방 클리어당 15% 장비 드랍 (GDD 6.4)
    if ((this.kind === 'encounter' || this.kind === 'event' || this.kind === 'shop') && this.rng.chance(ROOM_DROP_CHANCE)) return void fadeTo(this, 'Room', { type: 'loot' });
    fadeTo(this, 'Map');
  }

  private heal(ratio: number): number {
    const h = state.run!.hero;
    const max = deriveHero(h, state.legacy).maxHp;
    const before = h.hp;
    h.hp = Math.min(max, h.hp + max * ratio);
    return Math.round(h.hp - before);
  }

  private encounter(): void {
    const owned = new Set(state.legacy.traits);
    const bless = TRAITS.filter((t) => t.kind === 'blessing' && !owned.has(t.id));
    const curse = TRAITS.filter((t) => t.kind === 'curse' && !owned.has(t.id));
    const r = this.rng;
    const opts: Option[] = [];
    let title = '떠도는 성직자';
    let desc = '낡은 법의를 입은 노인이 당신 가문의 문장을 알아본다.\n"그 피에 축복을 내려 주지. 대대로 이어질 것이네."';
    let sprite = 'wizzard_m_idle';
    if (bless.length && curse.length && r.chance(0.5)) {
      title = '마녀의 거래';
      sprite = 'wizzard_f_idle';
      const b = r.pick(bless), c = r.pick(curse);
      desc = `"힘을 원하나? 대가는 네 자손들이 치르게 될 거야."\n\n축복 [${b.name}] ${b.desc}\n저주 [${c.name}] ${c.desc}\n(둘 다 대대손손 계승됩니다)`;
      opts.push({ label: `거래한다 (${b.name} + ${c.name})`, run: () => (addTrait(state.legacy, b.id), addTrait(state.legacy, c.id), `가문의 피에 [${b.name}]과(와) [${c.name}]이(가) 새겨졌다.`) });
      opts.push({ label: '거절한다', run: () => '마녀가 혀를 차며 사라졌다.' });
    } else if (bless.length) {
      const picks = r.shuffle([...bless]).slice(0, 2);
      desc += '\n\n(선택한 축복은 대대손손 계승됩니다)';
      for (const b of picks) opts.push({ label: `[${b.name}] ${b.desc}`, run: () => (addTrait(state.legacy, b.id), `가문의 피에 [${b.name}]이(가) 깃들었다.`) });
    } else {
      opts.push({ label: '축복을 청한다 (영혼 +4)', run: () => ((state.run!.soulsThisRun += 4), '노인의 기도가 영혼을 모아 주었다.') });
    }
    this.show(title, desc, sprite, opts);
  }

  private event(): void {
    const r = this.rng;
    const run = state.run!;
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

  /** 상점: 회복약 + 장비 3개 (희귀도 하나 오를 때마다 가격 2배) */
  private shop(): void {
    const run = state.run!;
    const r = this.rng;
    const stock = [0, 1, 2].map(() => generateItem(r, run.floor, rollRarity(r)));
    const sold = new Set<string>();
    const render = (msg = '') => {
      const opts: Option[] = [
        { label: '회복약 (HP 40%) — 금화 15', disabled: run.gold < 15, run: () => ((run.gold -= 15), this.heal(0.4), render(`HP를 회복했다.`)) },
        ...stock.map((it) => {
          const price = itemPrice(it);
          const done = sold.has(it.uid);
          return {
            label: done ? `(판매됨) ${itemName(it)}` : `[${RARITY_NAME[it.rarity]}] ${itemName(it)}  ${itemStatText(it)}${it.effects.length ? ' ✦' : ''} — 금화 ${price}`,
            disabled: done || run.gold < price,
            run: () => {
              run.gold -= price;
              sold.add(it.uid);
              const ok = addToBag(run.hero, it);
              if (!ok) equipItem(run.hero, it);
              render(ok ? `${itemName(it)}을(를) 가방에 넣었다. (지도에서 [인벤토리]로 장착)` : `가방이 가득 차서 바로 장착했다.`);
            },
          };
        }),
        { label: '나간다', run: () => this.leave() },
      ];
      const fx = stock.filter((x) => !sold.has(x.uid) && x.effects.length).map((x) => `✦ ${itemName(x)}: ${x.effects.map((e) => effectText(e)).join(' / ')}`).join('\n');
      this.show('고블린 상점', `"킥킥, 금화만 있으면 뭐든 팔지."  보유 금화: ${run.gold}${msg ? `\n${msg}` : ''}${fx ? `\n${fx}` : ''}`, 'goblin_idle', opts);
      stock.forEach((it, i) => {
        if (sold.has(it.uid)) return;
        const ic = itemIcon(this, W / 2 - 205, this.btnY + (i + 1) * 30, it, 20);
        this.objs.push(ic);
      });
    };
    render();
  }

  /** 장비 발견: 장착 / 가방 / 두고 가기 */
  private loot(): void {
    const run = state.run!;
    const it = this.item ?? generateItem(this.rng, run.floor, rollRarity(this.rng, this.boss));
    const title = this.boss ? '보스의 전리품!' : '장비 발견!';
    const bagN = (run.hero.bag ?? []).length;
    this.show(title, `\n\n\n${itemDesc(it)}`, null, [
      { label: '장착한다 (지금 장비는 가방으로)', run: () => (equipItem(run.hero, it), `${itemName(it)}을(를) 장착했다.`) },
      { label: `가방에 넣는다 (${bagN}/${BAG_SIZE})`, disabled: bagN >= BAG_SIZE, run: () => (addToBag(run.hero, it), `${itemName(it)}을(를) 가방에 넣었다. 지도 화면의 [인벤토리]에서 바꿔 낄 수 있다.`) },
      { label: '두고 간다', run: () => this.leave() },
    ]);
    this.objs.push(itemIcon(this, W / 2, 132, it, 32).setDepth(5));
  }

  private floorClear(): void {
    const run = state.run!;
    const next = run.floor + 1;
    const toFinal = run.floor >= NORMAL_FLOORS;
    this.show(`${run.floor}층 보스 격파! (${run.floor}/3)`, toFinal
      ? '세 번째 수문장이 쓰러졌다.\n마침내 마왕의 탑이 열린다.\n\n짧고 험한 길 끝에 마왕이 기다린다.'
      : `마왕성 ${run.floor}층의 보스를 쓰러뜨렸다.\n더 깊은 곳으로 내려간다…\n\n(체력은 자동으로 회복되지 않습니다)`, `${bossForFloor(run.floor).anim}_idle`, [
      { label: toFinal ? '마왕의 탑으로' : `${next}층으로`, run: () => {
        run.floor = next;
        run.map = mapForFloor(newSeed(), next);
        run.currentNode = null;
        state.save();
        fadeTo(this, 'Map');
      } },
    ]);
  }

  private ending(): void {
    const run = state.run!;
    const L = state.legacy;
    this.show('마왕 토벌!', `${run.hero.name}이(가) 마왕을 쓰러뜨렸다!\n${L.familyName} 가문 ${run.hero.generation}대 만의 숙원이 이루어졌다.\n\n드워프들이 이번엔 빈 수레를 끌고 와서 축하해 주었다.`, `knight_${run.hero.gender ?? 'm'}_idle`, [
      { label: '가문의 연대기에 기록한다', run: () => {
        fadeTo(this, 'Legacy', { cause: '마왕 토벌 후 은퇴', victory: true });
      } },
    ]);
  }
}

