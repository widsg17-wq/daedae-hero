// 레벨링 실측: 빌드된 게임에서 첫 전투 방을 실제로 끝까지 돌려 출현 수·처치 수·처치율·도달 레벨을 잰다.
// leveling.ts 시뮬레이터의 처치율 가정(killRate)을 확인하는 용도. (T028)
// 사용: npm run build && npm run levelprobe   (시작 스킬 3종 × 1회, 용사는 사각형으로 돌며 회피)
// 봇은 회피가 서툴러 금방 죽으므로 무적으로 두고 '끝까지 살아남는 플레이어'의 처치율을 잰다.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const PORT = 4673 + Math.floor(Math.random() * 300);
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
process.on('exit', () => {
  try {
    process.kill(-server.pid);
  } catch {
    /* 이미 종료 */
  }
});
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) break;
  } catch {
    /* 준비 중 */
  }
  await new Promise((r) => setTimeout(r, 250));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
try {
  for (const starter of ['Digit1', 'Digit2', 'Digit3']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    page.setDefaultNavigationTimeout(120000);
    page.setDefaultTimeout(120000);
    const active = () => page.evaluate(() => window.__game.scene.getScenes(true).map((s) => s.scene.key));
    const key = async (k, hold = 60) => {
      await page.keyboard.down(k);
      await sleep(hold);
      await page.keyboard.up(k);
    };
    const waitScene = async (k) => {
      for (let i = 0; i < 60 && !(await active()).includes(k); i++) await sleep(150);
    };
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await waitScene('Title');
    await sleep(600);
    await key('Digit1'); // 새로 시작 → 세이브 칸 1
    await waitScene('SaveSlots');
    await sleep(400);
    await key('Digit1');
    await waitScene('Vault'); // 출발 준비
    await sleep(500);
    await key('Enter');
    await waitScene('Departure');
    await sleep(600);
    await key('Space');
    await waitScene('Starter');
    await sleep(300);
    await key(starter);
    await waitScene('Map');
    await sleep(400);
    await key('Digit1');
    await waitScene('Battle');
    const dirs = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
    let d = 0;
    const t0 = Date.now();
    for (;;) {
      const st = await page.evaluate(() => {
        const b = window.__game.scene.getScene('Battle');
        b.invuln = 5;
        return { cleared: b.cleared, dead: b.dead, elapsed: b.elapsed, keys: window.__game.scene.getScenes(true).map((s) => s.scene.key) };
      });
      if (st.cleared || st.dead || Date.now() - t0 > 240000) break;
      if (st.keys.includes('LevelUp')) {
        // 시작 스킬 계열 스탯에 3포인트 → 첫 스킬 → 추가 화면이 있으면 1
        for (let i = 0; i < 3; i++) {
          await key(starter);
          await sleep(100);
        }
        await key('Digit1');
        await sleep(200);
        for (let i = 0; i < 3 && (await active()).includes('LevelUp'); i++) {
          await key('Digit1');
          await sleep(200);
        }
        continue;
      }
      await key(dirs[d++ % 4], 900);
    }
    const r = await page.evaluate(() => {
      const b = window.__game.scene.getScene('Battle');
      const h = window.__dd.run.hero;
      return { spawned: b.spawned, kills: b.kills, dead: b.dead, level: h.level + b.pendingLevels, gameSec: Math.round(b.elapsed) };
    });
    r.starter = starter;
    r.killRate = r.spawned ? +(r.kills / r.spawned).toFixed(2) : 0;
    results.push(r);
    console.log(JSON.stringify(r));
    await page.close();
  }
} finally {
  await browser.close();
}
const ok = results;
if (ok.length) console.log('평균 처치율', (ok.reduce((s, r) => s + r.killRate, 0) / ok.length).toFixed(2));
process.exit(0);
