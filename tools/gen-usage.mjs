// 오너 생성 그림 중 코드에서 아직 안 쓰는 것 목록 (오너 2026-12-13: 생성 그림은 항상 확인하고 대체할 수 있으면 대체)
// 사용: npm run gen-usage
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const manifest = JSON.parse(readFileSync('public/assets/custom/gen/_manifest.json', 'utf8'));
const src = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|md|json)$/.test(f)) src.push(readFileSync(p, 'utf8'));
  }
};
walk('src');
const code = src.join('\n');
// 코드가 id를 조합해서 쓰는 접두사 (`icon_skill_${id}` 등)
const dynamic = [...code.matchAll(/[`'"]((?:[a-z]+_)+)\$\{/g)].map((m) => m[1]);
const unused = Object.keys(manifest).filter((id) => !id.startsWith('ref_') && !code.includes(id) && !dynamic.some((p) => id.startsWith(p)));
const byCat = {};
for (const id of unused) (byCat[manifest[id].final.split('/')[0]] ??= []).push(id);
console.log(`생성 그림 ${Object.keys(manifest).length}개 중 코드에서 안 쓰는 것 ${unused.length}개`);
for (const [c, ids] of Object.entries(byCat)) console.log(`- ${c}: ${ids.join(', ')}`);
