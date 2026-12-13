// 기획 저장소의 데이터 md 표 → src/data/design/*.json
// 사용: npm run sync-design   (기획 저장소 위치: DESIGN_DIR 환경변수, 기본 ../daedae-hero-design)
// md 표가 원본이다. 생성된 json은 손으로 고치지 말 것.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const designDir = resolve(root, process.env.DESIGN_DIR ?? '../daedae-hero-design');
const outDir = resolve(root, 'src/data/design');

/** <!-- data:name --> 다음 표를 객체 배열로 */
function tables(md, file) {
  const out = {};
  const lines = md.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/<!--\s*data:(\w+)\s*-->/);
    if (!m) continue;
    let j = i + 1;
    while (j < lines.length && !lines[j].trim().startsWith('|')) j++;
    const row = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    const head = row(lines[j]);
    const rows = [];
    for (j += 2; j < lines.length && lines[j].trim().startsWith('|'); j++) {
      const cells = row(lines[j]);
      rows.push(Object.fromEntries(head.map((h, k) => [h, cells[k] ?? ''])));
    }
    out[m[1]] = rows;
  }
  return new Proxy(out, { get: (t, k) => { if (typeof k === 'string' && !(k in t)) throw new Error(`${file}: 표 data:${k} 없음`); return t[k]; } });
}

const errors = [];
const num = (v, where) => {
  const n = Number(String(v).replace(/,/g, ''));
  if (!Number.isFinite(n)) errors.push(`${where}: 숫자가 아님 "${v}"`);
  return n;
};
const lookup = (map, v, where) => {
  if (!(v in map)) errors.push(`${where}: 알 수 없는 값 "${v}" (가능: ${Object.keys(map).join(', ')})`);
  return map[v];
};
/** "이름 배수, 이름" → [{id, w}] */
const weighted = (cell, map, where) =>
  cell
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.match(/^(.*?)\s*([\d.]+)?$/);
      return { id: lookup(map, m[1].trim(), where), w: m[2] ? Number(m[2]) : 1 };
    });

const STAT = { 힘: 'str', 민첩: 'dex', 지능: 'int' };
const RARITY = { 일반: 'common', 희귀: 'rare', 에픽: 'epic', 전설: 'legendary' };
const CATEGORY = { '한손 무기': 'weapon1h', '양손 무기': 'weapon2h', 투구: 'helmet', '갑옷 상의': 'chest', '갑옷 하의': 'legs', 장갑: 'gloves', 장화: 'boots', 반지: 'ring', 목걸이: 'necklace' };
const KIND = { 액션: 'body', '자동 시전': 'spell', 조건부: 'passive' };

