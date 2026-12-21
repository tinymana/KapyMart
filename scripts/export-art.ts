// Writes the game's produce drawings to site/assets/produce/ for the website's code list.
// Run: npx tsx scripts/export-art.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { PRODUCE } from '../shared/catalog';
import { productArt } from '../src/art';

mkdirSync('site/assets/produce', { recursive: true });
for (const p of PRODUCE) {
  const svg = productArt(p.id, 64).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  writeFileSync(`site/assets/produce/${p.id}.svg`, svg);
}
writeFileSync(
  'site/codes.json',
  JSON.stringify(PRODUCE.map((p) => ({ id: p.id, name: p.name, plu: p.plu, unit: p.unit })), null, 1) + '\n',
);
console.log(`${PRODUCE.length} produce drawings written`);
