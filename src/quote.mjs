// Commercial proposal (КП) PDF with product photos. Layout adapted from the italon-x2 quote.
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const W = 595.28, H = 841.89, M = 36, R = W - M, IMG = 50;
const hex = h => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
// Quote palette: Deep Lagoon, Burnt Terracotta, Soft Sand.
const C = { ink: hex('#1f2a2a'), muted: hex('#6b6a62'), lagoon: hex('#426767'), terra: hex('#CE823D'), sand: hex('#EDD4B4'), stripe: hex('#FAF4EC'), line: hex('#E3CFB3') };
export const rub = v => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(v)).replace(/[  ]/g, ' ');

export function totals(lines, discount = 0) {
  const sum = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const d = Math.min(Math.max(Number(discount) || 0, 0), 100);
  const off = Math.round(sum * d / 100);
  return { sum, discount: d, off, total: sum - off };
}

async function embedImage(doc, bytes) {
  if (!bytes || bytes.length < 4) return null;
  try {
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return await doc.embedPng(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return await doc.embedJpg(bytes);
  } catch { /* broken image: row is drawn without a photo */ }
  return null;
}

// lines: [{title, sku, color, price, qty, imgBytes?}], details: {customer, project, manager, phone, discount, note}
export async function createQuote(lines, details, fontBytes, logoBytes, options = {}) {
  if (!lines?.length) throw new Error('Добавьте товары в КП.');
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  const logo = await embedImage(doc, logoBytes);
  const allowed = new Set(font.getCharacterSet());
  const clean = v => [...String(v ?? '').normalize('NFC').replace(/[‐-―]/g, '-').replace(/[  ]/g, ' ').replace(/[\x00-\x09\x0b-\x1f]/g, ' ')]
    .map(c => c === '\n' || allowed.has(c.codePointAt(0)) ? c : '?').join('');
  const now = options.now || new Date();
  const date = new Intl.DateTimeFormat('ru-RU', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const id = options.quoteId || `${date.split('.').reverse().join('')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  doc.setTitle('Коммерческое предложение HAPA'); doc.setCreationDate(now);

  let page, y;
  const write = (t, x, b, size = 10, color = C.ink) => page.drawText(clean(t), { x, y: b, font, size, color });
  const right = (t, rx, b, size = 10, color = C.ink) => { const s = clean(t); write(s, rx - font.widthOfTextAtSize(s, size), b, size, color); };
  function wrap(t, width, size) {
    const out = [];
    for (const para of clean(t).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const cand = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(cand, size) <= width) { line = cand; continue; }
        if (line) out.push(line);
        line = word;
      }
      out.push(line);
    }
    return out;
  }
  function tableHeader() {
    page.drawRectangle({ x: M, y: y - 24, width: R - M, height: 24, color: C.sand });
    write('№', M + 6, y - 16, 8, C.lagoon); write('ТОВАР', M + 84, y - 16, 8, C.lagoon);
    write('КОЛ-ВО', 330, y - 16, 8, C.lagoon); right('ЦЕНА, РУБ.', 455, y - 16, 8, C.lagoon); right('СУММА, РУБ.', R - 6, y - 16, 8, C.lagoon);
    y -= 24;
  }
  function newPage(first, table) {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 70, width: W, height: 70, color: C.lagoon });
    page.drawRectangle({ x: 0, y: H - 74, width: W, height: 4, color: C.terra });
    if (logo) { const h = 22, w = logo.width * h / logo.height; page.drawImage(logo, { x: M, y: H - 46, width: w, height: h }); }
    else write('HAPA', M, H - 44, 22, rgb(1, 1, 1));
    right('hapa.su', R, H - 42, 9, C.sand);
    if (first) {
      write('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ', M, H - 112, 20, C.lagoon);
      write(`№ ${id}`, M, H - 134, 9.5, C.muted); right(`от ${date}`, R, H - 134, 9.5, C.muted);
      y = H - 160;
    } else { write(`Предложение № ${id} — продолжение`, M, H - 92, 9, C.muted); y = H - 108; }
    if (table) tableHeader();
  }
  function paragraph(t, size = 10, color = C.ink, gap = 14) {
    for (const line of wrap(t, R - M, size)) { if (y < 80) newPage(false, false); write(line, M, y, size, color); y -= gap; }
  }

  newPage(true, false);
  for (const [label, v] of [['Получатель', details.customer], ['Объект', details.project]]) {
    if (v?.trim()) paragraph(`${label}: ${v.trim().slice(0, 150)}`, 10, C.ink, 15);
  }
  y -= 10; tableHeader();

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const name = wrap(l.title, 200, 9.3);
    const meta = wrap(`Арт. ${l.sku}${l.color ? ' · ' + l.color : ''}`, 200, 7.8);
    const h = Math.max(IMG + 14, 16 + name.length * 11.5 + meta.length * 10.5);
    if (y - h < 100) newPage(false, true);
    if (i % 2) page.drawRectangle({ x: M, y: y - h, width: R - M, height: h, color: C.stripe });
    const top = y - 17;
    write(String(i + 1), M + 6, top, 8.5, C.muted);
    const img = await embedImage(doc, l.imgBytes);
    if (img) {
      const s = Math.min(IMG / img.width, IMG / img.height), w = img.width * s, ih = img.height * s;
      page.drawImage(img, { x: M + 24 + (IMG - w) / 2, y: y - 7 - IMG + (IMG - ih) / 2, width: w, height: ih });
    }
    name.forEach((t, j) => write(t, M + 84, top - j * 11.5, 9.3));
    meta.forEach((t, j) => write(t, M + 84, top - name.length * 11.5 - 2 - j * 10.5, 7.8, C.muted));
    write(`${l.qty} шт.`, 330, top, 9);
    right(rub(l.price), 455, top, 9);
    right(rub(l.price * l.qty), R - 6, top, 9.5);
    y -= h; page.drawLine({ start: { x: M, y }, end: { x: R, y }, thickness: .5, color: C.line });
  }

  const t = totals(lines, details.discount);
  const boxH = t.discount ? 92 : 60;
  y -= 20; if (y - boxH < 90) newPage(false, false);
  page.drawRectangle({ x: 300, y: y - boxH, width: R - 300, height: boxH, color: C.lagoon });
  page.drawRectangle({ x: 300, y: y - boxH, width: 4, height: boxH, color: C.terra });
  let ty = y - 20;
  if (t.discount) {
    write('Сумма', 314, ty, 9, C.sand); right(rub(t.sum) + ' руб.', R - 14, ty, 9, C.sand); ty -= 16;
    write(`Скидка ${t.discount}%`, 314, ty, 9, C.sand); right('- ' + rub(t.off) + ' руб.', R - 14, ty, 9, C.sand); ty -= 12;
  }
  write('ИТОГО', 314, ty - 8, 9, C.sand);
  let size = 20; const totalText = rub(t.total) + ' руб.';
  while (font.widthOfTextAtSize(totalText, size) > R - 380) size -= .5;
  right(totalText, R - 14, ty - 26, size, rgb(1, 1, 1));
  y -= boxH + 26;

  paragraph('Цены по прайсу HAPA (hapa.su). Наличие и сроки поставки уточняются при подтверждении заказа.', 8.5, C.muted, 12);
  if (details.note?.trim()) { y -= 8; paragraph('Комментарий', 10, C.ink, 15); paragraph(details.note.trim().slice(0, 600), 9, C.ink, 13); }
  const contact = [details.manager, details.phone].map(s => s?.trim()).filter(Boolean).join(' · ');
  if (contact) { y -= 8; paragraph(`Менеджер: ${contact}`, 9.5, C.ink, 14); }

  for (const [i, p] of doc.getPages().entries()) {
    page = p; page.drawLine({ start: { x: M, y: 48 }, end: { x: R, y: 48 }, thickness: .5, color: C.line });
    write('HAPA  ·  hapa.su', M, 33, 8, C.muted); right(`${i + 1} / ${doc.getPageCount()}`, R, 33, 8, C.muted);
  }
  return { bytes: await doc.save(), filename: `KP-HAPA-${id}.pdf`, pageCount: doc.getPageCount(), id };
}