function equipment() {
  const file = 'data/EQUIPMENT.md';
  const t = tables(readFileSync(resolve(designDir, file), 'utf8'), file);
  const substats = t.substats.map((r) => ({ id: r.id, name: r.이름, unit: r.단위, base: num(r.기준값, `세부 능력치 ${r.id}`), growth: num(r['층당 성장'], r.id), calc: r.계산 === '곱' ? 'mul' : 'add', desc: r.설명 }));
  const subByName = Object.fromEntries(substats.map((s) => [s.name, s.id]));
  const rarity = {};
  for (const r of t.rarity)
    rarity[lookup(RARITY, r.희귀도, '희귀도')] = { name: r.희귀도, weight: num(r.확률, '확률'), bossWeight: num(r['보스 확률'], '보스 확률'), eliteWeight: r['정예 확률'] == null || r['정예 확률'] === '' ? (r.희귀도 === '일반' ? 0 : num(r.확률, '확률')) : num(r['정예 확률'], '정예 확률'), mult: num(r['수치 배율'], '수치 배율'), randomOpts: num(r['랜덤 옵션 수'], '랜덤 옵션 수'), effectMult: num(r['효과 배율'], '효과 배율'), priceMult: num(r['가격 배수'], '가격 배수') };
  const slots = {};
  for (const r of t.slots) slots[lookup(CATEGORY, r.부위, '부위')] = { base: weighted(r['기본 옵션'], subByName, `부위 ${r.부위}`), random: weighted(r['랜덤 옵션 후보'], subByName, `부위 ${r.부위}`) };
  const bases = t.bases.map((r) => ({ id: r.id, name: r.이름, category: lookup(CATEGORY, r.부위, `기본 장비 ${r.id}`), icon: num(r.아이콘, r.id) }));
  const effects = t.effects.map((r) => ({ id: r.id, name: r.이름, base: num(r.기준값, r.id), max: num(r.최대, r.id), desc: r[Object.keys(r).find((k) => k.startsWith('설명'))] }));
  const effByName = Object.fromEntries(effects.map((e) => [e.name, e.id]));
  const named = t.named.map((r) => ({
    id: r.id,
    name: r.이름,
    rarity: lookup(RARITY, r.희귀도, `장비 ${r.id}`),
    category: lookup(CATEGORY, r.부위, `장비 ${r.id}`),
    icon: num(r.아이콘, r.id),
    family: lookup(STAT, r.계열, `장비 ${r.id}`),
    opts: weighted(r.옵션, subByName, `장비 ${r.id} 옵션`),
    effects: weighted(r.효과, effByName, `장비 ${r.id} 효과`).map((e) => ({ id: e.id, k: e.w })),
  }));
  const ids = new Set();
  for (const x of [...bases, ...named]) {
    if (ids.has(x.id)) errors.push(`장비 id 중복: ${x.id}`);
    ids.add(x.id);
  }
  // 강화 (대장간, 오너 2026-12-13)
  const fs = Object.fromEntries(t.forgeset.map((r) => [r.항목, num(r.값, `강화 설정 ${r.항목}`)]));
  const need = (k) => (k in fs ? fs[k] : (errors.push(`강화 설정 '${k}' 없음`), 0));
  const forge = {
    attempts: need('대장간 시도'),
    optPer: need('능력치 증가'),
    effectPer: need('효과 증가'),
    shopChance: need('상점 강화권 확률'),
    shopPrice: need('상점 강화권 가격'),
    steps: t.forge.map((r) => ({ to: num(r.목표, '강화 목표'), success: num(r.성공, `강화 ${r.목표} 성공`), destroy: num(r.파괴, `강화 ${r.목표} 파괴`) })),
  };
  return { substats, rarity, slots, bases, effects, named, forge };
}

function skills() {
  const file = 'data/SKILLS.md';
  const t = tables(readFileSync(resolve(designDir, file), 'utf8'), file);
  const kinds = {};
  for (const r of t.kinds) kinds[lookup(KIND, r.종류, '종류')] = { name: r.종류 === '조건부' ? '조건부 스킬' : `${r.종류} 스킬`, power: num(r.위력, '위력'), slots: num(r['장착 칸'], '장착 칸') };
  const list = t.skills.map((r) => {
    const w = `스킬 ${r.id}`;
    const req = {};
    for (const part of r['선행 조건'].split(',').map((s) => s.trim()).filter(Boolean)) {
      const [a, b] = part.split(/\s+/);
      if (a in STAT) (req.stats ??= {})[STAT[a]] = num(b, w);
      else (req.skills ??= {})[a] = num(b, w);
    }
    const secondary = r['보조 효과']
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const m = s.match(/^(\S+)\s+(범위|두번시전)\s+([\d.]+)(?:\s+최대\s+([\d.]+))?$/);
        if (!m) return errors.push(`${w}: 보조 효과 형식 "${s}"`), null;
        return { stat: lookup(STAT, m[1], w), effect: m[2] === '범위' ? 'range' : 'doubleCast', per: Number(m[3]), ...(m[4] ? { max: Number(m[4]) } : {}) };
      })
      .filter(Boolean);
    return {
      id: r.id,
      name: r.이름,
      desc: r.설명,
      kind: lookup(KIND, r.종류, w),
      behavior: r.구현,
      stat: lookup(STAT, r.주스탯, w),
      scaling: num(r.계수, w),
      base: num(r['기본 피해'], w),
      cooldown: num(r.쿨다운, w),
      castTime: num(r['동작/캐스팅'], w),
      maxLevel: num(r['최대 레벨'], w),
      ...(Object.keys(req).length ? { req } : {}),
      ...(secondary.length ? { secondary } : {}),
      ...(r.시작 === '예' ? { starter: true } : {}),
      family: r.계열.split(',').map((s) => lookup(STAT, s.trim(), w)),
      icon: r.아이콘,
    };
  });
  const ids = new Set(list.map((s) => s.id));
  for (const s of list) for (const k of Object.keys(s.req?.skills ?? {})) if (!ids.has(k)) errors.push(`스킬 ${s.id}: 선행 스킬 "${k}" 없음`);
  return { kinds, skills: list };
}

