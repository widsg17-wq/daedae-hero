// 스모크 테스트: 빌드된 게임을 헤드리스 크롬으로 열어 핵심 흐름을 자동 진행하고 스크린샷을 남긴다.
// 사용: npm run build && npm run smoke   (스크린샷: .smoke/*.png)
// 실패 조건: 페이지 JS 에러, 예상 씬에 도달하지 못함.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const PORT = 4173 + Math.floor(Math.random() * 500);
const OUT = '.smoke';
fs.mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { stdio: 'ignore', detached: true });
const killServer = () => {
  try {
    process.kill(-server.pid);
  } catch {
    /* 이미 종료 */
  }
};
process.on('exit', killServer);
for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/`);
    if (r.ok) break;
  } catch {
    /* 서버 준비 중 */
  }
  await new Promise((r) => setTimeout(r, 250));
}

const errors = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.setDefaultNavigationTimeout(120000);
page.setDefaultTimeout(120000);
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !/manifest\.json|404|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text());
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const active = () => page.evaluate(() => window.__game.scene.getScenes(true).map((s) => s.scene.key));
const shot = async (name) => page.screenshot({ path: `${OUT}/${name}.png` });
const key = async (k, hold = 0) => {
  await page.keyboard.down(k);
  await sleep(hold || 60);
  await page.keyboard.up(k);
};
/** 레벨업 화면 끝까지 진행: 스탯 3포인트 → 스킬 → (교체/추가 업그레이드 화면이 뜨면 1) */
// 레벨업 창이 떠 있을 때만 키를 누름 — 닫힌 뒤 바로 뜬 전리품 화면이 키를 받아 넘어가던 간헐 실패(T086)
const finishLevelUp = async (statKey = 'Digit1', skillKey = 'Digit1') => {
  const lvUp = async () => (await active()).includes('LevelUp');
  for (let i = 0; i < 3; i++) {
    if (!(await lvUp())) return;
    await key(statKey);
    await sleep(120);
  }
  if (!(await lvUp())) return;
  await key(skillKey);
  await sleep(250);
  for (let i = 0; i < 3 && (await lvUp()); i++) {
    await key('Digit1');
    await sleep(250);
  }
};
const expectScene = async (k, timeout = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if ((await active()).includes(k)) return;
    await sleep(150);
  }
  throw new Error(`scene ${k} not reached; active=${await active()}`);
};

let ok = true;
try {
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await expectScene('Title', 10000);
  await sleep(600);
  await shot('01-title');

  // 새로 시작하기 → 세이브 파일 선택 → 빈 1번 칸
  await key('Digit1');
  await expectScene('SaveSlots');
  await sleep(400);
  await shot('01b-slots-new');
  await key('Digit1');
  // 출발 준비 (오너 2026-12-13): 새 출발 전엔 항상 장비창 + 가보함
  await expectScene('Vault');
  await sleep(500);
  await shot('01c-prepare');
  await key('Enter');
  await expectScene('Departure');
  await sleep(1800);
  await shot('02-departure');
  await key('Space');
  await expectScene('Starter');
  await sleep(500);
  await shot('03a-starter');
  await key('Digit1');
  await expectScene('Map');
  await sleep(600);
  await shot('03-map');
  // 스킬 트리 화면
  await key('KeyK');
  await expectScene('Skills');
  await sleep(400);
  await shot('03b-skills');
  await key('Escape');
  await expectScene('Map');
  await sleep(400);
  // 지도 일시정지 메뉴 (T017)
  await key('Escape');
  await expectScene('Pause');
  await sleep(200);
  await key('Escape');
  await sleep(300);
  if ((await active()).includes('Pause') || (await page.evaluate(() => window.__game.scene.isPaused('Map')))) throw new Error('map should resume after pause menu');
  // 인벤토리 화면
  await key('KeyI');
  await expectScene('Inventory');
  await sleep(400);
  await shot('03c-inventory');
  await key('Escape');
  await expectScene('Map');
  await sleep(300);
  // 몬스터 도감 (T085): 처치 기록이 있는 몹은 그림·이름, 없는 몹은 그림자
  await page.evaluate(() => {
    const L = window.__dd.legacy;
    L.kills = { ...(L.kills ?? {}), skelet: 12, imp: 3, goblin: 1, orc_shaman: 2, boss_1: 1 };
  });
  await key('KeyB');
  await expectScene('Bestiary');
  await sleep(400);
  await page.mouse.move(...(await page.evaluate(() => {
    const c = window.__game.canvas.getBoundingClientRect();
    return [c.left + (22 + 22) * (c.width / 640), c.top + (56 + 27) * (c.height / 360)];
  })));
  await sleep(200);
  await shot('03d-bestiary');
  await key('Escape');
  await expectScene('Map');
  await sleep(400);

  // HUD 버프 줄 확인용 (T018): 이벤트 버프 2개
  await page.evaluate(() => (window.__dd.run.hero.buffs = [{ id: 'might', battles: 2 }, { id: 'frail', battles: 1 }]));
  await key('Digit1');
  await expectScene('Battle');
  await sleep(800);
  await key('KeyD', 1200);
  await key('KeyS', 800);
  await sleep(4000);
  await shot('04-battle');
  // 전투 중 스킬 트리 (일시정지)
  await key('Tab');
  await expectScene('Skills');
  await sleep(300);
  await shot('04b-battle-skilltree');
  const pausedInTree = await page.evaluate(() => window.__game.scene.getScene('Battle').paused);
  if (!pausedInTree) throw new Error('battle should pause while skill tree is open');
  await key('Escape');
  await sleep(300);
  if (await page.evaluate(() => window.__game.scene.getScene('Battle').paused)) throw new Error('battle should resume after closing skill tree');

  // 일시정지 메뉴 (T017): ESC → 볼륨 변경 → ESC로 계속
  await key('Escape');
  await expectScene('Pause');
  await sleep(300);
  const pst = await page.evaluate(() => ({ sys: window.__game.scene.isPaused('Battle'), t: window.__game.scene.getScene('Battle').timeLeft, v: window.__settings.bgmVolume }));
  if (!pst.sys) throw new Error('battle scene should be paused under pause menu');
  await key('Digit2');
  await sleep(500);
  await shot('04c-pause');
  const pst2 = await page.evaluate(() => ({ t: window.__game.scene.getScene('Battle').timeLeft, v: window.__settings.bgmVolume }));
  if (pst2.t !== pst.t) throw new Error('battle timer ran while paused');
  if (pst2.v === pst.v) throw new Error('pause menu volume change failed');
  await key('Escape');
  await sleep(300);
  if ((await active()).includes('Pause') || (await page.evaluate(() => window.__game.scene.isPaused('Battle') || window.__game.scene.getScene('Battle').paused))) throw new Error('battle should resume after pause menu');

  // 레벨업 강제
  await page.evaluate(() => (window.__game.scene.getScene('Battle').pendingLevels = 1));
  await expectScene('LevelUp');
  await sleep(300);
  await shot('05-levelup-stat');
  await key('Digit2');
  await sleep(150);
  await key('Digit2');
  await sleep(150);
  await shot('05b-levelup-stat-partial');
  await key('Digit3');
  await sleep(300);
  await shot('06-levelup-skill');
  await key('Digit1');
  await sleep(300);
  for (let i = 0; i < 3 && (await active()).includes('LevelUp'); i++) {
    await key('Digit1');
    await sleep(250);
  }
  // 레벨업 뒤 2초 카운트다운 (오너 2026-12-14)
  await sleep(400);
  await shot('06b-countdown');
  await sleep(2000);
  const paused = await page.evaluate(() => window.__game.scene.getScene('Battle').paused);
  if (paused) throw new Error('battle still paused after level up');

  // 방 클리어 강제 → 지도 복귀
  await page.evaluate(() => (window.__game.scene.getScene('Battle').timeLeft = 0.01));
  await sleep(600);
  await shot('07-cleared');
  const t0 = Date.now();
  while (Date.now() - t0 < 6000) {
    const a = await active();
    if (a.includes('Map') || a.includes('Room')) break;
    if (a.includes('LevelUp')) await finishLevelUp();
    await sleep(200);
  }
  const after = await active();
  if (after.includes('Room')) {
    await shot('08-room');
    await page.evaluate(() => { window.__dd.run.pendingLoot = []; window.__game.scene.getScene('Room').leave(); });
  }
  await expectScene('Map');
  await sleep(500);
  await shot('08-map2');

  // 다음 방 → 전투에서 사망 강제
  await key('Digit1');
  await sleep(1500);
  const a2 = await active();
  if (a2.includes('Room')) {
    await shot('09-room');
    // 이야기 이벤트는 선택에 따라 전투로 이어질 수 있음 → 지도까지 진행
    for (let i = 0; i < 6; i++) {
      const act = await active();
      if (act.includes('Map')) break;
      if (act.includes('Battle')) await page.evaluate(() => { const b = window.__game.scene.getScene('Battle'); b.cleared = true; b.finish(); });
      else if (act.includes('LevelUp')) await finishLevelUp('Digit3', 'Digit2');
      else await page.evaluate(() => {
        // 마지막 활성 선택지(보통 '떠난다'류)를 누름
        const room = window.__game.scene.getScene('Room');
        const btns = room.objs.filter((o) => o.list && o.input && o.input.enabled);
        btns[btns.length - 1]?.emit('pointerup');
      });
      await sleep(500);
    }
    await expectScene('Map');
    await sleep(500);
    await key('Digit1');
    await sleep(1500);
  }
  if ((await active()).includes('Battle')) {
    // 두 번째 전투에서도 레벨업이 정상 동작하는지 (씬 재사용 시 리스너 중복 회귀 테스트)
    await page.evaluate(() => (window.__game.scene.getScene('Battle').pendingLevels = 1));
    await expectScene('LevelUp');
    await finishLevelUp('Digit3', 'Digit2');
    await sleep(2400); // 레벨업 뒤 카운트다운 2초
    const st = await page.evaluate(() => ({ p: window.__game.scene.getScene('Battle').paused, n: window.__game.scene.getScene('Battle').pendingLevels }));
    if (st.p || st.n !== 0) throw new Error('second battle level-up broken: ' + JSON.stringify(st));
    // 일시정지 메뉴에서 여정 포기 → 사망 처리 (T017)
    await key('Escape');
    await expectScene('Pause');
    await key('Digit5');
    await sleep(300);
    await shot('09b-pause-giveup');
    await key('Digit1');
  } else {
    // 전투가 아니면 직접 사망 장면으로
    await page.evaluate(() => window.__game.scene.getScenes(true)[0].scene.start('Death', { cause: '테스트' }));
  }
  await expectScene('Death', 5000);
  await sleep(2600);
  await shot('10-death-cart');
  await sleep(3500);
  await expectScene('Legacy', 6000);
  await sleep(500);
  await shot('11-legacy-heirloom');
  await key('Digit1'); // 유품은 가보함에 저장됨 (확인/계속)
  await sleep(300);
  // 영혼 트리: 영혼을 주고 루트 노드 → 자식 노드 찍기
  await page.evaluate(() => { window.__dd.legacy.souls = 200; window.__game.scene.getScene('Legacy').renderUpgrades(); });
  await sleep(200);
  await page.evaluate(() => {
    const sc = window.__game.scene.getScene('Legacy');
    const click = (name) => sc.objs.find((o) => o.list && o.list[1]?.text?.startsWith(name))?.emit('pointerup');
    click('가문의 기억');
    sc.time.delayedCall(50, () => {
      const sc2 = window.__game.scene.getScene('Legacy');
      sc2.objs.find((o) => o.list && o.list[1]?.text?.startsWith('가문 금고'))?.emit('pointerup');
    });
  });
  await sleep(400);
  await shot('13-legacy-upgrades');
  const ups = await page.evaluate(() => window.__dd.legacy.upgrades);
  if (!ups.memory || !ups.coffer) throw new Error('soul tree purchase failed: ' + JSON.stringify(ups));
  // 비전 고르기 (오너 2026-12-13): 보존할 스킬을 후보 중에서 고르는 화면
  await page.evaluate(() => {
    window.__dd.legacy.carry = {};
    const sc = window.__game.scene.getScene('Legacy');
    sc.departing = true;
    sc.deadRun = null;
    sc.chooseSkill([{ id: 'slash', lv: 3, augments: [{ type: 'cdOnCast', seconds: 0.5 }] }, { id: 'dagger', lv: 2, augments: [] }]);
  });
  await sleep(300);
  await shot('13a-legacy-skill-choice');
  await key('Digit1');
  await sleep(2200);
  const ls = await page.evaluate(() => window.__dd.run?.hero.legacySkill);
  if (!ls || ls.id !== 'slash' || ls.lv !== 3 || ls.awakened) throw new Error('비전 스킬 보존 실패: ' + JSON.stringify(ls));
  // 새 출발 전 출발 준비(장비창 + 가보함)
  await expectScene('Vault');
  {
    await shot('13b-vault-after-death');
    await key('Enter');
  }
  await expectScene('Departure');
  await sleep(1500);
  await shot('14-gen2-departure');
  // 장비 획득 화면 (보스 전리품) + 상점
  // 2세대는 시작 스킬 전이라 지도로 나가면 Starter가 뜬다 → 키 입력을 가로챔(T086). 이 구간은 다른 씬을 모두 멈추고 연다
  await page.evaluate(() => ((g, k, d) => { g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key)); g.scene.start(k, d); })(window.__game, 'Room', { type: 'loot', boss: true }));
  await expectScene('Room');
  await sleep(500);
  await shot('16-loot-boss');
  await key('Digit2');
  await sleep(300);
  // 같은 부위 장비 획득 → 교체할지 묻고, 교체하면 이전 장비는 버림 (오너 2026-12-13)
  const swapOld = await page.evaluate(() => {
    const eq = window.__dd.run.hero.equipment;
    // 빈 칸이 남아 있으면 교체 대신 자동 장착되므로(한손 무기 + 빈 무기 2칸) 그런 경우는 고르지 않는다
    const slot = ['helmet', 'chest', 'legs', 'gloves', 'boots', 'ring', 'necklace', 'weapon1'].find((k) => eq[k] && (k !== 'weapon1' || eq.weapon2));
    if (!slot) return null;
    const old = eq[slot];
    const it = { uid: 'smoke-swap', base: old.base, rarity: 'epic', floor: 1, opts: { atk: 3 }, effects: [] };
    ((g, k, d) => { g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key)); g.scene.start(k, d); })(window.__game, 'Room', { type: 'loot', item: it });
    return old.uid;
  });
  if (swapOld) {
    await expectScene('Room');
    await sleep(500);
    await shot('16b-loot-swap');
    await key('Digit1');
    await sleep(300);
    // 낮은 등급이면 한 번 더 묻는다 (오너 2026-12-14)
    if (!(await page.evaluate(() => Object.values(window.__dd.run.hero.equipment).some((x) => x.uid === 'smoke-swap')))) {
      await shot('16b2-loot-downgrade-confirm');
      await key('Digit1');
      await sleep(300);
    }
    const sw = await page.evaluate((u) => { const h = window.__dd.run.hero; const all = [...Object.values(h.equipment), ...(h.bag ?? [])].map((x) => x.uid); return { hasNew: all.includes('smoke-swap'), hasOld: all.includes(u) }; }, swapOld);
    if (!sw.hasNew || sw.hasOld) throw new Error('교체 실패: ' + JSON.stringify(sw));
  }
  await page.evaluate(() => { window.__dd.run.gold = 500; ((g, k, d) => { g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key)); g.scene.start(k, d); })(window.__game, 'Room', { type: 'shop' }); });
  await sleep(600);
  await shot('17-shop');
  // 아이콘 격자: 마우스 올리면 설명, 클릭하면 구매
  const goldBefore = await page.evaluate(() => window.__dd.run.gold);
  await page.evaluate(() => {
    const room = window.__game.scene.getScene('Room');
    const slots = room.objs.filter((o) => o.type === 'Rectangle' && o.input && o.width === 44);
    slots[2]?.emit('pointerover');
  });
  await sleep(200);
  await shot('17b-shop-hover');
  await page.evaluate(() => {
    const room = window.__game.scene.getScene('Room');
    const slots = room.objs.filter((o) => o.type === 'Rectangle' && o.input && o.width === 44);
    slots[2]?.emit('pointerup');
  });
  await sleep(300);
  // 같은 부위가 차 있으면 한 번 더 눌러야 교체 (오너 2026-12-13)
  if ((await page.evaluate(() => window.__dd.run.gold)) === goldBefore) {
    await shot('17b2-shop-confirm');
    await page.evaluate(() => {
      const room = window.__game.scene.getScene('Room');
      const slots = room.objs.filter((o) => o.type === 'Rectangle' && o.input && o.width === 44);
      slots[2]?.emit('pointerup');
    });
    await sleep(300);
  }
  await shot('17c-shop-bought');
  // 대장간 (오너 2026-12-13): 장착 장비를 골라 강화 3번
  await page.evaluate(() => {
    const h = window.__dd.run.hero;
    // 강화 전/후 비교가 보이게 수치가 큰 투구를 씌움 (T089)
    h.equipment.helmet = { uid: 'smoke-forge', base: 'leather_cap', rarity: 'epic', floor: 3, opts: { def: 8, hp: 40 }, effects: [{ id: 'opening', value: 0.1 }] };
    ((g, k, d) => { g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key)); g.scene.start(k, d); })(window.__game, 'Room', { type: 'forge' });
  });
  await expectScene('Room');
  await sleep(500);
  await page.evaluate(() => {
    const room = window.__game.scene.getScene('Room');
    room.children.list.find((o) => o.type === 'Rectangle' && o.input && o.width === 34 && o.input.cursor)?.emit('pointerup');
  });
  await sleep(200);
  await shot('17d-forge-select');
  const plusBefore = await page.evaluate(() => Object.values(window.__dd.run.hero.equipment).map((x) => x.plus ?? 0).reduce((a, b) => a + b, 0));
  // 첫 망치질은 느리게 돌려 연출을 찍음 (T089)
  await page.evaluate(() => { const r = window.__game.scene.getScene('Room'); r.tweens.timeScale = 0.12; r.time.timeScale = 0.12; });
  for (let i = 0; i < 3; i++) {
    await key('Space');
    if (i === 0) {
      await sleep(1350);
      await shot('17d2-forge-hammer');
      await page.evaluate(() => { const r = window.__game.scene.getScene('Room'); r.tweens.timeScale = 1; r.time.timeScale = 1; });
    }
    await sleep(800);
  }
  await shot('17e-forge-done');
  const forgeState = await page.evaluate(() => ({ items: Object.values(window.__dd.run.hero.equipment).map((x) => x.plus ?? 0) }));
  console.log('forge', JSON.stringify(forgeState), 'before', plusBefore);
  await key('Escape');
  await sleep(600);
  const goldAfter = await page.evaluate(() => window.__dd.run.gold);
  if (!(goldAfter < goldBefore)) throw new Error('shop purchase failed');
  await sleep(300);
  await page.evaluate(() => window.__game.scene.getScenes(true)[0].scene.start('Inventory'));
  await expectScene('Inventory');
  await sleep(400);
  await page.evaluate(() => {
    const inv = window.__game.scene.getScene('Inventory');
    const cells = inv.objs.filter((o) => o.type === 'Rectangle' && o.input && o.width === 34);
    cells.forEach((c) => c.emit('pointerover'));
  });
  await sleep(200);
  await shot('18-inventory-items');
  // 고유 효과 아이콘이 붙은 설명 (생성 그림 icon_effect_*)
  await page.evaluate(() => {
    const h = window.__dd.run.hero;
    const src = Object.values(h.equipment).find(Boolean);
    window.__smokeRing = h.equipment.ring;
    h.equipment.ring = { ...src, uid: 'smoke-ring', base: src.base, rarity: 'legendary', effects: [{ id: 'haste', value: 0.1 }, { id: 'barrier', value: 10 }, { id: 'counter', family: 'str', value: 20 }] };
    window.__game.scene.getScene('Inventory').scene.restart();
  });
  await sleep(400);
  await page.evaluate(() => {
    const inv = window.__game.scene.getScene('Inventory');
    const cells = inv.objs.filter((o) => o.type === 'Rectangle' && o.input && o.width === 34);
    cells[7]?.emit('pointerover');
  });
  await sleep(200);
  await shot('18b-inventory-effects');
  await page.evaluate(() => {
    const h = window.__dd.run.hero;
    h.equipment.ring = window.__smokeRing;
    if (!h.equipment.ring) delete h.equipment.ring;
  });
  // 설정 화면
  await page.evaluate(() => window.__game.scene.getScenes(true)[0].scene.start('Settings'));
  await expectScene('Settings');
  await sleep(400);
  await shot('15-settings');
  const gen = await page.evaluate(() => window.__dd.legacy.generation);
  const heir = await page.evaluate(() => window.__dd.run.hero.heirloomEquipped);
  if (gen !== 2) throw new Error('generation should be 2, got ' + gen);
  console.log('generation 2 heirloom:', heir);

  // 가보함 (오너): 보관 가보가 있으면 출발 전에 꺼내 들고 간다
  await page.evaluate(() => {
    const L = window.__dd.legacy;
    const r = window.__dd.run;
    const it = { uid: '', base: 'dagger', rarity: 'rare', floor: 1, opts: { atk: 2 }, effects: [] }; // 처음엔 장비 없음 (오너 2026-12-13)
    it.uid = 'smoke-vault-1';
    L.vault.length = 0; // 사망 때 저장된 유품이 앞에 있으면 첫 칸이 그것이 됨
    L.vault.push(it);
    r.vaultChecked = false;
    window.__game.scene.getScenes(true)[0].scene.start('Departure');
  });
  await expectScene('Vault');
  await sleep(400);
  await shot('21-vault');
  await page.evaluate(() => {
    const v = window.__game.scene.getScene('Vault');
    v.objs.find((o) => o.getData?.('stash') === 'smoke-vault-1')?.emit('pointerup');
  });
  await sleep(300);
  await shot('22-vault-taken');
  const carried = await page.evaluate(() => window.__dd.run.hero.heirlooms ?? []);
  if (!carried.includes('smoke-vault-1')) throw new Error('vault item should be carried: ' + JSON.stringify(carried));
  await key('Enter');
  await expectScene('Departure');
  await sleep(1200);
  await shot('23-departure-traits');

  // 저주·축복 표시줄 + 강화/제거 이벤트 + 확률 인카운터
  await page.evaluate(() => {
    const L = window.__dd.legacy;
    for (const t of ['dragon_blood', 'lucky_hand', 'frail', 'demon_mark']) if (!L.traits.includes(t)) L.traits.push(t);
    L.traitLv = { ...(L.traitLv ?? {}), dragon_blood: 2 };
    window.__dd.run.gold = 300;
    window.__game.scene.getScenes(true)[0].scene.start('Room', { type: 'event' });
  });
  await expectScene('Room');
  await sleep(400);
  for (let i = 0; i < 4; i++) {
    await page.evaluate((i) => {
      const room = window.__game.scene.getScene('Room');
      room.traitEvents()[i]();
    }, i);
    await sleep(250);
    await shot(`24-trait-event-${i}`);
  }
  await key('Digit1');
  await sleep(300);
  await shot('25-trait-event-result');
  // 마우스 올리면 효과
  await page.evaluate(() => {
    const room = window.__game.scene.getScene('Room');
    const badge = room.children.list.find((o) => o.input && o.depth === 2000);
    badge?.emit('pointerover');
  });
  await sleep(200);
  await shot('26-trait-tooltip');

  // 새 몬스터·원거리형 확인
  await page.evaluate(() => {
    const g = window.__game;
    g.scene.getScenes(true).forEach((sc) => g.scene.stop(sc.scene.key));
    localStorage.setItem('daedae-hero/settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('daedae-hero/settings') || '{}') }));
    window.__dd.run.floor = 2;
    g.scene.start('Battle', { type: 'battle' });
  });
  await expectScene('Battle');
  await sleep(6000);
  await shot('33-new-monsters');
  await page.evaluate(() => { window.__dd.run.floor = 1; });

  // 사냥 전투 (오너 2026-12-12): 이벤트 전투는 정해진 몹만, 시간 제한 없이, 다 잡으면 끝
  await page.evaluate(() => {
    const g = window.__game;
    g.scene.getScenes(true).forEach((sc) => g.scene.stop(sc.scene.key));
    g.scene.start('Battle', { type: 'battle', event: { kind: 'battle', mobs: ['skelet'], count: 3, reward: [] } });
  });
  await expectScene('Battle');
  await sleep(2500);
  const hunt = await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    const alive = b.enemies.getChildren().filter((e) => e.active && e.hp > 0);
    return { hunt: b.hunt, n: alive.length, kinds: [...new Set(alive.map((e) => e.def?.id ?? e.texture?.key))], t: b.timeLeft };
  });
  console.log('hunt battle', JSON.stringify(hunt));
  if (!hunt.hunt || hunt.n > 3) throw new Error('사냥 전투 몹 수 이상: ' + JSON.stringify(hunt));
  await shot('34-hunt-battle');
  await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    b.timeLeft = -100; // 시간은 무시돼야 함
    b.enemies.getChildren().forEach((e) => { if (e.active) b.killEnemy(e); });
  });
  await sleep(1500);
  const huntCleared = await page.evaluate(() => window.__game.scene.getScene('Battle').cleared || !window.__game.scene.isActive('Battle'));
  if (!huntCleared) throw new Error('사냥 전투: 몹을 다 잡았는데 끝나지 않음');

  // 몬스터 행동 (T076): 돌진·분열·도둑
  const huntWith = async (mobs, count) => {
    await page.evaluate(({ mobs, count }) => {
      const g = window.__game;
      g.scene.getScenes(true).forEach((sc) => g.scene.stop(sc.scene.key));
      g.scene.start('Battle', { type: 'battle', event: { kind: 'battle', mobs, count, reward: [] } });
    }, { mobs, count });
    await expectScene('Battle');
    // 몹이 다 나올 때까지 대기 (등장이 늦으면 스킬에 먼저 죽어 단계가 가끔 실패 — T084)
    // 나오는 즉시 체력을 키워 시작 스킬에 먼저 죽지 않게 (2세대 강한 시작 스킬로 1마리가 죽어 간헐 실패)
    await page.waitForFunction((n) => {
      const b = window.__game.scene.getScene('Battle');
      b.run.hero.hp = 99999;
      const alive = b.enemies.getChildren().filter((e) => e.active && e.hp > 0);
      alive.forEach((e) => { if (e.maxHp < 99999) e.hp = e.maxHp = 99999; });
      return alive.length >= n;
    }, { timeout: 5000, polling: 20 }, count);
    // 스킬로 금방 죽지 않게 체력을 크게, 용사도 안 죽게
    await page.evaluate(() => {
      const b = window.__game.scene.getScene('Battle');
      b.run.hero.hp = 99999;
      b.enemies.getChildren().forEach((e) => { e.hp = e.maxHp = 99999; });
    });
  };
  const heroHp0 = await page.evaluate(() => window.__dd.run.hero.hp); // 행동 확인용 무적 체력은 끝나면 되돌림
  await huntWith(['pumpkin_dude'], 2);
  // 사거리 안에 두고 쿨다운을 비워 바로 돌진하게 (멀리서 나오면 6초 안에 못 다가오는 경우가 있었음 — T084)
  await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    b.enemies.getChildren().filter((e) => e.active && e.chg).forEach((e, i) => {
      e.setPosition(b.player.x + (i ? -1 : 1) * Math.min(40, e.def.charge.range * 0.6), b.player.y);
      e.chg.cd = 0;
    });
  });
  let sawWindup = false, sawDash = false;
  for (let i = 0; i < 100 && !(sawWindup && sawDash); i++) {
    const ph = await page.evaluate(() => window.__game.scene.getScene('Battle').enemies.getChildren().map((e) => e.chg?.phase));
    if (ph.includes('windup') && !sawWindup) { sawWindup = true; await shot('35-charge-windup'); }
    if (ph.includes('dash')) sawDash = true;
    await sleep(100);
  }
  console.log('charge', { sawWindup, sawDash });
  if (!sawWindup || !sawDash) throw new Error('돌진형: 예고/돌진이 일어나지 않음');

  await huntWith(['slug'], 1);
  const kids = await page.evaluate(async () => {
    const b = window.__game.scene.getScene('Battle');
    const s = b.enemies.getChildren().find((e) => e.active && e.def.id === 'slug');
    s.hp = 1;
    b.hurtEnemy(s, 5, null);
    await new Promise((r) => setTimeout(r, 300));
    return b.enemies.getChildren().filter((e) => e.active && e.hp > 0).map((e) => e.def.id);
  });
  console.log('split', kids);
  if (kids.filter((k) => k === 'tiny_slug').length !== 3) throw new Error('분열형: 새끼가 3마리가 아님 ' + kids);
  await shot('36-split');
  const notCleared = await page.evaluate(() => !window.__game.scene.getScene('Battle').cleared);
  if (!notCleared) throw new Error('분열형: 새끼가 남았는데 사냥이 끝남');

  await huntWith(['goblin'], 1);
  const thief = await page.evaluate(async () => {
    const b = window.__game.scene.getScene('Battle');
    b.run.gold = 100;
    const gob = b.enemies.getChildren().find((e) => e.active && e.def.id === 'goblin');
    b.invuln = 0;
    b.onTouch(gob);
    const after = b.run.gold;
    const stolen = gob.stolen;
    await new Promise((r) => setTimeout(r, 500));
    gob.hp = 1;
    b.hurtEnemy(gob, 5, null);
    for (let i = 0; i < 30 && (b.pickups.length || !b.cleared); i++) await new Promise((r) => setTimeout(r, 100));
    return { after, stolen, back: b.run.gold };
  });
  console.log('thief', JSON.stringify(thief));
  if (!(thief.stolen > 0 && thief.after === 100 - thief.stolen && thief.back >= thief.after + thief.stolen)) throw new Error('도둑형 이상: ' + JSON.stringify(thief));
  await shot('37-thief');

  // 타격감 (T019): 데미지 숫자·찌그러짐·히트스톱이 끝나면 원래대로
  await huntWith(['skelet'], 4);
  const feel = await page.evaluate(async () => {
    const b = window.__game.scene.getScene('Battle');
    const mobs = b.enemies.getChildren().filter((e) => e.active && e.hp > 0);
    mobs.forEach((e, i) => { e.setPosition(b.player.x - 45 + i * 30, b.player.y - 30); e.setVelocity(0, 0); });
    const keep = b.rng.chance;
    b.rng.chance = () => true; // 치명타
    for (const e of mobs.slice(0, 3)) b.hurtEnemy(e, 1234, { x: 1, y: 0 });
    b.rng.chance = keep;
    const last = mobs[3];
    last.isElite = true;
    last.hp = 1;
    b.hurtEnemy(last, 5, null); // 정예 처치 → 히트스톱
    const during = { stop: b.hitStop.active };
    await new Promise((r) => setTimeout(r, 60));
    return { during };
  });
  await shot('38-hit-feel');
  await sleep(500);
  const feelAfter = await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    const bad = b.enemies.getChildren().filter((e) => e.active && e.baseS && Math.abs(e.scaleX - e.baseS) > 1e-6);
    return { ts: b.time.timeScale, tw: b.tweens.timeScale, phys: b.physics.world.timeScale, stop: b.hitStop.active, badScale: bad.length };
  });
  console.log('feel', JSON.stringify(feel), JSON.stringify(feelAfter));
  if (!feel.during.stop) throw new Error('타격감: 정예 처치 히트스톱이 걸리지 않음');
  if (feelAfter.ts !== 1 || feelAfter.tw !== 1 || feelAfter.phys !== 1 || feelAfter.stop || feelAfter.badScale) throw new Error('타격감: 원래 상태로 돌아오지 않음 ' + JSON.stringify(feelAfter));

  await page.evaluate((hp) => (window.__dd.run.hero.hp = hp), heroHp0);

  // 이야기 인카운터 → 선택 → 전투 → 이벤트 보상 (오너 2026-12-12)
  await page.evaluate(() => {
    const g = window.__game;
    g.scene.getScenes(true).forEach((sc) => g.scene.stop(sc.scene.key));
    g.scene.start('Room', { type: 'encounter' });
  });
  await expectScene('Room');
  await sleep(300);
  await page.evaluate(() => {
    const room = window.__game.scene.getScene('Room');
    window.__dd.run.seenEvents = [];
    room.rng.chance = () => true;
    const ids = ['hidden_demon'];
    const all = ['plague_doctor', 'dying_comrade', 'captive_orc', 'wandering_knight', 'fallen_paladin', 'necro_apprentice', 'mercenaries', 'cursed_ancestor', 'imp_riddle', 'wounded_dwarf', 'arena_master', 'orphan_witch', 'demon_broker', 'lizard_scout', 'angel_prisoner', 'gambler_goblin', 'bard', 'dwarf_peddler', 'ghost_knight', 'herbalist', 'twin_witches', 'wandering_soul', 'scale_merchant', 'cook', 'tax_collector', 'thief', 'knight_duel', 'blacksmith_ghost', 'chess_ghost', 'lost_fairy', 'nun', 'lucky_cat', 'dwarf_tavern', 'prisoner', 'hermit', 'demon_merchant', 'lost_child', 'throne_echo', 'oracle_bones', 'gatekeeper', 'rival_family', 'chained_angel', 'grave_robber'];
    window.__dd.run.seenEvents = all.filter((x) => !ids.includes(x));
    room.playStory('encounter', 1);
  });
  await sleep(300);
  await shot('29-story-encounter');
  // T072 새 인카운터: 음유시인 (세대 비례 영혼 선택지)
  const bard = await page.evaluate(() => {
    const room = window.__game.scene.getScene('Room');
    const all = ['plague_doctor', 'dying_comrade', 'captive_orc', 'wandering_knight', 'fallen_paladin', 'necro_apprentice', 'mercenaries', 'cursed_ancestor', 'imp_riddle', 'wounded_dwarf', 'arena_master', 'orphan_witch', 'demon_broker', 'lizard_scout', 'angel_prisoner', 'gambler_goblin', 'hidden_demon', 'dwarf_peddler', 'ghost_knight', 'herbalist', 'twin_witches', 'wandering_soul', 'scale_merchant', 'cook', 'tax_collector', 'thief', 'knight_duel', 'blacksmith_ghost', 'chess_ghost', 'lost_fairy', 'nun', 'lucky_cat', 'dwarf_tavern', 'prisoner', 'hermit', 'demon_merchant', 'lost_child', 'throne_echo', 'oracle_bones', 'gatekeeper', 'rival_family', 'chained_angel', 'grave_robber'];
    window.__dd.run.seenEvents = all;
    room.playStory('encounter', 1);
    const out = [];
    const walk = (o) => { if (o.type === 'Text') out.push(o.text); (o.list ?? []).forEach(walk); };
    room.children.list.forEach(walk);
    return out.join('|');
  });
  if (!bard.includes('음유시인')) throw new Error('음유시인 인카운터가 뜨지 않음: ' + bard.slice(0, 200));
  await sleep(300);
  await shot('29b-story-bard');
  // T072 새 이벤트: 뼈 무덤(확률 갈래)·별의 사당
  for (const [id, title, name, kind] of [['bone_pile', '뼈 무덤', '29b2-event-bonepile'], ['shrine_int', '별의 사당', '29b3-event-shrine'], ['library', '금서 서고', '29b4-event-library'], ['cursed_mirror', '저주받은 거울', '29b5-event-mirror'], ['dwarf_peddler', '떠돌이 드워프 행상', '29b6-encounter-peddler', 'encounter'], ['anvil', '녹슨 모루', '29b7-event-anvil'], ['ghost_knight', '선대 용사의 망령', '29b8-encounter-ghost', 'encounter'], ['wishing_well', '소원 우물', '29b9-event-well'], ['mushroom', '빛나는 버섯', '29b10-event-mushroom'], ['chapel', '무너진 예배당', '29b11-event-chapel'], ['sleeping_ogre', '잠든 오거', '29b12-event-ogre'], ['herbalist', '약초꾼', '29b13-encounter-herbalist', 'encounter'], ['twin_witches', '쌍둥이 마녀', '29b14-encounter-twins', 'encounter'], ['spider_nest', '거미 둥지', '29b15-event-spider'], ['wandering_soul', '떠도는 영혼', '29b16-encounter-soul', 'encounter'], ['scale_merchant', '저울 상인', '29b17-encounter-scale', 'encounter'], ['cook', '마왕성 요리사', '29b18-encounter-cook', 'encounter'], ['tax_collector', '마왕의 세리', '29b19-encounter-tax', 'encounter'], ['thief', '소매치기', '29b20-encounter-thief', 'encounter'], ['knight_duel', '결투 신청', '29b21-encounter-duel', 'encounter'], ['blood_altar', '피의 제단', '29b22-event-altar'], ['blacksmith_ghost', '대장장이 유령', '29b23-encounter-smith', 'encounter'], ['rat_swarm', '쥐떼', '29b24-event-rats'], ['mimic_king', '미믹 왕', '29b25-event-mimic'], ['chess_ghost', '체스 두는 유령', '29b26-encounter-chess', 'encounter'], ['ancestor_statue', '선조의 석상', '29b27-event-statue'], ['lost_fairy', '길 잃은 요정', '29b28-encounter-fairy', 'encounter'], ['armor_rack', '갑옷 거치대', '29b29-event-armorrack'], ['nun', '떠도는 수녀', '29b30-encounter-nun', 'encounter'], ['lucky_cat', '행운의 고양이', '29b31-encounter-cat', 'encounter'], ['dwarf_tavern', '드워프 선술집', '29b32-encounter-tavern', 'encounter'], ['prisoner', '갇힌 포로', '29b36-encounter-prisoner', 'encounter'], ['dwarf_cart', '멈춘 드워프 수레', '29b37-event-cart'], ['mana_crystal', '마력 수정', '29b38-event-crystal'], ['soul_lantern', '영혼 등불', '29b39-event-lantern'], ['collapsed_bridge', '무너진 다리', '29b40-event-bridge'], ['hermit', '은둔자', '29b41-encounter-hermit', 'encounter'], ['demon_merchant', '악마 상인', '29b43-encounter-demon-merchant', 'encounter'], ['lost_child', '길 잃은 아이', '29b44-encounter-child', 'encounter'], ['oracle_bones', '점괘 뼈', '29b45-encounter-oracle', 'encounter'], ['throne_echo', '마왕의 메아리', '29b46-encounter-echo', 'encounter'], ['painting', '움직이는 초상화', '29b47-event-painting'], ['old_map', '낡은 지도', '29b48-event-oldmap'], ['gatekeeper', '문지기 해골', '29b49-encounter-gatekeeper', 'encounter'], ['rival_family', '라이벌 가문 용사', '29b50-encounter-rival', 'encounter'], ['portal', '불안정한 차원문', '29b51-event-portal'], ['chained_angel', '사슬에 묶인 천사', '29b52-encounter-angel', 'encounter'], ['echo_cave', '메아리 동굴', '29b53-event-echocave'], ['grave_robber', '도굴꾼', '29b54-encounter-robber', 'encounter'], ['dark_tome', '검은 마도서', '29b55-event-tome'], ['swamp', '독 늪', '29b56-event-swamp'], ['training_dummy', '수련 허수아비', '29b57-event-dummy'], ['banner', '가문 깃발', '29b58-event-banner'], ['war_drum', '전쟁 북', '29b59-event-drum'], ['ancestral_sword', '바위에 꽂힌 검', '29b60-event-sword'], ['heirloom_echo', '가보의 울림', '29b61-event-heirloom-echo'], ['blood_moon', '핏빛 달', '29b62-event-bloodmoon'], ['plague_doctor', '역병 의사', '29b63-encounter-plague', 'encounter'], ['demon_contract', '악마의 계약서', '29b64-event-contract'], ['weapon_rack', '무기 거치대', '29b33-event-weaponrack']]) {
    const txts = await page.evaluate(([id, kind]) => {
      const room = window.__game.scene.getScene('Room');
      const L = window.__dd.legacy;
      // 조건부 이벤트(거울: 축복 필요, 행상: 가보함 필요)가 뜨게 잠시 준비
      const restore = { traits: [...L.traits], vault: [...L.vault] };
      if ((id === 'cursed_mirror' || id === 'scale_merchant') && !L.traits.includes('dragon_blood')) L.traits.push('dragon_blood');
      if ((id === 'chapel' || id === 'nun' || id === 'plague_doctor') && !L.traits.includes('frail')) L.traits.push('frail');
      if (id === 'thief' && window.__dd.run.gold < 10) window.__dd.run.gold = 50;
      const restoreHeir = window.__dd.run.hero.heirlooms;
      if (id === 'dwarf_cart') window.__dd.run.hero.heirlooms = ['smoke_heir'];
      const restoreHE = window.__dd.run.hero.heirloomEquipped;
      if (id === 'heirloom_echo') window.__dd.run.hero.heirloomEquipped = Object.values(window.__dd.run.hero.equipment).find(Boolean).uid;
      const restoreLost = L.lostHeirlooms;
      if (id === 'painting') L.lostHeirlooms = [{ ...Object.values(window.__dd.run.hero.equipment).find(Boolean), uid: 'smoke_lost' }];
      const restoreFloor = window.__dd.run.floor;
      if (id === 'throne_echo') window.__dd.run.floor = 2;
      const restoreNode = window.__dd.run.currentNode, restoreFinal = window.__dd.run.map.final, restoreReveal = window.__dd.run.map.revealTo;
      if (['oracle_bones', 'old_map', 'gatekeeper', 'portal', 'swamp', 'training_dummy'].includes(id)) { window.__dd.run.currentNode = null; window.__dd.run.map.final = false; delete window.__dd.run.map.revealTo; }
      if (id === 'blacksmith_ghost') window.__dd.run.soulsThisRun = Math.max(window.__dd.run.soulsThisRun, 20);
      const restoreGraves = [...L.graves];
      if (id === 'ghost_knight' && !L.graves.some((g) => !g.victory)) L.graves.push({ name: '스모크', generation: 1, floor: 1, level: 1, cause: '해골병' });
      if ((id === 'dwarf_peddler' || id === 'grave_robber') && !L.vault.length) L.vault.push({ ...Object.values(window.__dd.run.hero.equipment).find(Boolean), uid: 'smoke_vault' });
      const restoreLast = window.__dd.run.hero.lastSkill;
      const restoreSkills = { ...window.__dd.run.hero.skills };
      if (id === 'echo_cave') { window.__dd.run.hero.skills = { ...restoreSkills, fireball: 1 }; window.__dd.run.hero.lastSkill = 'fireball'; }
      const pick = room.rng.pick;
      room.rng.pick = (arr) => arr.find((e) => e && e.id === id) ?? pick.call(room.rng, arr);
      room.playStory(kind ?? 'event', 1);
      room.rng.pick = pick;
      L.traits = restore.traits;
      L.vault = restore.vault;
      L.graves = restoreGraves;
      window.__dd.run.hero.heirlooms = restoreHeir;
      window.__dd.run.hero.heirloomEquipped = restoreHE;
      L.lostHeirlooms = restoreLost;
      window.__dd.run.floor = restoreFloor;
      window.__dd.run.hero.lastSkill = restoreLast;
      window.__dd.run.hero.skills = restoreSkills;
      if (['oracle_bones', 'old_map', 'gatekeeper', 'portal', 'swamp', 'training_dummy'].includes(id)) { window.__dd.run.currentNode = restoreNode; window.__dd.run.map.final = restoreFinal; if (restoreReveal !== undefined) window.__dd.run.map.revealTo = restoreReveal; }
      const out = [];
      const walk = (o) => { if (o.type === 'Text') out.push(o.text); (o.list ?? []).forEach(walk); };
      room.children.list.forEach(walk);
      return out.join('|');
    }, [id, kind]);
    if (!txts.includes(title)) throw new Error(`${title} 이벤트가 뜨지 않음: ` + txts.slice(0, 200));
    await sleep(300);
    await shot(name);
  }
  // T072 거치대: 무기 3개 중 1개 고르기 화면 → 고르면 장비 획득 화면으로 넘길 준비
  await key('Digit1');
  await sleep(500);
  const pickTxt = await page.evaluate(() => {
    const out = [];
    const walk = (o) => { if (o.type === 'Text') out.push(o.text); (o.list ?? []).forEach(walk); };
    window.__game.scene.getScene('Room').children.list.forEach(walk);
    return out.join('|');
  });
  if (!pickTxt.includes('하나를 고른다') || (await page.evaluate(() => window.__dd.run.pendingChoice?.length)) !== 3) throw new Error('거치대 고르기 화면이 안 뜸: ' + pickTxt.slice(0, 200));
  await shot('29b34-rack-pick');
  await key('Digit2');
  await sleep(300);
  const picked = await page.evaluate(() => ({ choice: window.__dd.run.pendingChoice, loot: window.__dd.run.pendingLoot?.length ?? 0 }));
  if (picked.choice || picked.loot < 1) throw new Error('거치대에서 고른 장비가 획득 대기열로 가지 않음: ' + JSON.stringify(picked));
  await shot('29b35-rack-picked');
  await page.evaluate(() => { window.__dd.run.pendingLoot = []; });
  await page.evaluate(() => {
    const room = window.__game.scene.getScene('Room');
    window.__dd.run.seenEvents = ['dying_comrade', 'captive_orc', 'wandering_knight', 'fallen_paladin', 'necro_apprentice', 'mercenaries', 'cursed_ancestor', 'imp_riddle', 'wounded_dwarf', 'arena_master', 'orphan_witch', 'demon_broker', 'lizard_scout', 'angel_prisoner', 'gambler_goblin', 'bard', 'dwarf_peddler', 'ghost_knight', 'herbalist', 'twin_witches', 'wandering_soul', 'scale_merchant', 'cook', 'tax_collector', 'thief', 'knight_duel', 'blacksmith_ghost', 'chess_ghost', 'lost_fairy', 'nun', 'lucky_cat', 'dwarf_tavern', 'prisoner', 'hermit', 'demon_merchant', 'lost_child', 'throne_echo', 'oracle_bones', 'gatekeeper', 'rival_family', 'chained_angel', 'grave_robber'];
    room.playStory('encounter', 1);
  });
  await sleep(300);
  await key('Digit2'); // 죽이고 장비를 빼앗는다 → 전투
  await sleep(300);
  await shot('30-story-to-battle');
  await key('Digit1');
  await expectScene('Battle');
  await sleep(1400);
  await shot('31-event-elite');
  await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    b.cleared = true;
    b.finish();
  });
  await expectScene('Room');
  await sleep(400);
  await shot('32-event-reward');
  // T072 이번 판 효과: 포로 할인 → 다음 상점 가격 할인(한 번), HUD 금색 칸
  await page.evaluate(() => {
    const r = window.__dd.run;
    r.gold = Math.max(r.gold, 200);
    r.mods = { shopDiscount: 0.3, soulBonus: 0.3, heirloomGuard: 0.2 };
    r.hero.cdBonus = 0.1;
    ((g, k, d) => { g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key)); g.scene.start(k, d); })(window.__game, 'Room', { type: 'shop' });
  });
  await expectScene('Room');
  await sleep(500);
  const disc = await page.evaluate(() => {
    const out = [];
    const walk = (o) => { if (o.type === 'Text') out.push(o.text); (o.list ?? []).forEach(walk); };
    window.__game.scene.getScene('Room').children.list.forEach(walk);
    return { txt: out.join('|'), left: window.__dd.run.mods?.shopDiscount ?? 0 };
  });
  if (!disc.txt.includes('30% 깎아') || disc.left !== 0) throw new Error('상점 할인이 적용되지 않음: ' + JSON.stringify(disc).slice(0, 200));
  await shot('29b42-shop-discount');
  await page.evaluate(() => { delete window.__dd.run.mods; delete window.__dd.run.hero.cdBonus; });

  // 정예 방 (T014): 지도의 정예 노드 클리어 → 희귀 이상 장비 확정
  await page.evaluate(() => window.__game.scene.getScenes(true)[0].scene.start('Battle', { type: 'elite' }));
  await expectScene('Battle');
  await sleep(1400);
  await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    b.pendingLevels = 0;
    b.cleared = true;
    b.finish();
  });
  await expectScene('Room');
  await sleep(400);
  const eliteLoot = await page.evaluate(() => {
    const r = window.__game.scene.getScene('Room');
    return { kind: r.kind, elite: r.elite, texts: r.children.list.filter((o) => o.type === 'Text').map((o) => o.text).join('|') };
  });
  if (eliteLoot.kind !== 'loot' || !eliteLoot.elite || !eliteLoot.texts.includes('정예의 전리품') || /새 장비: \[일반\]|^\[일반\]/m.test(eliteLoot.texts.replace(/지금 장비:[^|]*/g, '')))
    throw new Error(`정예 방 확정 드랍 실패: ${JSON.stringify(eliteLoot).slice(0, 300)}`);
  await shot('32b-elite-loot');
  // 2세대는 시작 스킬을 안 골랐으므로 '두고 간다'로 지도에 가면 Starter가 뜬다 → 보스 화면과 경쟁(T084). 직접 모든 씬을 멈추고 시작
  await page.evaluate(() => {
    window.__dd.run.starterChosen = true;
    const g = window.__game;
    g.scene.getScenes(true).forEach((sc) => g.scene.stop(sc.scene.key));
  });
  await sleep(200);

  // 보스전 (T010): 해골 왕 — 패턴·탄막·체력바·처치 후 층 클리어 화면
  await page.evaluate(() => {
    const r = window.__dd.run;
    // 상태창 확인용: 액션 2개(큐 밀림) + 자동 시전 1개
    r.hero.skills = { slash: 1, spin: 1, fireball: 1 };
    r.hero.equipped = ['slash', 'spin', 'fireball'];
    if (r.hero.legacySkill?.id === 'slash') r.hero.legacySkill.awakened = true; // T083: 이어받은 비전 표시(금테·'비전')
    r.currentNode = r.map.columns[r.map.columns.length - 1][0];
    window.__game.scene.start('Battle', { type: 'boss' });
  });
  await expectScene('Battle');
  const invuln = () => page.evaluate(() => (window.__game.scene.getScene('Battle').invuln = 99));
  await invuln();
  await sleep(1500);
  await shot('16-boss');
  // 스킬 트리 확장 (T045): 대지 가르기·칼바람·그림자 칼날·메테오 강제 발동 → 연출·판정 확인
  const t045 = await page.evaluate(async () => {
    const b = window.__game.scene.getScene('Battle');
    const r = window.__dd.run;
    const saved = { skills: r.hero.skills, equipped: r.hero.equipped };
    r.hero.skills = { ...saved.skills, earthSplit: 1, bladeWhirl: 1, shadowBlade: 1, meteor: 1 };
    r.hero.equipped = ['earthSplit', 'bladeWhirl', 'shadowBlade', 'meteor'];
    const defs = b.equippedDefs();
    const hp0 = b.boss.hp;
    b.player.setPosition(b.boss.x - 40, b.boss.y);
    for (const d of defs) b.fire(d);
    await new Promise((res) => setTimeout(res, 450));
    const mid = { orbits: b.orbits.length, ids: defs.map((d) => d.id) };
    r.hero.skills = saved.skills;
    r.hero.equipped = saved.equipped;
    return { ...mid, hit: hp0 - b.boss.hp };
  });
  await shot('16c-new-skills');
  console.log('t045', JSON.stringify(t045));
  if (t045.ids.length !== 4 || t045.orbits < 1 || !(t045.hit > 0)) throw new Error('새 스킬(T045) 발동 실패: ' + JSON.stringify(t045));
  await sleep(500);
  // 지능 계열 보강 (T063): 서리 고리(피해+둔화)·낙뢰(HP 많은 적부터) 강제 발동
  const t063 = await page.evaluate(async () => {
    const b = window.__game.scene.getScene('Battle');
    const r = window.__dd.run;
    const saved = { skills: r.hero.skills, equipped: r.hero.equipped };
    r.hero.skills = { ...saved.skills, frostNova: 3, thunder: 3 };
    r.hero.equipped = ['frostNova', 'thunder'];
    const defs = b.equippedDefs();
    b.player.setPosition(b.boss.x - 30, b.boss.y);
    const hp0 = b.boss.hp;
    for (const d of defs) b.fire(d);
    await new Promise((res) => setTimeout(res, 120));
    const slowed = b.boss.slowT > 0 && b.boss.slowF < 1;
    await new Promise((res) => setTimeout(res, 200));
    r.hero.skills = saved.skills;
    r.hero.equipped = saved.equipped;
    return { ids: defs.map((d) => d.id), slowed, hit: hp0 - b.boss.hp };
  });
  await shot('16d-int-skills');
  console.log('t063', JSON.stringify(t063));
  if (t063.ids.length !== 2 || !t063.slowed || !(t063.hit > 0)) throw new Error('지능 스킬(T063) 발동 실패: ' + JSON.stringify(t063));
  // 사운드 (T020): 보스 방 전용 곡을 처음 쓸 때 받아서 재생, 층별 곡 파일 확인
  const music = await page.evaluate(async () => {
    const g = window.__game;
    for (let i = 0; i < 40 && !g.cache.audio.exists('bgm_boss'); i++) await new Promise((r) => setTimeout(r, 100));
    const files = await Promise.all(['bgm_floor2', 'bgm_floor3', 'bgm_final', 'bgm_boss'].map(async (k) => (await fetch(`assets/audio/${k}.ogg`)).ok));
    return { bossLoaded: g.cache.audio.exists('bgm_boss'), files };
  });
  console.log('music', JSON.stringify(music));
  if (!music.bossLoaded || music.files.includes(false)) throw new Error('사운드: 보스 곡/층별 곡 파일 문제 ' + JSON.stringify(music));
  const bossInfo = await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    return { name: b.boss?.def.name, tex: b.boss?.texture.key };
  });
  if (bossInfo.name !== '해골 왕' || !String(bossInfo.tex).startsWith('skking')) throw new Error('boss should be skeleton king: ' + JSON.stringify(bossInfo));
  // 원형 탄막 강제 발동
  await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    b.runBossAction(b.boss, { kind: 'ring', waves: 1, offset: 0 }, 1);
  });
  await sleep(350);
  await shot('17-boss-ring');
  const shots = await page.evaluate(() => window.__game.scene.getScene('Battle').bossShots.countActive());
  if (shots < 8) throw new Error('boss ring should fire bullets, active=' + shots);
  // 패턴 선택 → 예고 연출
  await page.evaluate(() => (window.__game.scene.getScene('Battle').bossBrain.timer = 0));
  await sleep(250);
  await shot('18-boss-pattern');
  await invuln();
  await sleep(2500);
  // 보스 패턴 확장 (T055·T071): 2페이즈 격노 → 장판 낙하·십자(팔방) 광선·내려찍기 예고, 내려찍기 피격 판정
  const forcePattern = (p) =>
    page.evaluate((p) => {
      const b = window.__game.scene.getScene('Battle');
      b.clearTele();
      b.bossSt.busy = 0;
      b.bossSt.action = null;
      b.bossSt.charging = 0;
      b.bossCfg = { ...b.bossCfg, patterns: [[p, 1]], phase2Only: [] };
      b.bossBrain.history = [];
      b.bossBrain.timer = 0;
    }, p);
  await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    b.boss.hp = b.boss.maxHp * 0.45;
  });
  await sleep(300);
  await forcePattern('zone');
  await sleep(450);
  await shot('18b-boss-zone');
  const zoneTele = await page.evaluate(() => window.__game.scene.getScene('Battle').bossSt.action?.kind);
  if (zoneTele !== 'zone') throw new Error('boss zone pattern should telegraph, got ' + zoneTele);
  await forcePattern('cross');
  await sleep(450);
  await shot('18c-boss-cross');
  const crossLines = await page.evaluate(() => window.__game.scene.getScene('Battle').bossSt.action?.angles?.length);
  if (crossLines !== 8) throw new Error('phase 2 cross should be 8 lines, got ' + crossLines);
  const slamHit = await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    b.clearTele();
    b.bossSt.action = null;
    b.bossSt.busy = 0.5;
    b.invuln = 0;
    b.shield = 0; // 보호막 장비가 있으면 피해가 다 흡수돼 lastHitBy가 안 남음
    b.lastHitBy = '';
    b.player.setPosition(b.boss.x + 10, b.boss.y);
    b.runBossAction(b.boss, { kind: 'slam', x: b.boss.x, y: b.boss.y, radius: 58 }, 2);
    const by = b.lastHitBy;
    b.invuln = 99;
    return by;
  });
  if (!String(slamHit).includes('내려찍기')) throw new Error('slam should hit nearby hero, lastHitBy=' + slamHit);
  await forcePattern('slam');
  await sleep(350);
  await shot('18d-boss-slam');
  await invuln();
  // 처치 → 층 클리어
  await page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle');
    b.hurtEnemy(b.boss, 1e9, null);
  });
  await sleep(700);
  await shot('19-boss-dead');
  const t1 = Date.now();
  while (Date.now() - t1 < 8000) {
    const a = await active();
    if (a.includes('Room')) break;
    if (a.includes('LevelUp')) await finishLevelUp();
    await sleep(200);
  }
  await expectScene('Room');
  await sleep(500);
  await shot('20-boss-loot');
  if ((await page.evaluate(() => window.__game.scene.getScene('Room').kind)) !== 'loot') throw new Error('boss should drop guaranteed loot first');
  await page.evaluate(() => { window.__dd.run.pendingLoot = []; window.__game.scene.getScene('Room').leave(); }); // 계속/두고 간다 → 층 클리어 (앞 단계 이벤트에서 밀린 교체 확인은 비움)
  const t2 = Date.now();
  while (Date.now() - t2 < 5000 && (await page.evaluate(() => window.__game.scene.getScene('Room').kind)) !== 'floorclear') await sleep(200);
  await sleep(500);
  if ((await page.evaluate(() => window.__game.scene.getScene('Room').kind)) !== 'floorclear') throw new Error('floorclear should follow boss loot');
  await shot('21-floorclear');

  // 이어하기: 타이틀 → 세이브 파일 선택 → 1번 칸
  await page.evaluate(() => { window.__dd.run.starterChosen = true; window.__dd.save(); const g = window.__game; g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key)); g.scene.start('Title'); });
  await expectScene('Title');
  await sleep(500);
  await shot('27-title-continue');
  await key('Digit2');
  await expectScene('SaveSlots');
  await sleep(400);
  await shot('28-slots-continue');
  await key('Digit1');
  await expectScene('Map');

  // T016: 방 안에서 끊긴 판 → 이어하기 시 그 방부터 / 본 세이브가 깨지면 백업에서 복구
  await sleep(400);
  await page.evaluate(() => {
    const r = window.__dd.run;
    const n = Object.values(r.map.nodes).find((x) => x.type === 'battle');
    r.currentNode = n.id;
    r.pendingRoom = 'battle';
    window.__dd.save();
    window.__dd.save(); // 백업에도 같은 상태
    localStorage.setItem('daedae-hero/save', '{"legacy":{"souls":'); // 저장 도중 끊긴 것처럼
    const g = window.__game;
    g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key));
    g.scene.start('Title');
  });
  await expectScene('Title');
  await sleep(400);
  await key('Digit2');
  await expectScene('SaveSlots');
  await sleep(400);
  const slotText = await page.evaluate(() => {
    const out = [];
    const walk = (o) => { if (o.type === 'Text') out.push(o.text); (o.list ?? []).forEach(walk); };
    window.__game.scene.getScene('SaveSlots').children.list.forEach(walk);
    return out.join('|');
  });
  if (!slotText.includes('백업에서 복구')) throw new Error('백업 복구 표시 없음: ' + slotText.slice(0, 200));
  await shot('28b-slots-recovered');
  await key('Digit1');
  await expectScene('Battle');
  await sleep(800);
  await shot('28c-resume-battle');
  console.log('resume', await page.evaluate(() => ({ pending: window.__dd.run.pendingRoom, kind: window.__game.scene.getScene('Battle').kind })));

  // T047: 3층 클리어 → 마왕의 탑 지도(소개 띠·붉은 밤) → 엔딩(문구 → 연대기 → 기록) → 계승
  await page.evaluate(() => {
    const g = window.__game;
    g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key));
    window.__dd.run.floor = 3;
    window.__dd.run.pendingRoom = null;
    g.scene.start('Room', { type: 'floorclear' });
  });
  await expectScene('Room');
  await sleep(500);
  await key('Digit1');
  await expectScene('Map');
  if (!(await page.evaluate(() => window.__dd.run.map.final))) throw new Error('3층 클리어 후 마왕의 탑이 아님');
  await sleep(1000);
  await shot('29-tower-map');
  await page.evaluate(() => {
    const L = window.__dd.legacy;
    if (L.graves.length < 3) L.graves.push({ name: '용돌쇠', generation: 1, floor: 2, level: 11, cause: '해골왕에게 쓰러짐' }, { name: '용말순', generation: 1, floor: 4, level: 24, cause: '마왕에게 쓰러짐' });
    const g = window.__game;
    g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key));
    g.scene.start('Room', { type: 'ending' });
  });
  await expectScene('Ending');
  await sleep(2600);
  await shot('30-ending-intro');
  await page.evaluate(() => window.__game.scene.getScene('Ending').advance());
  await sleep(2200);
  await shot('30b-ending-chronicle');
  await page.evaluate(() => window.__game.scene.getScene('Ending').advance());
  await sleep(1000);
  await shot('30c-ending-outro');
  await key('Digit1');
  // 마왕 토벌 보상 (오너 2026-12-14): 장비 1개·스킬 1개 골라 남김
  await expectScene('VictoryPick', 4000);
  await sleep(600);
  await page.evaluate(() => {
    const h = window.__dd.run.hero;
    if (!Object.keys(h.equipment).length) h.equipment.helmet = { uid: 'smoke-vp', base: 'leather_cap', rarity: 'rare', floor: 3, opts: { def: 3 }, effects: [] };
    if (!Object.values(h.skills).some((v) => v > 0)) h.skills.slash = 3;
    const sc = window.__game.scene.getScene('VictoryPick');
    sc.itemUid = Object.values(h.equipment)[0].uid;
    sc.skillId = Object.keys(h.skills).find((k) => h.skills[k] > 0);
    sc.render();
  });
  await sleep(300);
  await shot('30c2-victory-pick');
  const vpItem = await page.evaluate(() => window.__game.scene.getScene('VictoryPick').itemUid);
  await key('Enter');
  await expectScene('Legacy', 4000);
  const vaultHas = await page.evaluate((u) => window.__game.scene.getScene('Legacy').outcome.candidates[0]?.uid === u, vpItem);
  if (!vaultHas) throw new Error('마왕 토벌 보상 장비가 가보함에 없음');
  const lastCause = await page.evaluate(() => window.__dd.legacy.graves.at(-1).cause);
  if (!lastCause.includes('토벌')) throw new Error('엔딩 후 묘비 사인: ' + lastCause);
  await sleep(500);
  await shot('30d-ending-legacy');

  // T092: 타이틀 '가문 연대기' → 연대기 다시 보기(토벌 용사 👑) → 기록 → 타이틀
  await page.evaluate(() => {
    const g = window.__game;
    g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key));
    g.scene.start('Title');
  });
  await expectScene('Title');
  await sleep(600);
  await shot('31-title-chronicle');
  await key('Digit3');
  await expectScene('Ending', 4000);
  if (!(await page.evaluate(() => window.__game.scene.getScene('Ending').replay))) throw new Error('연대기 다시 보기 모드 아님');
  await sleep(2400);
  await shot('31b-chronicle-replay');
  await page.evaluate(() => window.__game.scene.getScene('Ending').advance());
  await sleep(500);
  await shot('31c-chronicle-records');
  await key('Digit1');
  await expectScene('Title', 4000);
} catch (e) {
  ok = false;
  console.error('SMOKE FAIL:', e.message);
  await shot('99-fail').catch(() => {});
}

await browser.close();
killServer();
if (errors.length) {
  ok = false;
  console.error('Page errors:\n' + errors.join('\n'));
}
console.log(ok ? 'SMOKE OK' : 'SMOKE FAILED', `screenshots in ${OUT}/`);
process.exit(ok ? 0 : 1);
