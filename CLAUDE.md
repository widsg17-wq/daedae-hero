# 대대손손 용사 — 자율 개발 규칙

이 저장소는 **Claude가 혼자 개발하는** 게임이다. 오너(준호)는 가끔 플레이해 보고 기획만 고친다.
매 회차는 기억 없이 새로 시작하므로, 아래 절차와 문서가 유일한 연속성이다.

## 🎮 고돗으로 이전 (오너 2026-12-29) — 아래 규칙보다 먼저 읽을 것
- 게임은 이제 **`godot/`(Godot 4.5.1, GDScript)**에서 개발한다. `src/`의 Phaser 버전은 옛 기획 보관용 — 고치지 않는다.
- 주소: 새 버전 `https://widsg17-wq.github.io/daedae-hero/godot/`, 옛 버전은 `/daedae-hero/`.
- 구조: `godot/data/*.json`(스킬·아이템·적·이벤트·밸런스 표) / `scripts/logic`(순수 계산) / `scripts/auto`(DB·상태 G·소리) / `scripts/battle`(전투·이펙트) / `scripts/ui`(화면) / `tests`·`tools/bot.gd`.
- **스킬·가지·장비 효과는 데이터의 `fx` 목록(op)으로 표현**하고 `Calc.compile`이 합쳐 `Battle`이 실행한다. 새 효과는 op를 추가하고 테스트가 그 효과를 실제로 써 보게 한다.
- 스킬 원본은 오너의 스킬 트리 편집기(기획 저장소 `docs/SKILLTREE.md` 주소). 오너가 "스킬 트리 반영해"라고 하면 편집기 → `godot/data/skills.json`. `npm run sync-design`은 옛 버전에만 쓰인다.
- 검증 (커밋 전 모두): `godot --headless --path godot --import` → `godot --headless --path godot -- --test`(실패 0) → 봇 한 판 `-- --bot --fast --god --runs 1`(SCRIPT ERROR 없음) → 화면을 바꿨으면 `xvfb-run godot --path godot --rendering-driver opengl3 -- --bot --god --shots <폴더>`로 찍어 직접 본다. 스킬 구경은 `--give 스킬id,스킬id`.
- 고돗 설치: GitHub 릴리스 4.5.1-stable (웹 내보내기는 `web_nothreads` 템플릿). push하면 Actions가 테스트·내보내기·배포까지 한다.
- 보스 12종·엘리트 17종의 기술은 `godot/data/foes.json`의 조각(steps)이고 `scripts/battle/moves.gd`가 예고와 실행을 맡는다. 구경: `--room boss --boss <id> --floor N`, `--elite <id>`. 임시 그림은 `tools/temp_foe_art.py`.
- 2027-01-03 확장(스킬 114·이름 있는 장비 174·이벤트 112): 새 스킬 형태는 `scripts/battle/craft.gd`, 여러 패시브의 효과 합은 `Battle.psum`. 임시 그림은 `tools/temp_skill_art2.py`·`temp_item_art2.py`(정식 그림이 `sync_art.py`로 들어오면 덮인다). 확장분은 데이터에 `v2` 표시.
- 직업 셋 모두 개발한다(오너 2026-12-31). 직업 정보는 `godot/data/classes.json`, 도적·마법사 스킬 형태는 `scripts/battle/arts.gd`, 임시 그림은 `tools/temp_class_art.py`. 봇·구경은 `--cls rogue|mage`.
- 생성 그림이 새로 올라오면 `python3 godot/tools/sync_art.py`로 `godot/assets`에 가져온다. `src/`·`npm run gen-usage`·`sync-design` 관련 아래 규칙은 옛 버전 이야기다.