function souls() {
  const file = 'data/SOULS.md';
  const t = tables(readFileSync(resolve(designDir, file), 'utf8'), file);
  const list = t.souls.map((r) => {
    const w = `영혼 ${r.id}`;
    const req = {};
    for (const part of r.선행.split(',').map((s) => s.trim()).filter(Boolean)) {
      const [a, b] = part.split(/\s+/);
      req[a] = num(b, w);
    }
    return { id: r.id, name: r.이름, kind: r.효과, v1: num(r['1레벨 수치'], w), step: num(r['레벨당 증가'], w), unit: r.단위, maxLevel: num(r['최대 레벨'], w), cost: num(r['기본 비용'], w), costStep: num(r['비용 증가'], w), req, desc: r.설명 };
  });
  const ids = new Set(list.map((s) => s.id));
  for (const s of list) for (const k of Object.keys(s.req)) if (!ids.has(k)) errors.push(`영혼 ${s.id}: 선행 노드 "${k}" 없음`);
  return { nodes: list };
}

function enemies() {
  const file = 'data/ENEMIES.md';
  const t = tables(readFileSync(resolve(designDir, file), 'utf8'), file);
  const opt = (v) => (v === '' || v === undefined ? undefined : Number(v));
  const tint = (v, w) => {
    if (!v) return undefined;
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) errors.push(`${w}: 색조 형식 "${v}" (#rrggbb)`);
    return parseInt(v.slice(1), 16);
  };
  const BEHAVIOR = { 추적: 'chase', 원거리: 'ranged', 돌진: 'charge', 분열: 'split', 도둑: 'thief' };
  const monsters = t.monsters.map((r) => {
    const w = `몬스터 ${r.id}`;
    // 행동 칸: '추적' / '원거리' / '돌진' / '도둑' / '분열 <몹id> <마리>'
    const [bname, ...bargs] = String(r.행동 ?? '').trim().split(/\s+/);
    const behavior = BEHAVIOR[bname] ?? bname;
    const m = { id: r.id, name: r.이름, anim: r.그림, hp: num(r.체력, w), speed: num(r.속도, w), damage: num(r.공격력, w), xp: num(r.경험치, w), radius: num(r.크기, w), behavior, desc: r.설명 };
    if (opt(r.배율)) m.scale = opt(r.배율);
    if (r.색조) m.tint = tint(r.색조, w);
    if (behavior === 'ranged') m.ranged = { range: num(r.사거리, w), cd: num(r.쿨다운, w), speed: num(r['투사체 속도'], w), proj: r['투사체 그림'] };
    // 돌진: 사거리 = 돌진 시작 거리, 쿨다운, 투사체 속도 칸 = 돌진 속도(비우면 이동 속도×4)
    if (behavior === 'charge') m.charge = { range: num(r.사거리, w), cd: num(r.쿨다운, w), speed: opt(r['투사체 속도']) ?? m.speed * 4 };
    if (behavior === 'split') {
      if (bargs.length !== 2) errors.push(`${w}: 분열 형식은 "분열 <몹id> <마리>"`);
      m.split = { into: bargs[0], count: num(bargs[1], w) };
    }
    return m;
  });
  const bosses = t.bosses.map((r) => {
    const w = `보스 ${r.id}`;
    const b = { id: r.id, name: r.이름, anim: r.그림, hp: num(r.체력, w), speed: num(r.속도, w), damage: num(r.공격력, w), xp: num(r.경험치, w), radius: num(r.크기, w), floor: r.등장 };
    if (opt(r.배율)) b.scale = opt(r.배율);
    if (r.색조) b.tint = tint(r.색조, w);
    if (r['전용 시트'] === '예') b.sheet = true;
    return b;
  });
  const ids = new Set([...monsters, ...bosses].map((m) => m.id));
  for (const m of monsters) if (m.split && !ids.has(m.split.into)) errors.push(`몬스터 ${m.id}: 분열 몹 "${m.split.into}" 없음`);
  for (const m of monsters) if (m.split?.into === m.id) errors.push(`몬스터 ${m.id}: 자기 자신으로 분열 불가`);
  const spawns = {};
  for (const r of t.spawns) {
    if (!ids.has(r.몬스터)) errors.push(`출현표: 몬스터 "${r.몬스터}" 없음`);
    (spawns[num(r.층, '출현표')] ??= []).push([r.몬스터, num(r.가중치, '출현표')]);
  }
  const BOSS_PATTERN_NAMES = { 돌진: 'charge', 소환: 'summon', 탄막: 'ring', 장판: 'zone', 내려찍기: 'slam', 십자: 'cross' };
  const bossPatterns = {};
  for (const r of t.bosspatterns) {
    const w = `보스 패턴 ${r.보스}`;
    if (!ids.has(r.보스)) errors.push(`${w}: 보스 없음`);
    if (r['소환 몹'] && !ids.has(r['소환 몹'])) errors.push(`${w}: 소환 몹 "${r['소환 몹']}" 없음`);
    bossPatterns[r.보스] = {
      // 장판·내려찍기·십자·2페이즈 새 패턴·장판 수는 T055에서 추가 — 칸이 없으면 0/빈칸
      weights: {
        charge: num(r.돌진, w),
        summon: num(r.소환, w),
        ring: num(r.탄막, w),
        zone: num(r.장판 ?? 0, w),
        slam: num(r.내려찍기 ?? 0, w),
        cross: num(r.십자 ?? 0, w),
      },
      phase2Only: (r['2페이즈 새 패턴'] ?? '')
        .split(/[,，、\s]+/)
        .filter(Boolean)
        .map((n) => lookup(BOSS_PATTERN_NAMES, n, `${w} 2페이즈 새 패턴`)),
      zones: [num(r.장판1 ?? 0, w), num(r.장판2 ?? 0, w)],
      interval: [num(r.간격1, w), num(r.간격2, w)],
      phase2At: num(r['2페이즈'], w) / 100,
      telegraph: [num(r['돌진 예고1'], w), num(r['돌진 예고2'], w)],
      summon: [num(r.소환1, w), num(r.소환2, w)],
      minion: r['소환 몹'],
      bullets: [num(r.탄막1, w), num(r.탄막2, w)],
      waves: [num(r.연발1, w), num(r.연발2, w)],
    };
  }
  const difficulty = Object.fromEntries(t.difficulty.map((r) => [r.키, num(r.값, `난이도 ${r.키}`)]));
  return { monsters, bosses, spawns, bossPatterns, difficulty };
}

