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
    rarity[lookup(RARITY, r.희귀도, '희귀도')] = { name: r.희귀도, weight: num(r.확률, '확률'), bossWeight: num(r['보스 확률'], '보스 확률'), mult: num(r['수치 배율'], '수치 배율'), randomOpts: num(r['랜덤 옵션 수'], '랜덤 옵션 수'), effectMult: num(r['효과 배율'], '효과 배율'), priceMult: num(r['가격 배수'], '가격 배수') };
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
  return { substats, rarity, slots, bases, effects, named };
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

if (!existsSync(designDir)) {
  console.error(`기획 저장소가 없음: ${designDir} — 지금 json을 그대로 사용`);
  process.exit(process.env.CI ? 0 : 1);
}
const eq = equipment();
const sk = skills();
const so = souls();
if (errors.length) {
  console.error('md 표 오류:\n' + errors.map((e) => ' - ' + e).join('\n'));
  process.exit(1);
}
const header = '// 자동 생성 — 원본은 기획 저장소 data/*.md. 직접 고치지 말 것';
writeFileSync(resolve(outDir, 'equipment.json'), JSON.stringify({ _: header, ...eq }, null, 1) + '\n');
writeFileSync(resolve(outDir, 'skills.json'), JSON.stringify({ _: header, ...sk }, null, 1) + '\n');
writeFileSync(resolve(outDir, 'souls.json'), JSON.stringify({ _: header, ...so }, null, 1) + '\n');
console.log(`sync-design: 영혼 노드 ${so.nodes.length} / `);
console.log(`sync-design: 장비 기본 ${eq.bases.length} · 이름 ${eq.named.length} · 효과 ${eq.effects.length} / 스킬 ${sk.skills.length}`);
