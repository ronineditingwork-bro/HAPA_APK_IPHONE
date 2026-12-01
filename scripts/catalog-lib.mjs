// Turns the hapa.su marketplace export (one row per colour variant) into cards grouped by series.
const P = 'Параметр: ';
const SPEC_KEYS = ['Тип смесителя', 'Тип монтажа', 'Материал', 'Высота, см', 'Длина излива, см', 'Длина шланга, см',
  'Количество режимов', 'Цвет шланга', 'Материал шланга', 'Артикул встраиваемой части', 'Гарантия', 'Дополнительно'];

const text = v => String(v ?? '').trim();
const num = v => {
  const n = Number(text(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

// "BGM.PVD - Ганметал брашированный PVD" -> { code: 'BGM.PVD', name: 'Ганметал брашированный PVD' }
export function parseColor(raw) {
  const s = text(raw);
  if (!s) return null;
  const m = s.match(/^([A-Z0-9.]+)\s*(?:-\s*)?(.*)$/);
  return m ? { code: m[1], name: m[2] || m[1] } : { code: s, name: s };
}

// Article without the colour suffix: C35.0001.BBS -> C35.0001, Y35.0001.BGMPVD -> Y35.0001
export function baseArticle(sku, color) {
  if (!color) return sku;
  for (const suf of [color.code, color.code.replace(/\./g, '')]) {
    if (sku.toUpperCase().endsWith('.' + suf.toUpperCase())) return sku.slice(0, -suf.length - 1);
  }
  const i = sku.lastIndexOf('.');
  return i > 0 ? sku.slice(0, i) : sku;
}

// "Смеситель ... C35 (цвет - латунь браш. BBS) C35.0001.BBS" -> "Смеситель ... C35"
export function cleanTitle(name, sku) {
  let t = text(name).replace(/\s*\(цвет[^)]*\)/gi, '').replace(/#+$/, '');
  if (sku) t = t.split(sku).join('');
  return t.replace(/\s{2,}/g, ' ').replace(/[\s,/]+$/, '').trim();
}

export function buildCatalog(rows) {
  const cards = new Map();
  for (const r of rows) {
    const sku = text(r['Артикул']);
    const price = num(r['Цена продажи']);
    if (!sku || !price) continue;
    const color = parseColor(r[P + 'Цвет']);
    const series = text(r[P + 'Коллекция']) || 'Другое';
    const key = series + '|' + baseArticle(sku, color);
    let card = cards.get(key);
    if (!card) {
      card = {
        id: baseArticle(sku, color),
        series,
        type: text(r[P + 'Виды товаров']) || text(r[P + 'Тип изделия']) || 'Другое',
        title: cleanTitle(r['Название товара или услуги'], sku) || sku,
        variants: [],
      };
      cards.set(key, card);
    }
    const specs = {};
    for (const k of SPEC_KEYS) {
      const v = text(r[P + k]);
      if (v) specs[k] = v.replace(/\.0$/, '');
    }
    card.variants.push({
      sku,
      color: color?.name || '',
      code: color?.code || '',
      price,
      stock: num(r['Остаток']),
      img: text(r['Изображения']).split(/\s+/).filter(u => u.startsWith('http')),
      url: text(r['URL']),
      tech: text(r[P + 'Тех. карта изделия']),
      scheme: text(r[P + 'Схема установки']),
      model3d: text(r[P + '3D модель']),
      specs,
    });
  }
  const list = [...cards.values()];
  for (const c of list) c.variants.sort((a, b) => a.price - b.price || a.code.localeCompare(b.code));
  list.sort((a, b) => a.series.localeCompare(b.series) || a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
  return list;
}
