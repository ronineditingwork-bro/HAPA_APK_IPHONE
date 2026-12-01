import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App } from '@capacitor/app';
import { createQuote, totals, rub } from './quote.mjs';

// Approximate finish colours for swatches; the name is always shown next to them.
const SWATCH = {
  PC: 'linear-gradient(135deg,#f4f5f7,#9da3aa 55%,#e6e8eb)', PN: '#c9c3b6', BN: '#b5afa3', BIX: '#a8acaf',
  BM: '#1e1d1b', BS: '#2b2a28', WM: '#f3f2ee', WS: '#e8e4dc', BBS: '#b59a62', OB: '#7a6040', PA: '#5d7a6b',
  BCUV: '#9e6649', 'BBCU.PVD': '#b4724f', 'PBCU.PVD': '#c47d55', 'BCH.PVD': '#5b4436', 'BGM.PVD': '#4b4b4d', 'PGM.PVD': '#58595c',
  'BAT.PVD': '#3a3c3f', 'PAT.PVD': '#34363a', 'BPG.PVD': '#c8a45e', 'PPG.PVD': '#d5b04a', 'BWG.PVD': '#d9c79e',
};
const LIVE_CATALOG = 'https://ronineditingwork-bro.github.io/HAPA_APK_IPHONE/catalog.json';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sized = (url, prefix) => url && url.includes('cdn.insales-shop.ru') ? url.replace(/\/([^/]+)$/, `/${prefix}$1`) : url;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: quote lives only in memory */ } },
};

let catalog = [], bySku = new Map(), updated = '';
let kp = store.get('hapa.kp', []);          // [{sku, qty}]
let details = store.get('hapa.details', {}); // customer, project, manager, phone, discount, note
const saveKp = () => { store.set('hapa.kp', kp); $('#kp-count').textContent = kp.reduce((s, l) => s + l.qty, 0) || ''; };

const swatch = v => `<span class="sw" style="background:${SWATCH[v.code] || '#ccc'}"></span>`;
const mainImg = v => v.img[0] || '';
const seriesList = () => [...new Set(catalog.map(c => c.series))];
const cardHtml = c => {
  const v = c.variants[0], img = c.variants.map(mainImg).find(Boolean);
  return `<a class="card" href="#/p/${encodeURIComponent(c.id)}">
    <div class="ph">${img ? `<img loading="lazy" src="${esc(sized(img, 'medium_'))}" alt="">` : ''}</div>
    <div class="t">${esc(c.title)}</div>
    <div class="m">${esc(c.id)}</div>
    <div class="p">${c.variants.length > 1 ? 'от ' : ''}${rub(v.price)} ₽</div>
    <div class="st ${c.variants.some(x => x.stock > 0) ? 'in' : ''}">${c.variants.some(x => x.stock > 0) ? 'В наличии' : 'Под заказ'}</div>
    ${c.variants.length > 1 ? `<div class="sws">${c.variants.slice(0, 8).map(swatch).join('')}${c.variants.length > 8 ? `<span class="more">+${c.variants.length - 8}</span>` : ''}</div>` : ''}
  </a>`;
};

function viewHome(q = '') {
  const s = q.trim().toLowerCase();
  if (s) {
    const found = catalog.filter(c => (c.title + ' ' + c.id + ' ' + c.variants.map(v => v.sku).join(' ')).toLowerCase().includes(s));
    return `<h2>Поиск: ${found.length}</h2><div class="grid">${found.slice(0, 120).map(cardHtml).join('')}</div>`;
  }
  return `<h2>Серии</h2><div class="grid series">${seriesList().map(name => {
    const items = catalog.filter(c => c.series === name);
    const img = items.flatMap(c => c.variants.map(mainImg)).find(Boolean);
    return `<a class="card" href="#/s/${encodeURIComponent(name)}"><div class="ph">${img ? `<img loading="lazy" src="${esc(sized(img, 'medium_'))}" alt="">` : ''}</div>
      <div class="t up">${esc(name)}</div><div class="m">${items.length} ${items.length === 1 ? 'модель' : 'моделей'}</div></a>`;
  }).join('')}</div><p class="foot">Прайс и остатки на ${esc(updated)} · hapa.su</p>`;
}

function viewSeries(name, type) {
  const items = catalog.filter(c => c.series === name);
  const types = [...new Set(items.map(c => c.type))];
  const shown = type ? items.filter(c => c.type === type) : items;
  return `<a class="back" href="#/">← Серии</a><h2>${esc(name)}</h2>
    ${types.length > 1 ? `<div class="chips"><a class="chip ${type ? '' : 'on'}" href="#/s/${encodeURIComponent(name)}">Все</a>${types.map(t =>
      `<a class="chip ${t === type ? 'on' : ''}" href="#/s/${encodeURIComponent(name)}/${encodeURIComponent(t)}">${esc(t)}</a>`).join('')}</div>` : ''}
    <div class="grid">${shown.map(cardHtml).join('')}</div>`;
}