## 저장소 두 개
- **코드 (공개)**: `widsg17-wq/daedae-hero` — 이 저장소. 게임 코드·에셋·빌드.
- **기획 (비공개)**: `widsg17-wq/daedae-hero-design` — `GDD.md`(목차·판 구조·지도·적), 분야별 기획 `docs/STORY.md`(스토리·연출) `docs/SKILLTREE.md`(스킬 트리) `docs/HERITAGE.md`(헤리티지·계승) `docs/ITEMS.md`(아이템 라이브러리) `docs/CORE.md`(스탯·계산식 코어) `docs/EVENTS.md`(이벤트·인카운터) `docs/ENEMIES.md`(적·보스), `TASKS.md`(작업 목록), `PROGRESS.md`(회차 기록), `ASSETS.md`(에셋 규칙).
  - 기획 내용(GDD 원문, 작업 목록, 미공개 아이디어)을 **이 공개 저장소에 복사하지 말 것.** 커밋 메시지에도 작업 번호(T0xx)와 짧은 요약만.
  - 기획 저장소는 보통 이 저장소 옆(`../daedae-hero-design`)에 클론한다. 없으면 클론한다.

## 회차 절차
1. 두 저장소를 최신으로 받는다. `../daedae-hero-design/PROGRESS.md` 맨 위 기록과 `TASKS.md`를 읽는다. GDD.md 목차를 보고 해당 작업의 분야 문서(`docs/*.md`)만 읽어도 된다. 기획을 고칠 때도 해당 분야 문서를 고친다.
2. `npm ci` → **`npm run sync-design`**(기획 저장소 `data/*.md` 표 → `src/data/design/*.json`) → `npm test` → `npm run build` 로 현재 상태가 정상인지 확인. sync로 json이 바뀌었으면 오너가 md를 고친 것이니 그대로 커밋한다(`design: md 동기화`). 깨져 있으면 **고치는 것이 첫 작업**.
3. `TASKS.md`에서 `🔥` 항목, 없으면 위에서부터 첫 `[ ]` 항목을 고른다. 한 회차에 1~3개. `(진행 중)` 표시가 붙은 항목은 다른 세션이 작업 중이므로 건너뛴다. 큰 작업을 시작하기 전과 push 직전에 `git fetch`로 다른 세션이 같은 작업을 올렸는지 확인한다.
4. 구현한다. 원칙:
   - 게임 규칙·수치 계산은 `src/logic/`(Phaser 없는 순수 TS)에 두고 `tests/`에 단위 테스트를 추가한다.
   - 데이터(스킬, 적, 아이템, 저주/축복)는 `src/data/`에 표로 둔다.
   - 씬은 `src/scenes/`. 새 씬은 `src/main.ts`에 등록.
   - 사용자 표시 문자열은 한국어.
   - **UI는 서술형이 아니라 간단하게** (오너 2026-12-18): 글로 설명하지 말고 배치·아이콘·색·숫자·바·좌우 비교로 직관적으로 알게. 설명은 마우스를 올렸을 때 뜨는 짧은 툴팁으로만.
5. 검증 (모두 통과해야 커밋):
   - `npm test`
   - `npm run build` (타입 체크 포함)
   - `npm run smoke` — 헤드리스 크롬으로 타이틀→출발→지도→전투→레벨업→클리어→사망→계승→2세대까지 자동 진행. `.smoke/*.png` 스크린샷을 **직접 열어 보고** 화면이 깨지지 않았는지 확인한다. 새 화면을 만들었으면 `tools/smoke.mjs`에 그 화면까지 가는 단계를 추가한다.
6. 커밋·push (main 브랜치). 메시지 예: `T011: 투척 단검·화염구 레벨별 수치 데이터화`. push하면 GitHub Actions가 테스트 후 Pages에 배포한다.
7. 기획 저장소 업데이트 후 push:
   - `TASKS.md`: 끝낸 항목 `[x]` + 커밋 해시. 막힌 항목은 `[!]` + 이유. 새로 발견한 작업 추가.
   - `PROGRESS.md`: **맨 위에** 회차 기록 추가 (날짜, 한 일, 결정한 것, 오너에게 묻고 싶은 것, 다음 할 일). 길게 쓰지 말 것.
   - 코드로 임시 그린 에셋을 새로 만들었으면 `ASSETS.md` 표에 추가.

