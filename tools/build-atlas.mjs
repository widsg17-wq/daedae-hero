// 0x72 tile_list -> Phaser JSON-hash atlas
import fs from 'node:fs';
const src = fs.readFileSync('assets-src/tile_list_v1.7', 'utf8');
const frames = {};
for (const line of src.split('\n')) {
  const p = line.trim().split(/\s+/);
  if (p.length < 5) continue;
  const [name, x, y, w, h] = [p[0], +p[1], +p[2], +p[3], +p[4]];
  frames[name] = { frame: { x, y, w, h }, rotated: false, trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h } };
}
const atlas = { frames, meta: { image: 'dungeon.png', size: { w: 512, h: 512 }, scale: '1' } };
fs.writeFileSync('public/assets/atlas/dungeon.json', JSON.stringify(atlas));
console.log('atlas frames:', Object.keys(frames).length);