if (!existsSync(designDir)) {
  console.error(`기획 저장소가 없음: ${designDir} — 지금 json을 그대로 사용`);
  process.exit(process.env.CI ? 0 : 1);
}
const eq = equipment();
const sk = skills();
const so = souls();
const en = enemies();
if (errors.length) {
  console.error('md 표 오류:\n' + errors.map((e) => ' - ' + e).join('\n'));
  process.exit(1);
}
const header = '// 자동 생성 — 원본은 기획 저장소 data/*.md. 직접 고치지 말 것';
writeFileSync(resolve(outDir, 'equipment.json'), JSON.stringify({ _: header, ...eq }, null, 1) + '\n');
writeFileSync(resolve(outDir, 'skills.json'), JSON.stringify({ _: header, ...sk }, null, 1) + '\n');
writeFileSync(resolve(outDir, 'enemies.json'), JSON.stringify({ _: header, ...en }, null, 1) + '\n');
console.log(`sync-design: 몬스터 ${en.monsters.length} · 보스 ${en.bosses.length}`);
writeFileSync(resolve(outDir, 'souls.json'), JSON.stringify({ _: header, ...so }, null, 1) + '\n');
console.log(`sync-design: 영혼 노드 ${so.nodes.length} / `);
console.log(`sync-design: 장비 기본 ${eq.bases.length} · 이름 ${eq.named.length} · 효과 ${eq.effects.length} / 스킬 ${sk.skills.length}`);