## 참고 스킬 (`.claude/skills/`)
작업 전에 관련 스킬의 `SKILL.md`를 읽고 따른다 (출처: gamedev-skills/awesome-gamedev-agent-skills, Apache-2.0).
- `phaser-core` — 씬 구조·로더·씬 간 통신. **이 프로젝트는 Phaser 3.90 고정** (Phaser 4 문법 쓰지 말 것)
- `phaser-arcade-physics` — 충돌·이동·투사체
- `game-feel` — 타격감(T019), `game-ui-ux` — HUD·메뉴(T017, T018)
- `roguelike`, `procedural-gen` — 지도·방·드롭 설계, `save-systems` — 세이브(T016)
- `performance-optimization` — 적이 많을 때 프레임 유지
작업에 맞는 스킬이 없으면 같은 출처 저장소(`github.com/gamedev-skills/awesome-gamedev-agent-skills`의 `skills/`)에서 게임에 맞는 것을 골라 내용을 검토한 뒤 `.claude/skills/`에 추가하고 이 목록에 적는다 (웹/공통 스킬만, Godot·Unity 전용은 제외).
스킬 내용과 이 문서가 다르면 **이 문서를 따른다.**

## 데이터 md (오너가 직접 만지는 표)
- 기획 저장소 `data/SKILLS.md`(스킬·스킬 트리), `data/EQUIPMENT.md`(세부 능력치·희귀도·부위 옵션·기본 장비·고유 효과·이름 있는 장비), `data/SOULS.md`(헤리티지 트리), `data/ENEMIES.md`(몬스터·보스·출현표·보스 패턴 수치·난이도), `data/ENCOUNTERS.md`(인카운터·이벤트 목록, 목표 100개)가 **원본**이다.
- 스킬·장비 수치/이름은 md를 고치고 `npm run sync-design` → json 커밋. `src/data/design/*.json`을 손으로 고치지 않는다.
- md에 새 스킬 `구현` 동작, 새 장비 효과 id, 새 몬스터 `행동`(ENEMIES.md)이 생기면 코드에 구현하고 `IMPLEMENTED_BEHAVIORS`(skills.ts) / Battle 효과 처리에 추가한다. 구현 전 스킬은 게임에 나오지 않는다.
- ENCOUNTERS.md의 `예정` 항목은 회차마다 위에서부터 몇 개씩 구현하고 `구현`으로 바꾼다(확률 선택지는 확률 표시, 떠나기 선택지 필수).
- 생성된 json(게임 데이터)은 공개 저장소에 들어가도 된다. GDD 원문·작업 목록은 여전히 복사 금지.

## 판단 규칙
- 오너에게 질문하지 말고, GDD 취지에 맞게 결정한 뒤 `PROGRESS.md`의 "결정한 것"에 적는다. 오너가 정해야 할 큰 문제는 GDD 11절 "오너 결정 대기 목록"에 추가.
- **오너 확인이 필요하면** `PROGRESS.md` 회차 기록에 `🔔 확인 필요` 항목으로 적고, 회차 마지막 답변 첫 줄을 `🔔 확인 필요: …`로 시작한다 (오너 휴대폰 알림에 그대로 표시됨). 확인할 게 없으면 `✅ 확인 필요 없음`.
- GDD의 `[오너]` 항목은 임의로 바꾸지 않는다. `[제안]` 항목은 개선해도 되며 바꾸면 GDD도 고친다.
- 한 회차에서 대규모 리팩터링은 피한다. 필요하면 TASKS에 별도 작업으로 추가.
- 세이브 구조(`src/logic/lineage.ts`의 Legacy/Run)를 바꾸면 `SAVE_VERSION`을 올리고 `src/logic/save.ts`의 `migrate`를 갱신한다.
- 빌드가 깨진 채로 push하지 않는다. 시간이 부족하면 작업을 되돌리고 진행 상황만 기록한다.

