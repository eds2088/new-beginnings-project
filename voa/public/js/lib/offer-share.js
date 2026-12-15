// offer-share.js — text shared for one flight (Web Share API / WhatsApp / copy). Pure.
//   offerShareText(offer, {url, price, t}) -> string
// `price` is the formatted price (money()), `t` the i18n function (defaults to the pt-BR fallback).
const id = (k, fb, vars) => String(fb).replace(/\{(\w+)\}/g, (m, x) => (vars && x in vars ? vars[x] : m));

export function route(o) {
  const seg = o?.segments || [];
  const from = seg[0]?.from, to = seg.at(-1)?.to || o?.destination;
  return [from, to].filter(Boolean).join(' → ');
}

export function offerShareText(o, { url = '', price = '', t = id } = {}) {
  const parts = [];
  const r = route(o);
  const name = o?.name ? `${o.name}${o.country ? ', ' + o.country : ''}` : '';
  parts.push(t('share.flightLine', '✈️ {route} por {price}', { route: name || r || o?.destination || '', price }));
  const bits = [];
  if (o?.airline) bits.push(o.airline);
  const dep = o?.segments?.[0]?.depart;
  if (dep) bits.push(String(dep).replace(/^(\d{4})-(\d{2})-(\d{2})\s*/, '$3/$2 '));
  else if (o?.date) bits.push(String(o.date).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') + (o.back ? ' → ' + String(o.back).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') : ''));
  if (Number.isFinite(o?.stops)) bits.push(o.stops === 0 ? t('share.direct', 'direto') : (o.stops === 1 ? t('share.stops.one', '{n} conexão', { n: o.stops }) : t('share.stops', '{n} conexões', { n: o.stops })));
  if (bits.length) parts.push(bits.join(' · '));
  parts.push(t('share.found', 'Achei no Voa — confira o preço antes de comprar:'));
  if (url) parts.push(url);
  return parts.join('\n');
}

export const whatsappUrl = text => 'https://wa.me/?text=' + encodeURIComponent(text);
