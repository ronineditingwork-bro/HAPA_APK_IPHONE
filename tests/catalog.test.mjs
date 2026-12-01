import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { baseArticle, parseColor, cleanTitle, buildCatalog } from '../scripts/catalog-lib.mjs';
import { createQuote, totals } from '../src/quote.mjs';

test('colour suffix is stripped from the article', () => {
  assert.equal(baseArticle('C35.0001.BBS', parseColor('BBS - Латунь брашированная')), 'C35.0001');
  assert.equal(baseArticle('Y35.0001.BGMPVD', parseColor('BGM.PVD - Ганметал брашированный PVD')), 'Y35.0001');
  assert.equal(baseArticle('CHV.0009.300.BAT.PVD', parseColor('BAT.PVD Антрацит брашированный PVD')), 'CHV.0009.300');
  assert.equal(baseArticle('C35.0029.PIT', null), 'C35.0029.PIT');
  assert.equal(cleanTitle('Смеситель HAPA C35 (цвет - латунь браш. BBS) C35.0001.BBS', 'C35.0001.BBS'), 'Смеситель HAPA C35');
});

test('variants of one model become one card with all colours', () => {
  const row = (sku, color, price) => ({ 'Артикул': sku, 'Цена продажи': price, 'Параметр: Цвет': color, 'Параметр: Коллекция': 'C35',
    'Название товара или услуги': `Смеситель C35 (цвет - x) ${sku}`, 'Изображения': 'https://a/1.jpg https://a/2.jpg' });
  const cards = buildCatalog([row('C35.0001.PC', 'PC - Хром', '20000,0'), row('C35.0001.BBS', 'BBS - Латунь брашированная', '23750,0'),
    row('C35.0002.PC', 'PC - Хром', '1,0'), row('X', '', '')]);
  assert.equal(cards.length, 2);
  assert.deepEqual(cards[0].variants.map(v => [v.code, v.price]), [['PC', 20000], ['BBS', 23750]]);
  assert.equal(cards[0].variants[0].img.length, 2);
});

test('quote totals and PDF with Cyrillic text', async () => {
  assert.deepEqual(totals([{ price: 1000, qty: 3 }], 10), { sum: 3000, discount: 10, off: 300, total: 2700 });
  const font = await readFile(new URL('../www/fonts/Inter-Quote.ttf', import.meta.url));
  const logo = await readFile(new URL('../www/img/logo-white.png', import.meta.url));
  const lines = Array.from({ length: 25 }, (_, i) => ({ title: `Смеситель для раковины HAPA C35 №${i}`, sku: 'C35.0001.BBS', color: 'Латунь брашированная', price: 23750, qty: 2, imgBytes: logo }));
  const pdf = await createQuote(lines, { customer: 'ООО Ромашка', discount: 5, note: 'Тест' }, font, logo, { quoteId: 'T-1' });
  assert.ok(pdf.pageCount >= 2);
  assert.equal(pdf.filename, 'KP-HAPA-T-1.pdf');
  await assert.rejects(createQuote([], {}, font, logo));
});