## 에셋 규칙
- **CC0(또는 OFL 폰트)만** 사용. 새 에셋을 넣으면 `CREDITS.md`에 출처·라이선스를 적는다.
- 원본 팩은 `assets-src/cc0/`(이미 받아 둔 것: 0x72 던전 타일셋 II, Foozle Lucifer 이펙트/용암/해골왕/강령술사/픽업, Kenney 오디오 5종, 16x16 RPG 아이템). 게임에 쓰는 파일만 `public/assets/`로 복사.
- 더 필요하면 `github.com/series-ai/jam-ready-assets`(팩마다 License.txt 확인, CC0만). 이 저장소는 Git LFS라서 `git clone --depth 1 --filter=blob:none --no-checkout` 후 필요한 경로만 `https://media.githubusercontent.com/media/series-ai/jam-ready-assets/main/<URL 인코딩된 경로>`로 받으면 빠르다. 그 외 사이트는 회차 환경에서 막혀 있을 수 있다.
- 0x72 프레임 좌표는 `assets-src/tile_list_v1.7` → `npm run atlas`로 `public/assets/atlas/dungeon.json` 생성.
- **오너 PC 생성기(RTX 5080 + ComfyUI)**: 새 그림이 필요하면 기획 저장소 `asset_requests.json`에 요청 항목(id, category, size, prompt, use, **what·where·how** — 무엇인지·어디에 어떻게 쓰이는지·보이는 크기를 한국어로 정확히, 오너 규칙)을 추가한다. 생성 결과는 `public/assets/custom/gen/`에 오너가 push하며 Boot가 `gen:<id>` 텍스처로 로드한다. 기존 텍스처를 통째로 대체할 것은 `src/data/genAssets.ts`의 `GEN_REPLACES`에 등록, 그 외는 쓰는 곳에서 `textures.exists('gen:<id>')`로 확인하고 **없으면 기존 에셋으로 폴백**한다. 자세한 규칙은 기획 저장소 `ASSETS.md`.
- **생성 그림은 매 회차 확인하고, 대체할 수 있으면 대체한다** (오너 2026-12-13). 회차 시작 때 `npm run gen-usage`로 코드에서 아직 안 쓰는 생성 그림을 보고, 맞는 자리가 있으면 그 회차에 연결한다(폴백 유지). 바닥 타일(`tile_*`)·용사(`hero_*`)·몬스터(`enemy_*`)·아이콘처럼 기존 그림을 대신하는 것은 우선.
- **생성 그림 검수·재생성은 `asset_requests.json`으로 그림 세션과 주고받는다** (오너 2026-12-13): 붙여 보니 요청과 다르거나 안 읽히는 그림은 그 항목에 `regenerate: true` + `review`(problem·fix·status)를 적어 기획 저장소에 push. 회차 시작 때 `review.status`가 `재생성됨`인 항목은 게임에서 확인하고 `확인`으로 바꾸며 임시 처리 코드를 뺀다. 규칙은 기획 저장소 `ASSETS.md` '생성 그림 검수·재생성'.
- **그림에 영향을 주는 기획 변경은 그림 쪽에 알린다** (오너 2026-12-14): 기획 저장소 `asset_requests.json`의 `notices` 맨 앞에 `{date, by, status:"새 알림", title, detail, affects}`를 넣고 영향받는 항목에 재생성 요청을 단다. 규칙은 `ASSETS.md` '기획 변경 알림'.
- 오너가 넣은 에셋(`public/assets/custom/` 전체, `gen/` 포함)은 수정·삭제하지 말 것.

## 구조 요약
```
src/logic/   순수 로직 (rng, map, stats, skills, lineage, save)  ← 테스트 대상
src/data/    스킬·적·아이템·저주/축복·업그레이드 표
src/scenes/  Boot, Title, Departure, Map, Battle(+BattleUI, LevelUp), Room, Death, Legacy
src/ui/      공용 UI(텍스트·버튼·HUD)
tools/       atlas 빌드, smoke 테스트
```
디버그: 브라우저 콘솔에서 `__dd`(게임 상태), `__game`(Phaser 인스턴스).
