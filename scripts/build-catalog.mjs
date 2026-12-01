// Usage: node scripts/build-catalog.mjs [url-or-path]
// Downloads the hapa.su price export and writes www/catalog.json.
import { readFile, writeFile } from 'node:fs/promises';
import XLSX from 'xlsx';
import { buildCatalog } from './catalog-lib.mjs';

const src = process.argv[2] || 'https://hapa.su/marketplace/4675497.xls';
const bytes = /^https?:/.test(src)
  ? Buffer.from(await (await fetch(src).then(r => { if (!r.ok) throw new Error(`${src}: HTTP ${r.status}`); return r; })).arrayBuffer())
  : await readFile(src);

const book = XLSX.read(bytes, { type: 'buffer' });
const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { defval: '', raw: false });
const cards = buildCatalog(rows);
if (cards.length < 50) throw new Error(`Only ${cards.length} cards parsed — the price format probably changed.`);

const updated = new Date().toISOString().slice(0, 10);
await writeFile(new URL('../www/catalog.json', import.meta.url), JSON.stringify({ updated, source: src, cards }));
console.log(`${rows.length} rows -> ${cards.length} cards, ${new Set(cards.map(c => c.series)).size} series`);