function viewProduct(id, sku) {
  const c = catalog.find(x => x.id === id);
  if (!c) return `<p>Товар не найден.</p>`;
  const v = c.variants.find(x => x.sku === sku) || c.variants[0];
  const links = [['Тех. карта', v.tech], ['Схема установки', v.scheme], ['3D модель', v.model3d], ['Страница на сайте', v.url]].filter(l => l[1]);
  return `<a class="back" href="#/s/${encodeURIComponent(c.series)}">← ${esc(c.series)}</a>
  <div class="product">
    <div class="gallery">
      <div class="big">${mainImg(v) ? `<img id="big" src="${esc(mainImg(v))}" alt="">` : '<span>Нет фото</span>'}</div>
      ${v.img.length > 1 ? `<div class="thumbs">${v.img.map(u => `<img data-src="${esc(u)}" src="${esc(sized(u, 'thumb_'))}" alt="">`).join('')}</div>` : ''}
    </div>
    <div class="info">
      <div class="m up">${esc(c.series)} · ${esc(c.type)}</div>
      <h1>${esc(c.title)}</h1>
      <div class="sku">Арт. ${esc(v.sku)}</div>
      <div class="price">${rub(v.price)} ₽</div>
      <div class="m">${v.stock > 0 ? `В наличии: ${v.stock} шт.` : 'Под заказ'}</div>
      ${c.variants.length > 1 || v.color ? `<div class="label">Цвет: <b>${esc(v.color || '—')}</b></div>
      <div class="colors">${c.variants.map(x => `<a href="#/p/${encodeURIComponent(c.id)}/${encodeURIComponent(x.sku)}" class="${x.sku === v.sku ? 'on' : ''}" title="${esc(x.color)}">
        ${swatch(x)}<span>${esc(x.code || x.sku)}</span><small>${rub(x.price)}</small><small class="${x.stock > 0 ? 'in' : ''}">${x.stock > 0 ? x.stock + ' шт.' : 'заказ'}</small></a>`).join('')}</div>` : ''}
      <div class="add"><input id="qty" type="number" min="1" value="1" inputmode="numeric" aria-label="Количество">
        <button class="btn" id="add" data-sku="${esc(v.sku)}">Добавить в КП</button></div>
      ${Object.keys(v.specs).length ? `<dl class="specs">${Object.entries(v.specs).map(([k, val]) => `<dt>${esc(k)}</dt><dd>${esc(val)}</dd>`).join('')}</dl>` : ''}
      ${links.length ? `<div class="links">${links.map(([t, u]) => `<a class="btn ghost" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`).join('')}</div>` : ''}
    </div>
  </div>`;
}

function kpLines() {
  return kp.map(l => { const hit = bySku.get(l.sku); return hit && { ...l, card: hit.card, v: hit.v }; }).filter(Boolean);
}

function viewKp() {
  const lines = kpLines();
  const t = totals(lines.map(l => ({ price: l.v.price, qty: l.qty })), details.discount);
  const f = (k, label, type = 'text') => `<label>${label}<input data-d="${k}" type="${type}" value="${esc(details[k] ?? '')}"></label>`;
  return `<h2>Коммерческое предложение</h2>
  ${lines.length ? `<div class="kp">${lines.map((l, i) => `<div class="row">
      <div class="ph">${mainImg(l.v) ? `<img src="${esc(sized(mainImg(l.v), 'thumb_'))}" alt="">` : ''}</div>
      <div class="d"><a href="#/p/${encodeURIComponent(l.card.id)}/${encodeURIComponent(l.v.sku)}">${esc(l.card.title)}</a>
        <div class="m">${esc(l.v.sku)}${l.v.color ? ' · ' + esc(l.v.color) : ''}</div>
        <div class="m">${rub(l.v.price)} ₽ × ${l.qty} = <b>${rub(l.v.price * l.qty)} ₽</b></div></div>
      <div class="q"><button data-dq="${i}" data-n="-1" aria-label="Меньше">−</button><span>${l.qty}</span><button data-dq="${i}" data-n="1" aria-label="Больше">+</button>
        <button class="x" data-rm="${i}" aria-label="Удалить">✕</button></div></div>`).join('')}</div>
    <div class="total">${t.discount ? `<div>Сумма: ${rub(t.sum)} ₽ · скидка ${t.discount}%: −${rub(t.off)} ₽</div>` : ''}<div class="big">Итого: ${rub(t.total)} ₽</div></div>
    <div class="form">${f('customer', 'Получатель')}${f('project', 'Объект')}${f('discount', 'Скидка, %', 'number')}${f('manager', 'Менеджер')}${f('phone', 'Телефон', 'tel')}
      <label>Комментарий<textarea data-d="note">${esc(details.note ?? '')}</textarea></label></div>
    <div class="actions"><button class="btn" id="pdf">Сформировать PDF</button><button class="btn ghost" id="clear">Очистить</button></div>
    <p class="m" id="status" role="status"></p>`
    : `<p>КП пусто. Откройте товар и нажмите «Добавить в КП».</p><a class="btn" href="#/">К каталогу</a>`}`;
}

