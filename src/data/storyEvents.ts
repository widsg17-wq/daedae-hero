/**
 * 이야기 이벤트·인카운터 (오너 2026-12-12)
 * "물건 발견"보다 사람·존재와의 선택 위주. 스탯 판정·스탯별 결과·전투로 이어지는 선택.
 * 목록·상태는 기획 저장소 data/ENCOUNTERS.md 와 맞춘다.
 * 확정치(check.sure)는 1층 기준 — 층마다 자동으로 커짐(logic/events sureValue).
 * 금화 수치도 1층 기준 — 층마다 커짐.
 */
import { vaultUpTarget, type StoryEvent } from '../logic/events';

import { TRAIT_BY_ID } from './traits';

const hasCurse = (c: { legacy: { traits: string[] } }) => c.legacy.traits.some((t) => TRAIT_BY_ID[t]?.kind === 'curse');
const hasBlessing = (c: { legacy: { traits: string[] } }) => c.legacy.traits.some((t) => TRAIT_BY_ID[t]?.kind === 'blessing');

export const STORY_EVENTS: StoryEvent[] = [
  // ───────── 인카운터: 사람·존재와의 선택 ─────────
  {
    id: 'dying_comrade',
    kind: 'encounter',
    title: '죽어 가는 동료',
    sprite: 'knight_f_idle',
    desc: '다른 가문의 용사가 피를 흘리며 벽에 기대 있다.\n"…부탁이야. 살려 주든지, 끝내 주든지."',
    options: [
      { label: '내 회복약을 나눠 준다', result: { text: '그가 숨을 몰아쉬며 일어섰다. "이 은혜, 우리 가문이 기억하지." 그가 자기 장비를 건넸다.', rewards: [{ t: 'hp', ratio: -0.2 }, { t: 'item', minRarity: 'rare' }, { t: 'chance', p: 0.5, yes: [{ t: 'blessing' }], yesText: '두 가문의 맹세가 피에 새겨졌다.' }] } },
      { label: '응급 처치를 한다', check: { stat: 'int', sure: 22 }, success: { text: '상처를 능숙하게 꿰맸다. 그는 감사의 표시로 비전 하나를 가르쳐 주었다.', rewards: [{ t: 'skillUp' }, { t: 'xp', levels: 0.5 }] }, fail: { text: '손을 쓸 새도 없이 그의 숨이 멎었다…', rewards: [{ t: 'xp', levels: 0.2 }] } },
      { label: '고통을 끝내 준다', result: { text: '조용히 눈을 감겨 주었다. 그의 짐에서 금화가 나왔다.', rewards: [{ t: 'gold', n: 25 }, { t: 'xp', levels: 0.4 }, { t: 'chance', p: 0.35, yes: [{ t: 'curse' }], yesText: '그의 마지막 눈빛이 자꾸 떠오른다…' }] } },
      { label: '못 본 척 지나간다', result: { text: '등 뒤로 신음 소리가 멀어졌다.' } },
    ],
  },
  {
    id: 'hidden_demon',
    kind: 'encounter',
    title: '숨어 있는 악마',
    sprite: 'chort_idle',
    desc: '잔해 뒤에 상처 입은 악마가 웅크리고 있다.\n"살려 줘… 마왕의 보물 창고 위치를 알려 주지."',
    options: [
      { label: '살려 준다', result: { text: '악마가 씩 웃었다.', rewards: [{ t: 'chance', p: 0.7, yes: [{ t: 'gold', n: 45 }, { t: 'skillUp' }], yesText: '약속대로 보물 창고를 알려 주었다! 숨겨진 비급서도 있었다.', no: [{ t: 'curse' }, { t: 'hp', ratio: -0.15 }], noText: '"멍청한 인간!" 악마가 저주를 뱉고 달아났다. (70% 보답 / 30% 배신)' }] } },
      { label: '죽이고 장비를 빼앗는다', result: { text: '악마가 이를 드러냈다. "그럼 같이 죽자!"', battle: { kind: 'elite', elite: 'chort', reward: [{ t: 'item', minRarity: 'epic' }, { t: 'souls', n: 4 }], winText: '악마가 쓰러졌다. 그가 숨겨 둔 악마의 장비를 손에 넣었다.' } } },
      { label: '눈치채지 못하게 지나간다', check: { stat: 'dex', sure: 24 }, success: { text: '발소리 하나 내지 않고 빠져나왔다. 지나가는 길에 악마의 금화 주머니도 슬쩍.', rewards: [{ t: 'gold', n: 20 }] }, fail: { text: '돌멩이를 밟았다! 악마가 덤벼든다.', battle: { kind: 'battle', mobs: ['chort', 'imp'], reward: [{ t: 'gold', n: 20 }], winText: '악마와 그 졸개들을 물리쳤다.' } } },
    ],
  },
  {
    id: 'captive_orc',
    kind: 'encounter',
    title: '사슬에 묶인 오크',
    sprite: 'orc_warrior_idle',
    desc: '탈영한 오크 병사가 벽에 사슬로 묶여 있다.\n"풀어 주면 다음 싸움에서 네 편에 서겠다."',
    minFloor: 1,
    options: [
      { label: '사슬을 끊어 준다', check: { stat: 'str', sure: 22 }, success: { text: '사슬이 단번에 끊어졌다. 오크가 주먹을 맞부딪쳤다. "다음 싸움, 함께다!"', rewards: [{ t: 'buff', id: 'might', battles: 2 }, { t: 'buff', id: 'ward', battles: 2 }] }, fail: { text: '사슬이 꿈쩍도 않는다. 소란에 간수들이 몰려왔다!', battle: { kind: 'battle', mobs: ['orc_warrior', 'masked_orc'], reward: [{ t: 'buff', id: 'might', battles: 2 }], winText: '간수들을 쓰러뜨리고 열쇠로 오크를 풀어 주었다.' } } },
      { label: '정보를 캐낸다', result: { text: '오크가 이 층의 비밀 통로를 털어놓았다. 대가로 금화를 받아 냈다.', rewards: [{ t: 'gold', n: 30 }, { t: 'chance', p: 0.3, yes: [{ t: 'curse' }], yesText: '오크의 원한 서린 눈빛이 등에 꽂힌다.' }] } },
      { label: '처형한다', result: { text: '오크는 마지막까지 으르렁거렸다.', rewards: [{ t: 'xp', levels: 0.6 }] } },
      { label: '그냥 둔다', result: { text: '오크의 욕설이 복도에 메아리쳤다.' } },
    ],
  },
  {
    id: 'wandering_knight',
    kind: 'encounter',
    title: '방랑 기사의 결투',
    sprite: 'knight_m_idle',
    desc: '은빛 갑옷의 기사가 길을 막았다.\n"그대의 가문이 얼마나 강한지 보여 주시오!"',
    options: [
      { label: '결투를 받아들인다', result: { text: '기사가 검을 뽑았다.', battle: { kind: 'elite', elite: 'masked_orc', reward: [{ t: 'item', minRarity: 'rare' }, { t: 'stat', stat: 'top', n: 3 }], winText: '"훌륭하오!" 기사가 무릎을 꿇고 자신의 장비와 검술의 요체를 넘겨주었다.' } } },
      { label: '팔씨름으로 겨룬다', check: { stat: 'str', sure: 26 }, success: { text: '기사의 팔이 탁자에 내리꽂혔다. "졌소!"', rewards: [{ t: 'stat', stat: 'str', n: 3 }, { t: 'gold', n: 20 }] }, fail: { text: '팔이 꺾였다. 욱신거린다…', rewards: [{ t: 'hp', ratio: -0.15 }, { t: 'buff', id: 'weak', battles: 1 }] } },
      { label: '정중히 거절한다', result: { text: '"아쉽군." 기사가 길을 비켜 주었다.' } },
    ],
  },
  {
    id: 'fallen_paladin',
    kind: 'encounter',
    title: '타락한 성기사',
    sprite: 'knight_m_idle',
    desc: '검은 기운에 물든 성기사가 비틀거린다.\n"죽여 줘… 아니, 구해 줘…"',
    options: [
      {
        label: '내 방식대로 맞선다',
        byTopStat: {
          str: { text: '정면으로 부딪친다!', battle: { kind: 'elite', elite: 'masked_orc', reward: [{ t: 'blessing' }, { t: 'item', minRarity: 'rare' }], winText: '쓰러진 성기사의 몸에서 검은 기운이 빠져나갔다. 그의 축복이 당신에게 옮겨 왔다.' } },
          dex: { text: '파고들어 그의 손에서 저주받은 검을 쳐냈다. 정신이 돌아온 성기사가 기도를 올려 주었다.', rewards: [{ t: 'blessing' }, { t: 'buff', id: 'swift', battles: 3 }] },
          int: { text: '저주의 문양을 읽어 내고 봉인을 풀었다. 성기사가 눈물을 흘리며 감사했다.', rewards: [{ t: 'xp', levels: 1 }, { t: 'skillUp' }] },
        },
      },
      { label: '자리를 피한다', result: { text: '뒤에서 고통스러운 울부짖음이 들렸다.' } },
    ],
  },
  {
    id: 'necro_apprentice',
    kind: 'encounter',
    title: '강령술사의 견습생',
    sprite: 'wizzard_m_idle',
    desc: '앳된 견습생이 해골 하나를 일으키려 애쓰고 있다.\n"가, 가르쳐 줄게요! 대신 스승님께는 비밀로…"',
    options: [
      { label: '금지된 술법을 배운다', result: { text: '생명력을 대가로 새로운 힘을 익혔다.', rewards: [{ t: 'hp', ratio: -0.25 }, { t: 'newSkill' }] } },
      { label: '술법서를 빼앗는다', check: { stat: 'int', sure: 25 }, success: { text: '술법서를 단숨에 해독했다.', rewards: [{ t: 'newSkill' }, { t: 'xp', levels: 0.4 }] }, fail: { text: '책을 펼치자 원혼이 쏟아져 나왔다!', battle: { kind: 'battle', mobs: ['skelet', 'tiny_zombie'], reward: [{ t: 'xp', levels: 0.5 }], winText: '원혼들을 잠재웠다. 책은 재가 되었다.' } } },
      { label: '견습생을 쓰러뜨린다', result: { text: '"스, 스승님!" 견습생이 해골들을 불러냈다.', battle: { kind: 'battle', mobs: ['skelet', 'skelet_archer'], reward: [{ t: 'gold', n: 30 }, { t: 'item' }], winText: '견습생의 소지품을 챙겼다.' } } },
      { label: '못 본 척한다', result: { text: '해골이 덜그럭거리며 무너졌다.' } },
    ],
  },
  {
    id: 'mercenaries',
    kind: 'encounter',
    title: '떠돌이 용병단',
    sprite: 'dwarf_m_idle',
    desc: '드워프 용병단이 모닥불 앞에 앉아 있다.\n"금화만 내면 다음 싸움 몇 번은 같이 뛰어 주지."',
    options: [
      { label: '용병을 고용한다', gold: 35, result: { text: '"거래 성립!" 용병들이 도끼를 챙겼다.', rewards: [{ t: 'buff', id: 'might', battles: 3 }, { t: 'buff', id: 'ward', battles: 3 }] } },
      { label: '용병단을 습격한다', result: { text: '"감히!" 용병들이 일어섰다.', battle: { kind: 'battle', mobs: ['dwarf_merc'], reward: [{ t: 'gold', n: 60 }], winText: '용병단의 금고를 털었다.' } } },
      { label: '불가에서 이야기를 나눈다', result: { text: '드워프들이 마왕성의 약점을 들려주었다.', rewards: [{ t: 'xp', levels: 0.4 }, { t: 'hp', ratio: 0.1 }] } },
    ],
  },
  {
    id: 'cursed_ancestor',
    kind: 'encounter',
    title: '저주받은 선조',
    sprite: 'skelet_idle',
    desc: '낡은 가문 문장을 단 해골 기사가 서 있다. 분명 우리 가문의 선조다.\n해골의 눈구멍에서 붉은 빛이 깜빡인다.',
    options: [
      { label: '싸워서 안식을 준다', result: { text: '선조가 검을 들었다.', battle: { kind: 'elite', elite: 'skelet', reward: [{ t: 'blessing' }, { t: 'item', minRarity: 'rare' }], winText: '선조의 뼈가 조용히 무너졌다. "고맙다, 아이야." 선조의 축복과 유품이 남았다.' } } },
      { label: '가문의 이름으로 말을 건다', check: { stat: 'int', sure: 20 }, success: { text: '선조의 눈빛이 부드러워졌다. 그는 생전의 검술을 전해 주고 사라졌다.', rewards: [{ t: 'skillUp' }, { t: 'souls', n: 5 }] }, fail: { text: '선조가 알아보지 못했다! 검이 날아온다.', battle: { kind: 'elite', elite: 'skelet', reward: [{ t: 'blessing' }], winText: '선조가 쓰러지며 마지막으로 당신의 이름을 불렀다.' } } },
      { label: '고개 숙이고 지나간다', result: { text: '뒤통수가 따갑다.', rewards: [{ t: 'chance', p: 0.3, yes: [{ t: 'curse' }], yesText: '선조의 원망이 피에 스며들었다.' }] } },
    ],
  },
  {
    id: 'imp_riddle',
    kind: 'encounter',
    title: '수수께끼 임프',
    sprite: 'imp_idle',
    desc: '임프가 천장에 거꾸로 매달려 킥킥거린다.\n"내 수수께끼를 맞히면 선물! 틀리면 저~주!"',
    options: [
      { label: '수수께끼를 푼다', check: { stat: 'int', sure: 24 }, success: { text: '"쳇, 정답이야." 임프가 마지못해 비밀 기술을 알려 주었다.', rewards: [{ t: 'newSkill' }] }, fail: { text: '"땡~!" 임프가 손가락을 튕겼다.', rewards: [{ t: 'curse' }] } },
      { label: '임프를 붙잡는다', check: { stat: 'dex', sure: 22 }, success: { text: '꼬리를 낚아챘다! 임프가 금화를 토해 냈다.', rewards: [{ t: 'gold', n: 40 }] }, fail: { text: '임프가 친구들을 불렀다!', battle: { kind: 'battle', mobs: ['imp', 'imp_caster'], reward: [{ t: 'gold', n: 25 }], winText: '임프 무리를 쫓아냈다.' } } },
      { label: '무시한다', result: { text: '"재미없어~" 임프가 사라졌다.' } },
    ],
  },
  {
    id: 'wounded_dwarf',
    kind: 'encounter',
    title: '다친 드워프 짐꾼',
    sprite: 'dwarf_f_idle',
    desc: '가문의 시신을 나르던 드워프 짐꾼이 다리를 다쳤다.\n"조, 조금만 도와주시면…"',
    options: [
      { label: '부축해서 데려다준다', result: { text: '드워프가 고마워하며 짐 속 물건 하나를 내밀었다. "우리 일족은 은혜를 잊지 않아요."', rewards: [{ t: 'hp', ratio: -0.1 }, { t: 'item' }, { t: 'souls', n: 3 }] } },
      { label: '짐을 털어 간다', result: { text: '드워프가 울먹였다. 짐에서 쓸 만한 것을 챙겼다.', rewards: [{ t: 'item', minRarity: 'rare' }, { t: 'curse' }] } },
      { label: '부목을 대 준다', check: { stat: 'int', sure: 18 }, success: { text: '깔끔하게 고정했다. 드워프가 용병 친구들에게 소문을 내 주겠단다.', rewards: [{ t: 'buff', id: 'ward', battles: 2 }, { t: 'blessing' }] }, fail: { text: '부목이 어긋났다. 드워프가 절뚝이며 떠났다.', rewards: [] } },
    ],
  },
  {
    id: 'arena_master',
    kind: 'encounter',
    title: '지하 투기장',
    sprite: 'ogre_idle',
    desc: '마왕성 지하에 투기장이 있다. 오거 투기장주가 손짓한다.\n"한 판 뛰어 보겠나? 상금은 두둑하지."',
    minFloor: 1,
    options: [
      { label: '투기장에 선다', result: { text: '관중의 함성이 울렸다!', battle: { kind: 'elite', reward: [{ t: 'gold', n: 80 }, { t: 'stat', stat: 'random', n: 2 }], winText: '관중이 열광했다! 상금과 함께 몸이 단련되었다.' } } },
      { label: '돈을 건다', gold: 20, result: { text: '오거와 해골의 싸움에 돈을 걸었다…', rewards: [{ t: 'chance', p: 0.5, yes: [{ t: 'gold', n: 45 }], yesText: '이겼다! (50%)', noText: '졌다… (50%)' }] } },
      { label: '구경만 한다', result: { text: '싸우는 모습을 보며 배운 것이 있다.', rewards: [{ t: 'xp', levels: 0.25 }] } },
    ],
  },
  {
    id: 'orphan_witch',
    kind: 'encounter',
    title: '어린 마녀',
    sprite: 'wizzard_f_idle',
    desc: '마왕의 시녀로 끌려온 어린 마녀가 떨고 있다.\n"집에 가고 싶어요…"',
    options: [
      { label: '출구까지 호위한다', result: { text: '마녀가 떠나며 작은 부적을 걸어 주었다.', rewards: [{ t: 'hp', ratio: -0.1 }, { t: 'buff', id: 'ward', battles: 3 }, { t: 'chance', p: 0.4, yes: [{ t: 'blessing' }], yesText: '부적에 진짜 축복이 깃들어 있었다!' }] } },
      { label: '마법을 가르쳐 달라고 한다', check: { stat: 'int', sure: 20 }, success: { text: '마녀가 수줍게 주문 하나를 알려 주었다.', rewards: [{ t: 'skillUp' }] }, fail: { text: '무슨 말인지 하나도 모르겠다.', rewards: [{ t: 'xp', levels: 0.2 }] } },
      { label: '마왕에게 넘긴다', result: { text: '현상금을 받았다. 마녀의 울음이 귀에 남는다.', rewards: [{ t: 'gold', n: 60 }, { t: 'curse' }] } },
    ],
  },
  {
    id: 'demon_broker',
    kind: 'encounter',
    title: '피의 중개인',
    sprite: 'big_demon_idle',
    minFloor: 2,
    desc: '거대한 악마가 장부를 펼쳤다.\n"피 한 잔이면 무엇이든 거래하지."',
    options: [
      { label: '피를 판다 (HP 30%)', result: { text: '"좋은 피군."', rewards: [{ t: 'hp', ratio: -0.3 }, { t: 'item', minRarity: 'epic' }] } },
      { label: '영혼을 판다', when: (c) => c.run.soulsThisRun >= 6 * (1 + 0.6 * (c.run.floor - 1)), result: { text: '가문의 영혼 일부를 넘겼다.', rewards: [{ t: 'souls', n: -6 }, { t: 'stat', stat: 'top', n: 4 }] } },
      { label: '저주를 떠넘긴다', when: hasCurse, check: { stat: 'int', sure: 30 }, success: { text: '계약서의 허점을 찔렀다! 악마가 이를 갈며 저주 하나를 가져갔다.', rewards: [{ t: 'removeCurse' }, { t: 'xp', levels: 0.5 }] }, fail: { text: '"어딜 감히!" 악마가 오히려 저주를 얹었다.', rewards: [{ t: 'curse' }] } },
      { label: '거절한다', result: { text: '"다음에 또 보지."' } },
    ],
  },
  {
    id: 'lizard_scout',
    kind: 'encounter',
    title: '도마뱀 척후병',
    sprite: 'lizard_m_idle',
    desc: '도마뱀족 척후병이 화살을 겨눈 채 묻는다.\n"마왕 편이냐, 아니냐?"',
    options: [
      { label: '"마왕을 쓰러뜨리러 왔다"', result: { text: '척후병이 활을 내렸다. "그럼 이걸 가져가라."', rewards: [{ t: 'buff', id: 'swift', battles: 2 }, { t: 'xp', levels: 0.3 }] } },
      { label: '먼저 쏜다', check: { stat: 'dex', sure: 25 }, success: { text: '척후병보다 빨랐다. 그의 장비를 챙겼다.', rewards: [{ t: 'item' }, { t: 'chance', p: 0.25, yes: [{ t: 'curse' }], yesText: '알고 보니 아군이었다… 죄책감이 남는다.' }] }, fail: { text: '빗나갔다! 척후병이 동료를 불렀다.', battle: { kind: 'battle', mobs: ['lizard_scout'], reward: [{ t: 'item' }], winText: '척후대를 물리쳤다.' } } },
      { label: '거짓말로 속인다', check: { stat: 'int', sure: 20 }, success: { text: '"마왕의 밀정이다." 척후병이 겁먹고 보급품을 두고 도망쳤다.', rewards: [{ t: 'gold', n: 25 }, { t: 'hp', ratio: 0.15 }] }, fail: { text: '"거짓말!" 화살이 박혔다.', rewards: [{ t: 'hp', ratio: -0.2 }] } },
    ],
  },
  {
    id: 'angel_prisoner',
    kind: 'encounter',
    title: '사슬에 묶인 천사',
    sprite: 'angel_idle',
    minFloor: 2,
    desc: '날개가 꺾인 천사가 은 사슬에 매달려 있다.\n사슬에서 검은 불꽃이 피어오른다.',
    options: [
      { label: '맨손으로 사슬을 끊는다', check: { stat: 'str', sure: 32 }, success: { text: '손이 타들어 갔지만 사슬이 끊어졌다. 천사가 축복을 내렸다.', rewards: [{ t: 'hp', ratio: -0.15 }, { t: 'blessing' }, { t: 'blessing' }] }, fail: { text: '사슬이 꿈쩍 않는다. 손만 데었다.', rewards: [{ t: 'hp', ratio: -0.3 }] } },
      { label: '감시하던 악마들을 처리한다', result: { text: '사슬을 지키던 악마들이 몰려든다!', battle: { kind: 'elite', elite: 'chort', reward: [{ t: 'blessing' }, { t: 'hp', ratio: 0.5 }], winText: '풀려난 천사가 상처를 치유하고 축복을 내렸다.' } } },
      { label: '깃털을 뽑아 간다', result: { text: '천사의 깃털은 비싸게 팔린다…', rewards: [{ t: 'gold', n: 70 }, { t: 'curse' }] } },
    ],
  },

  // ───────── 이벤트: 장소·상황 (스탯 판정 중심) ─────────
  {
    id: 'collapsing_hall',
    kind: 'event',
    title: '무너지는 회랑',
    sprite: 'skull',
    desc: '발밑이 흔들린다! 천장이 무너지기 시작했다.',
    options: [
      { label: '뛰어서 빠져나간다', check: { stat: 'dex', sure: 22 }, success: { text: '마지막 돌이 떨어지기 직전에 빠져나왔다. 몸이 가볍다.', rewards: [{ t: 'buff', id: 'swift', battles: 2 }, { t: 'xp', levels: 0.3 }] }, fail: { text: '돌에 맞았다!', rewards: [{ t: 'hp', ratio: -0.25 }] } },
      { label: '기둥을 받친다', check: { stat: 'str', sure: 24 }, success: { text: '기둥을 버텨 냈다. 근육이 단단해진 느낌이다.', rewards: [{ t: 'stat', stat: 'str', n: 3 }] }, fail: { text: '깔릴 뻔했다…', rewards: [{ t: 'hp', ratio: -0.3 }] } },
      { label: '마법으로 붙잡는다', check: { stat: 'int', sure: 24 }, success: { text: '돌들이 허공에 멈췄다. 정신이 맑아진다.', rewards: [{ t: 'stat', stat: 'int', n: 3 }] }, fail: { text: '주문이 흩어졌다!', rewards: [{ t: 'hp', ratio: -0.25 }] } },
    ],
  },
  {
    id: 'forbidden_library',
    kind: 'event',
    title: '금서 서고',
    sprite: 'wizzard_m_idle',
    desc: '사슬로 묶인 책들이 속삭인다. 펼치면 무언가를 배울 수도, 잃을 수도 있다.',
    options: [
      { label: '금서를 해독한다', check: { stat: 'int', sure: 26 }, success: { text: '고대의 기술을 익혔다!', rewards: [{ t: 'newSkill' }] }, fail: { text: '글자가 눈으로 파고든다!', rewards: [{ t: 'curse' }, { t: 'xp', levels: 0.3 }] } },
      { label: '아는 기술을 다듬는다', result: { text: '익숙한 기술의 숨겨진 요령을 찾아냈다.', rewards: [{ t: 'skillUp' }, { t: 'hp', ratio: -0.1 }] } },
      { label: '서고를 불태운다', result: { text: '책들이 비명을 지르며 탔다.', rewards: [{ t: 'xp', levels: 0.5 }, { t: 'souls', n: 3 }] } },
    ],
  },
  {
    id: 'training_hall',
    kind: 'event',
    title: '버려진 수련장',
    sprite: 'knight_m_idle',
    desc: '옛 기사단의 수련장이다. 허수아비와 목검, 명상 자리가 남아 있다.',
    options: [
      { label: '목검을 휘두른다 (힘 +2)', result: { text: '땀을 흘렸다.', rewards: [{ t: 'hp', ratio: -0.12 }, { t: 'stat', stat: 'str', n: 2 }] } },
      { label: '장애물을 달린다 (민첩 +2)', result: { text: '숨이 턱까지 찼다.', rewards: [{ t: 'hp', ratio: -0.12 }, { t: 'stat', stat: 'dex', n: 2 }] } },
      { label: '명상한다 (지능 +2)', result: { text: '마음이 고요해졌다.', rewards: [{ t: 'hp', ratio: -0.12 }, { t: 'stat', stat: 'int', n: 2 }] } },
      { label: '허수아비 대신 진짜 상대를 찾는다', result: { text: '수련장 깊은 곳에서 무언가 깨어났다.', battle: { kind: 'battle', mobs: ['skelet', 'zombie'], reward: [{ t: 'stat', stat: 'top', n: 3 }, { t: 'xp', levels: 0.3 }], winText: '실전만 한 수련은 없다.' } } },
    ],
  },
  {
    id: 'blood_pool',
    kind: 'event',
    title: '피의 웅덩이',
    sprite: 'flask_big_red',
    desc: '붉은 웅덩이가 끓어오른다. 마시면 힘을 얻는다지만…',
    options: [
      { label: '마신다', result: { text: '피가 혈관을 타고 끓어오른다!', rewards: [{ t: 'skillUp' }, { t: 'chance', p: 0.4, yes: [{ t: 'curse' }], yesText: '…무언가가 함께 들어왔다. (저주 40%)' }] } },
      { label: '버티며 조금만 마신다', check: { stat: 'str', sure: 25 }, success: { text: '몸이 피를 받아들였다.', rewards: [{ t: 'skillUp' }, { t: 'hp', ratio: 0.2 }] }, fail: { text: '토해 냈다…', rewards: [{ t: 'buff', id: 'weak', battles: 1 }] } },
      { label: '지나간다', result: { text: '웅덩이가 아쉬운 듯 부글거렸다.' } },
    ],
  },
  {
    id: 'prison_riot',
    kind: 'event',
    title: '감옥 폭동',
    sprite: 'orc_shaman_idle',
    desc: '감옥에서 폭동이 일어났다. 죄수들과 간수들이 뒤엉켜 싸우고 있다.',
    options: [
      { label: '죄수들 편에 선다', result: { text: '간수들이 칼을 겨눴다!', battle: { kind: 'battle', mobs: ['orc_warrior', 'orc_shaman'], reward: [{ t: 'blessing' }, { t: 'gold', n: 20 }], winText: '풀려난 죄수들이 가문을 위해 기도해 주었다.' } } },
      { label: '간수들을 돕는다', result: { text: '간수장이 보상금을 건넸다. 죄수들의 저주가 귓가에 맴돈다.', rewards: [{ t: 'gold', n: 50 }, { t: 'chance', p: 0.5, yes: [{ t: 'curse' }], yesText: '죄수들의 원한이 따라붙었다. (50%)' }] } },
      { label: '혼란을 틈타 지나간다', check: { stat: 'dex', sure: 20 }, success: { text: '아무도 눈치채지 못했다. 덤으로 간수의 금고도.', rewards: [{ t: 'gold', n: 35 }] }, fail: { text: '양쪽 모두에게 들켰다!', battle: { kind: 'battle', mobs: ['orc_warrior', 'goblin'], reward: [{ t: 'xp', levels: 0.4 }], winText: '간신히 빠져나왔다.' } } },
    ],
  },
  {
    id: 'mirror_self',
    kind: 'event',
    title: '거울 속의 나',
    sprite: 'knight_f_idle',
    desc: '거울 속의 내가 웃는다. 그리고 거울 밖으로 걸어 나왔다.',
    options: [
      { label: '나 자신과 싸운다', result: { text: '거울 속의 내가 검을 뽑았다.', battle: { kind: 'elite', elite: 'masked_orc', reward: [{ t: 'stat', stat: 'str', n: 2 }, { t: 'stat', stat: 'dex', n: 2 }, { t: 'stat', stat: 'int', n: 2 }], winText: '거울 속의 나를 이겼다. 모든 능력이 한 단계 올랐다.' } } },
      { label: '대화를 나눈다', byTopStat: {
        str: { text: '"너는 힘만 믿는구나." 거울 속의 내가 약점을 알려 주었다.', rewards: [{ t: 'stat', stat: 'dex', n: 3 }] },
        dex: { text: '"너는 늘 도망치지." 거울 속의 내가 버티는 법을 알려 주었다.', rewards: [{ t: 'stat', stat: 'str', n: 3 }] },
        int: { text: '"생각이 너무 많아." 거울 속의 내가 웃으며 사라졌다.', rewards: [{ t: 'xp', levels: 1 }] },
      } },
      { label: '거울을 깬다', result: { text: '산산조각 났다. 7년의 불운이라던가…', rewards: [{ t: 'curse' }, { t: 'souls', n: 4 }] } },
    ],
  },
  {
    id: 'war_shrine',
    kind: 'event',
    title: '전쟁 신의 제단',
    sprite: 'skull',
    desc: '피 묻은 무기들이 바쳐진 제단. 전쟁의 신이 제물을 원한다.',
    options: [
      { label: '피를 바친다 (HP 15%)', result: { text: '전쟁 신의 가호가 내렸다.', rewards: [{ t: 'hp', ratio: -0.15 }, { t: 'buff', id: 'might', battles: 3 }] } },
      { label: '힘을 증명한다', check: { stat: 'str', sure: 28 }, success: { text: '제단의 거대한 도끼를 들어 올렸다! 신이 흡족해한다.', rewards: [{ t: 'stat', stat: 'str', n: 4 }, { t: 'buff', id: 'might', battles: 2 }] }, fail: { text: '도끼가 너무 무겁다. 신이 비웃는다.', rewards: [{ t: 'buff', id: 'weak', battles: 2 }] } },
      { label: '제단을 모독한다', result: { text: '제단의 수호자들이 깨어났다!', battle: { kind: 'elite', reward: [{ t: 'item', minRarity: 'epic', category: 'weapon2h' }], winText: '제단에 바쳐진 무기를 손에 넣었다.' } } },
    ],
  },
  {
    id: 'poison_gas',
    kind: 'event',
    title: '독안개 복도',
    sprite: 'skull',
    desc: '초록 안개가 복도를 메웠다. 숨을 쉬면 위험하다.',
    options: [
      { label: '해독 주문을 건다', check: { stat: 'int', sure: 22 }, success: { text: '안개가 걷혔다. 안개에 갇힌 모험가의 유품을 찾았다.', rewards: [{ t: 'item' }, { t: 'xp', levels: 0.3 }] }, fail: { text: '주문이 늦었다. 콜록…', rewards: [{ t: 'hp', ratio: -0.2 }, { t: 'buff', id: 'frail', battles: 1 }] } },
      { label: '숨을 참고 달린다', check: { stat: 'dex', sure: 22 }, success: { text: '단숨에 통과했다!', rewards: [{ t: 'buff', id: 'swift', battles: 1 }] }, fail: { text: '중간에 숨이 찼다…', rewards: [{ t: 'hp', ratio: -0.25 }] } },
      { label: '돌아서 간다', result: { text: '먼 길을 돌았다. 지친다.', rewards: [{ t: 'buff', id: 'weak', battles: 1 }] } },
    ],
  },
  {
    id: 'dragon_whelp',
    kind: 'event',
    title: '잠든 새끼 용',
    sprite: 'big_zombie_idle',
    minFloor: 2,
    desc: '새끼 용이 보물 더미 위에서 잠들어 있다. 숨소리에 불씨가 튄다.',
    options: [
      { label: '보물을 훔친다', check: { stat: 'dex', sure: 30 }, success: { text: '용이 깨기 전에 보물을 챙겼다!', rewards: [{ t: 'item', minRarity: 'epic' }, { t: 'gold', n: 40 }] }, fail: { text: '용이 눈을 떴다!', battle: { kind: 'elite', elite: 'big_zombie', reward: [{ t: 'item', minRarity: 'epic' }], winText: '새끼 용을 쫓아내고 보물을 차지했다.' } } },
      { label: '용을 길들인다', check: { stat: 'int', sure: 32 }, success: { text: '용이 머리를 비볐다. 용의 축복이 깃들었다.', rewards: [{ t: 'blessing' }, { t: 'buff', id: 'might', battles: 2 }] }, fail: { text: '용이 불을 뿜었다!', rewards: [{ t: 'hp', ratio: -0.3 }] } },
      { label: '조용히 물러난다', result: { text: '현명한 선택이다.' } },
    ],
  },
  {
    id: 'gamblers_table',
    kind: 'event',
    title: '해골들의 도박판',
    sprite: 'skelet_idle',
    desc: '해골 셋이 주사위를 굴리고 있다. "한 판 끼겠나? 판돈은 금화… 아니면 피."',
    options: [
      { label: '금화를 건다', gold: 20, result: { text: '주사위가 구른다…', rewards: [{ t: 'chance', p: 0.45, yes: [{ t: 'gold', n: 55 }], yesText: '대박! (45%)', noText: '꽝! (55%)' }] } },
      { label: '속임수를 쓴다', check: { stat: 'dex', sure: 24 }, success: { text: '해골들은 끝까지 눈치채지 못했다.', rewards: [{ t: 'gold', n: 60 }] }, fail: { text: '"사기꾼이다!" 해골들이 일어섰다.', battle: { kind: 'battle', mobs: ['skelet', 'skelet_archer'], reward: [{ t: 'gold', n: 30 }], winText: '판돈을 몽땅 챙겼다.' } } },
      { label: '확률을 계산한다', check: { stat: 'int', sure: 24 }, success: { text: '확률대로 이겼다.', rewards: [{ t: 'gold', n: 45 }, { t: 'xp', levels: 0.2 }] }, fail: { text: '계산이 틀렸다.', rewards: [{ t: 'gold', n: -15 }] } },
      { label: '구경만 한다', result: { text: '해골들이 투덜거렸다.' } },
    ],
  },
  // ───────── T072 (2026-12-13) ─────────
  {
    id: 'gambler_goblin',
    kind: 'encounter',
    title: '도박꾼 고블린',
    sprite: 'goblin_idle',
    desc: '고블린 하나가 컵 세 개를 엎어 놓고 손짓한다.\n"자자, 공이 어디 있게? 맞히면 두 배! 키킥."',
    options: [
      { label: '금화를 건다 (40% 두 배 / 60% 잃음)', gold: 30, result: { text: '고블린이 컵을 빙글빙글 섞는다…', rewards: [{ t: 'chance', p: 0.4, yes: [{ t: 'gold', n: 60 }], yesText: '맞혔다! 고블린이 이를 갈며 금화를 내준다. (40%)', noText: '빈 컵이다. "키킥, 또 하실?" (60%)' }] } },
      { label: '손놀림을 간파한다', check: { stat: 'dex', sure: 24 }, success: { text: '공이 고블린 소매 속에 있었다! 들킨 고블린이 판돈을 두고 달아났다.', rewards: [{ t: 'gold', n: 40 }] }, fail: { text: '"감히 날 의심해?" 고블린이 휘파람을 불자 패거리가 몰려왔다.', battle: { kind: 'battle', mobs: ['goblin', 'imp'], reward: [{ t: 'gold', n: 25 }], winText: '패거리를 쫓아내고 판돈을 챙겼다.' } } },
      { label: '그냥 지나간다', result: { text: '"쳇, 겁쟁이!" 등 뒤로 고블린의 야유가 들렸다.' } },
    ],
  },
  {
    id: 'twin_doors',
    kind: 'event',
    title: '두 개의 문',
    sprite: 'doors_leaf_closed',
    desc: '복도 끝에 문이 두 개 있다.\n왼쪽 문 너머로 무거운 숨소리가, 오른쪽 문 틈으로 따뜻한 빛이 새어 나온다.',
    options: [
      { label: '왼쪽 문 (정예 전투)', result: { text: '문을 열자 거대한 그림자가 일어섰다!', battle: { kind: 'elite', elite: 'ogre', reward: [{ t: 'item', minRarity: 'rare' }, { t: 'gold', n: 30 }], winText: '괴물이 지키던 보물을 손에 넣었다.' } } },
      { label: '오른쪽 문 (회복)', result: { text: '작은 기도실이다. 촛불 앞에서 잠시 쉬었다.', rewards: [{ t: 'hp', ratio: 0.35 }] } },
      { label: '둘 다 열지 않는다', result: { text: '왠지 불길해서 돌아섰다.' } },
    ],
  },
  {
    id: 'bard',
    kind: 'encounter',
    title: '음유시인',
    sprite: 'elf_m_idle',
    desc: '류트를 멘 음유시인이 모닥불 옆에 앉아 있다.\n"그 문장… 대대로 마왕에 맞선 가문이군요. 한 곡 들어 보시겠소?"',
    options: [
      { label: '가문의 노래를 청한다 (세대가 많을수록 영혼↑)', gold: 10, result: { text: '선조들의 이름이 노래로 이어졌다. 가슴속 무언가가 뜨거워진다.', rewards: [{ t: 'souls', n: 2, perGen: 2 }, { t: 'buff', id: 'might', battles: 1 }] } },
      { label: '내 무용담을 들려준다', byTopStat: {
        str: { text: '마왕의 졸개들을 때려눕힌 이야기에 음유시인이 박수를 쳤다.', rewards: [{ t: 'xp', levels: 0.4 }, { t: 'buff', id: 'might', battles: 2 }] },
        dex: { text: '함정을 뛰어넘은 이야기에 음유시인이 숨을 죽였다.', rewards: [{ t: 'xp', levels: 0.4 }, { t: 'buff', id: 'swift', battles: 2 }] },
        int: { text: '고대 문자를 풀어낸 이야기에 음유시인이 받아 적었다. 그 대가로 옛 노래 속 비법을 알려 주었다.', rewards: [{ t: 'xp', levels: 0.3 }, { t: 'skillUp' }] },
      } },
      { label: '인사만 하고 떠난다', result: { text: '"가문의 영광이 함께하길." 등 뒤로 류트 소리가 이어졌다.' } },
    ],
  },
  {
    id: 'trapped_hall',
    kind: 'event',
    title: '함정 복도',
    sprite: 'floor_spikes_anim_f3',
    desc: '바닥 곳곳에 가시 구멍이 뚫린 좁은 복도.\n건너편 바닥에 쓰러진 모험가의 짐 꾸러미가 보인다.',
    options: [
      { label: '함정을 피해 건넌다', check: { stat: 'dex', sure: 22 }, success: { text: '가시가 솟기 직전에 몸을 날렸다. 모험가의 짐을 챙겼다.', rewards: [{ t: 'item' }, { t: 'gold', n: 20 }] }, fail: { text: '가시가 다리를 꿰뚫었다!', rewards: [{ t: 'hp', ratio: -0.25 }, { t: 'gold', n: 20 }] } },
      { label: '장치를 해제한다', check: { stat: 'int', sure: 26 }, success: { text: '톱니 하나를 빼내자 가시가 멈췄다. 천천히 짐을 뒤졌다.', rewards: [{ t: 'item' }, { t: 'xp', levels: 0.3 }] }, fail: { text: '잘못 건드렸다! 가시가 한꺼번에 솟았다.', rewards: [{ t: 'hp', ratio: -0.2 }] } },
      { label: '돌아간다', result: { text: '목숨이 더 소중하다.' } },
    ],
  },
  {
    id: 'holy_spring',
    kind: 'event',
    title: '성수 웅덩이',
    sprite: 'wall_fountain_basin_blue_anim_f0',
    desc: '무너진 예배당 바닥에 맑은 물이 고여 있다.\n물빛이 희미하게 빛나고, 가까이 가자 피가 서늘해진다.',
    options: [
      { label: '몸을 담가 저주를 씻는다 (저주 단계 −1)', when: hasCurse, result: { text: '차가운 물이 핏속의 무언가를 끌어냈다. 검은 김이 피어올랐다.', rewards: [{ t: 'easeCurse' }] } },
      { label: '물을 떠 마신다', result: { text: '목을 타고 내려간 물이 상처를 아물게 했다.', rewards: [{ t: 'hp', ratio: 0.3 }] } },
      { label: '물병에 담아 간다', result: { text: '성수를 조금 담았다. 다음 싸움에서 몸을 지켜 줄 것이다.', rewards: [{ t: 'buff', id: 'ward', battles: 2 }] } },
      { label: '그냥 지나간다', result: { text: '물소리가 등 뒤로 멀어졌다.' } },
    ],
  },
  {
    id: 'bone_pile',
    kind: 'event',
    title: '뼈 무덤',
    sprite: 'skull',
    desc: '앞서 쓰러진 모험가들의 뼈가 산처럼 쌓여 있다.\n뼈 사이로 녹슬지 않은 금속이 언뜻 반짝인다.',
    options: [
      {
        label: '뼈 더미를 뒤진다 (장비 25% / 해골 습격 35% / 꽝 40%)',
        roll: [
          { p: 0.25, text: '갈비뼈 사이에서 멀쩡한 장비를 끄집어냈다!', rewards: [{ t: 'item' }] },
          { p: 0.35, text: '뼈들이 덜그럭거리며 일어섰다!', battle: { kind: 'battle', mobs: ['skelet', 'skelet_archer'], reward: [{ t: 'item' }, { t: 'xp', levels: 0.3 }], winText: '해골들을 다시 잠재우고 그들이 지키던 장비를 챙겼다.' } },
        ],
        result: { text: '녹슨 쇠붙이뿐이었다. 손만 더러워졌다.', rewards: [{ t: 'gold', n: 5 }] },
      },
      { label: '뼈에 묵념한다', result: { text: '이름 모를 모험가들의 안식을 빌었다. 마음이 차분해진다.', rewards: [{ t: 'souls', n: 2 }] } },
      { label: '건드리지 않는다', result: { text: '죽은 자는 죽은 자에게 맡긴다.' } },
    ],
  },
  {
    id: 'shrine_str',
    kind: 'event',
    title: '거인의 사당',
    sprite: 'column',
    desc: '이끼 낀 거대한 돌기둥에 주먹 자국이 남아 있다.\n옛 거인을 모시던 사당이다.',
    options: [
      { label: '기도한다 (75% 힘 +3 / 25% 신벌)', result: { text: '무릎을 꿇고 눈을 감았다…', rewards: [{ t: 'chance', p: 0.75, yes: [{ t: 'stat', stat: 'str', n: 3 }], yesText: '돌기둥이 울리며 팔에 거인의 힘이 깃들었다. (75%)', no: [{ t: 'hp', ratio: -0.2 }], noText: '"나약한 자여!" 돌기둥이 무너지며 몸을 덮쳤다. (25%)' }] } },
      { label: '제물을 바친다 (힘 +3 확정)', gold: 30, result: { text: '금화가 제단 위에서 녹아내리듯 사라졌다. 힘이 스며든다.', rewards: [{ t: 'stat', stat: 'str', n: 3 }] } },
      { label: '지나간다', result: { text: '사당의 기운이 조용히 가라앉았다.' } },
    ],
  },
  {
    id: 'shrine_dex',
    kind: 'event',
    title: '바람의 사당',
    sprite: 'wall_fountain_mid_blue_anim_f0',
    desc: '깃털 장식이 달린 작은 제단 위로 바람이 맴돈다.\n발걸음이 저절로 가벼워진다.',
    options: [
      { label: '기도한다 (75% 민첩 +3 / 25% 신벌)', result: { text: '무릎을 꿇고 눈을 감았다…', rewards: [{ t: 'chance', p: 0.75, yes: [{ t: 'stat', stat: 'dex', n: 3 }], yesText: '바람이 발끝을 감쌌다. 몸이 깃털처럼 가볍다. (75%)', no: [{ t: 'hp', ratio: -0.15 }, { t: 'buff', id: 'weak', battles: 1 }], noText: '돌풍이 몰아쳐 벽에 내동댕이쳐졌다. (25%)' }] } },
      { label: '제물을 바친다 (민첩 +3 확정)', gold: 30, result: { text: '금화가 제단 위에서 녹아내리듯 사라졌다. 힘이 스며든다.', rewards: [{ t: 'stat', stat: 'dex', n: 3 }] } },
      { label: '지나간다', result: { text: '사당의 기운이 조용히 가라앉았다.' } },
    ],
  },
  {
    id: 'shrine_int',
    kind: 'event',
    title: '별의 사당',
    sprite: 'flask_big_blue',
    desc: '천장의 구멍으로 별빛이 쏟아지는 둥근 방.\n바닥에 별자리 문양이 새겨져 있다.',
    options: [
      { label: '기도한다 (75% 지능 +3 / 25% 신벌)', result: { text: '무릎을 꿇고 눈을 감았다…', rewards: [{ t: 'chance', p: 0.75, yes: [{ t: 'stat', stat: 'int', n: 3 }], yesText: '별자리가 머릿속에 새겨졌다. 생각이 맑아진다. (75%)', no: [{ t: 'hp', ratio: -0.15 }, { t: 'buff', id: 'weak', battles: 1 }], noText: '별빛이 눈을 멀게 했다. 머리가 지끈거린다. (25%)' }] } },
      { label: '제물을 바친다 (지능 +3 확정)', gold: 30, result: { text: '금화가 제단 위에서 녹아내리듯 사라졌다. 힘이 스며든다.', rewards: [{ t: 'stat', stat: 'int', n: 3 }] } },
      { label: '지나간다', result: { text: '사당의 기운이 조용히 가라앉았다.' } },
    ],
  },
  // ───────── T072 (2026-12-14 낮) ─────────
  {
    id: 'dwarf_peddler',
    kind: 'encounter',
    title: '떠돌이 드워프 행상',
    sprite: 'dwarf_m_idle',
    desc: '등에 모루를 짊어진 드워프가 길을 막는다.\n"{family} 가문이라… 집에 묵혀 둔 가보가 있겠지? 이 몸이 손봐 주지. 물론 공짜는 아니고."',
    when: (c) => !!vaultUpTarget(c.legacy),
    options: [
      { label: '가보를 맡긴다 (가보함 장비 강화 +1, 실패 없음)', gold: 40, result: { text: '드워프가 망치를 몇 번 내리치더니 껄껄 웃었다. "집에 가면 볼 수 있을 게다."', rewards: [{ t: 'vaultUp' }] } },
      { label: '값을 깎는다', check: { stat: 'int', sure: 26 }, success: { text: '"허, 말솜씨 하고는!" 드워프가 투덜대며 공짜로 손봐 주었다.', rewards: [{ t: 'vaultUp' }] }, fail: { text: '"흥정은 안 해!" 드워프가 짐을 꾸려 떠나 버렸다.' } },
      { label: '필요 없다', result: { text: '"아쉬우면 다음에 또 보자고." 드워프가 터벅터벅 사라졌다.' } },
    ],
  },
  {
    id: 'cursed_mirror',
    kind: 'event',
    title: '저주받은 거울',
    sprite: 'wall_fountain_mid_red_anim_f0',
    desc: '금박 테두리의 커다란 거울. 비친 내 모습이 먼저 웃는다.\n"네 핏속의 축복 하나만 다오. 대신 그 무엇보다 강한 무기를 주마."',
    when: hasBlessing,
    options: [
      { label: '거래한다 (축복 하나 → 저주, 에픽 이상 장비)', result: { text: '거울 속 손이 가슴을 뚫고 들어왔다 나갔다. 손에는 빛나는 장비가 쥐여 있다.', rewards: [{ t: 'flipBlessing' }, { t: 'item', minRarity: 'epic' }] } },
      { label: '거울을 깬다 (영혼 / 30% 저주)', result: { text: '거울이 산산조각 났다. 조각마다 비명이 새어 나온다.', rewards: [{ t: 'souls', n: 3 }, { t: 'chance', p: 0.3, yes: [{ t: 'curse' }], yesText: '파편 하나가 피에 박혔다… (30%)', noText: '비명이 잦아들었다. (70%)' }] } },
      { label: '천으로 덮고 지나간다', result: { text: '거울 속 웃음소리가 천 너머로 잦아들었다.' } },
    ],
  },
  {
    id: 'library',
    kind: 'event',
    title: '금서 서고',
    sprite: 'flask_big_yellow',
    desc: '쇠사슬로 묶인 책들이 빼곡한 서고.\n펼친 책장마다 글자가 꿈틀거리며 읽는 이를 시험한다.',
    options: [
      { label: '금서를 읽는다 (실패: 저주)', check: { stat: 'int', sure: 26 }, success: { text: '꿈틀대던 글자가 얌전히 머릿속에 자리 잡았다. 기술이 한층 깊어졌다.', rewards: [{ t: 'skillUp' }, { t: 'xp', levels: 0.2 }] }, fail: { text: '글자가 눈을 타고 핏속으로 기어 들어왔다!', rewards: [{ t: 'curse' }] } },
      { label: '평범한 책만 골라 읽는다', result: { text: '옛 모험가의 일지를 읽었다. 쓸 만한 요령이 적혀 있다.', rewards: [{ t: 'xp', levels: 0.3 }] } },
      { label: '서고를 나간다', result: { text: '등 뒤에서 책장 넘어가는 소리가 들렸다.' } },
    ],
  },
  {
    id: 'anvil',
    kind: 'event',
    title: '녹슨 모루',
    sprite: 'crate',
    desc: '버려진 대장간 한가운데 녹슨 모루가 있다.\n화덕에는 아직 불씨가 남아 있다.',
    options: [
      { label: '숯을 사서 두드린다 (착용 장비 하나 옵션 다시 굴림)', gold: 25, result: { text: '불꽃이 튀고, 장비가 새로 벼려졌다.', rewards: [{ t: 'reforge' }] } },
      { label: '불씨로 직접 두드린다 (실패: 화상)', check: { stat: 'str', sure: 24 }, success: { text: '팔 힘으로 밀어붙였다. 장비가 새로 벼려졌다.', rewards: [{ t: 'reforge' }] }, fail: { text: '망치가 미끄러져 불씨가 튀었다!', rewards: [{ t: 'hp', ratio: -0.15 }] } },
      { label: '지나간다', result: { text: '모루 위로 먼지가 내려앉았다.' } },
    ],
  },
  {
    id: 'cursed_gold',
    kind: 'event',
    title: '저주받은 금화 더미',
    sprite: 'chest_full_open_anim_f0',
    desc: '무너진 금고에서 금화가 산처럼 쏟아져 나와 있다.\n금화마다 붉은 해골 문양이 찍혀 있다.',
    options: [
      { label: '몽땅 쓸어 담는다 (금화 대량 · 저주 확정)', result: { text: '주머니가 터질 듯 무거워졌다. 그리고 등 뒤가 서늘해졌다.', rewards: [{ t: 'gold', n: 90 }, { t: 'curse' }] } },
      { label: '한 줌만 집는다 (50% 저주)', result: { text: '조심스럽게 한 줌만 쥐었다…', rewards: [{ t: 'gold', n: 25 }, { t: 'chance', p: 0.5, yes: [{ t: 'curse' }], yesText: '손바닥에 해골 문양이 번졌다. (50%)', noText: '아무 일도 일어나지 않았다. (50%)' }] } },
      { label: '손대지 않는다', result: { text: '탐욕은 가문을 망친다. 선조의 말씀이다.' } },
    ],
  },
];