async function bytesOf(url) {
  try { const r = await fetch(url); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch { return null; }
}

async function makePdf() {
  const status = $('#status'), btn = $('#pdf');
  btn.disabled = true; status.textContent = 'Загружаю фото и формирую PDF…';
  try {
    const lines = kpLines();
    const [font, logo, ...imgs] = await Promise.all([bytesOf('fonts/Inter-Quote.ttf'), bytesOf('img/logo-white.png'),
      ...lines.map(l => mainImg(l.v) ? bytesOf(sized(mainImg(l.v), 'medium_')) : null)]);
    if (!font) throw new Error('Не удалось загрузить шрифт.');
    const pdf = await createQuote(lines.map((l, i) => ({ title: l.card.title, sku: l.v.sku, color: l.v.color, price: l.v.price, qty: l.qty, imgBytes: imgs[i] })), details, font, logo);
    await sharePdf(pdf);
    status.textContent = `Готово: ${pdf.filename}${imgs.some(x => !x) ? ' (часть фото не загрузилась — нет интернета?)' : ''}`;
  } catch (e) {
    if (e?.name !== 'AbortError' && !/cancel/i.test(e?.message)) status.textContent = 'Ошибка: ' + (e?.message || e);
    else status.textContent = '';
  } finally { btn.disabled = false; }
}

async function sharePdf({ bytes, filename }) {
  if (Capacitor.isNativePlatform()) {
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const { uri } = await Filesystem.writeFile({ path: filename, data: btoa(bin), directory: Directory.Cache });
    await Share.share({ title: 'Коммерческое предложение HAPA', files: [uri] });
    return;
  }
  const file = new File([bytes], filename, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], title: filename });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: filename });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

function render() {
  const [, view, a, b] = location.hash.split('/').map(decodeURIComponent);
  $('#back').hidden = !view;
  const q = $('#search').value;
  const main = $('#main');
  main.innerHTML = view === 's' ? viewSeries(a, b) : view === 'p' ? viewProduct(a, b) : view === 'kp' ? viewKp() : viewHome(q);
  if (view !== 'p' || !b) window.scrollTo(0, 0);
}

document.addEventListener('click', e => {
  const t = e.target.closest('button, img[data-src]');
  if (!t) return;
  if (t.dataset.src) { $('#big').src = t.dataset.src; return; }
  if (t.id === 'add') {
    const qty = Math.max(1, parseInt($('#qty').value, 10) || 1), line = kp.find(l => l.sku === t.dataset.sku);
    line ? line.qty += qty : kp.push({ sku: t.dataset.sku, qty });
    saveKp(); t.textContent = 'Добавлено ✓'; setTimeout(() => { t.textContent = 'Добавить в КП'; }, 1200);
  } else if (t.dataset.dq) { const l = kp[t.dataset.dq]; l.qty = Math.max(1, l.qty + Number(t.dataset.n)); saveKp(); render(); }
  else if (t.dataset.rm) { kp.splice(t.dataset.rm, 1); saveKp(); render(); }
  else if (t.id === 'clear') { if (confirm('Очистить КП?')) { kp = []; saveKp(); render(); } }
  else if (t.id === 'pdf') makePdf();
});
document.addEventListener('input', e => {
  const k = e.target.dataset.d;
  if (k) { details[k] = e.target.value; store.set('hapa.details', details); if (k === 'discount') { const at = e.target.selectionStart; render(); const el = $('[data-d=discount]'); el.focus(); try { el.setSelectionRange(at, at); } catch { /* number inputs */ } } }
  if (e.target.id === 'search') { if (location.hash && location.hash !== '#/') location.hash = '#/'; else render(); }
});
window.addEventListener('hashchange', render);
const goBack = () => (history.length > 1 ? history.back() : (location.hash = '#/'));
$('#back').addEventListener('click', goBack);
// Android system Back: previous screen, leave the app only from the first screen.
if (Capacitor.isNativePlatform()) App.addListener('backButton', ({ canGoBack }) => (canGoBack ? history.back() : App.exitApp()));

(async () => {
  try {
    // The app ships a copy of the catalog; the published site has the one refreshed daily from hapa.su.
    const fresh = Capacitor.isNativePlatform()
      ? await fetch(LIVE_CATALOG, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null) : null;
    const data = fresh || await (await fetch('catalog.json', { cache: 'no-cache' })).json();
    catalog = data.cards; updated = data.updated;
    for (const card of catalog) for (const v of card.variants) bySku.set(v.sku, { card, v });
    kp = kp.filter(l => bySku.has(l.sku));
  } catch (e) { $('#main').innerHTML = `<p>Не удалось загрузить каталог: ${esc(e.message)}</p>`; return; }
  saveKp(); render();
})();
