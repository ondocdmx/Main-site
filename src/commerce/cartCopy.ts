// Textos del carrito que dependen del resultado de priceCart(). Puros, para poder probarlos.
import type { CartNudge, CartPricing } from './priceCart.js';
import { COMMERCE } from './config.js';
import { cutoffFor, formatDeliveryDate } from './delivery.js';

type Lang = 'es' | 'en';

// "$1,060" sin centavos; "$387.50" solo cuando hay centavos.
export function formatMXN(cents: number): string {
  const pesos = cents / 100;
  const decimals = cents % 100 === 0 ? 0 : 2;
  return `$${pesos.toLocaleString('es-MX', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// "3 sopas" / "1 caja y 2 sopas" (barra del carrito y título del carrito)
export function cartCountLabel(p: Pick<CartPricing, 'soupCount' | 'itemCount'>, lang: Lang = 'es'): string {
  const boxes = p.itemCount - p.soupCount;
  const parts = lang === 'es'
    ? [boxes ? plural(boxes, 'caja', 'cajas') : '', p.soupCount || !boxes ? plural(p.soupCount, 'sopa', 'sopas') : '']
    : [boxes ? plural(boxes, 'box', 'boxes') : '', p.soupCount || !boxes ? plural(p.soupCount, 'soup', 'soups') : ''];
  return parts.filter(Boolean).join(lang === 'es' ? ' y ' : ' and ');
}

// "Tu carrito · 3 sopas" / "Tu carrito · 1 caja y 2 sopas"
export function cartTitle(p: Pick<CartPricing, 'soupCount' | 'itemCount'>, lang: Lang = 'es'): string {
  return `${lang === 'es' ? 'Tu carrito' : 'Your cart'} · ${cartCountLabel(p, lang)}`;
}

// "1 sopa de regalo" / "2 sopas de regalo" (carrito y totales)
export function freeSoupLabel(n: number, lang: Lang = 'es'): string {
  return lang === 'es' ? `${plural(n, 'sopa', 'sopas')} de regalo` : `${plural(n, 'free soup', 'free soups')}`;
}

// Mensaje sobre la barra de progreso: primero el envío gratis (por monto), luego "Lleva 11, paga 10".
export function progressMessage(p: CartPricing, lang: Lang = 'es'): string {
  const on = COMMERCE.freeSoupEvery > 0;
  if (!p.freeShippingReason) {
    const oneSoup = p.itemCount > 0 && p.amountToFreeShipping <= COMMERCE.cheapestSoupPrice;
    if (lang === 'en') return oneSoup ? 'Add 1 more soup for free shipping' : `${formatMXN(p.amountToFreeShipping)} to go for free shipping`;
    return oneSoup ? 'Agrega 1 sopa más y tu envío es gratis' : `Te faltan ${formatMXN(p.amountToFreeShipping)} para envío gratis`;
  }
  if (p.freeSoups > 0) {
    return lang === 'es' ? `Tienes envío gratis y ${freeSoupLabel(p.freeSoups)}` : `You have free shipping and ${freeSoupLabel(p.freeSoups, 'en')}`;
  }
  const toFree = on ? p.soupsToFreeSoup : 0;
  if (lang === 'en') return toFree ? `You have free shipping. ${toFree} more and one soup is on us` : 'You have free shipping';
  if (!toFree) return 'Ya tienes envío gratis';
  return `Ya tienes envío gratis. ${toFree === 1 ? 'Te falta 1' : `Te faltan ${toFree}`} para una sopa de regalo`;
}

// Aviso "te falta poco" (tienda y aviso al agregar): "Agrega 1 sopa más y tu envío es gratis"
export function nudgeMessage(nudge: CartNudge, lang: Lang = 'es'): string {
  if (!nudge) return '';
  if (nudge.type === 'freeShipping') return lang === 'es' ? 'Agrega 1 sopa más y tu envío es gratis' : 'Add 1 more soup for free shipping';
  const n = nudge.count;
  return lang === 'es'
    ? `Agrega ${n === 1 ? '1 sopa más' : `${n} sopas más`} y una va por nuestra cuenta`
    : `Add ${n === 1 ? '1 more soup' : `${n} more soups`} and one's on us`;
}

// Línea bajo el precio de la caja: "+ envío, o gratis si agregas 1 sopa". Vacío si la caja sola ya llega.
export function boxShippingNote(boxPriceCents: number, lang: Lang = 'es'): string {
  const gap = COMMERCE.freeShippingMinAmount - boxPriceCents;
  if (gap <= 0) return '';
  // Caja + 1 sopa = envío gratis (freeShippingBoxPlusSoup); sin esa regla, las sopas que faltan para el mínimo.
  const n = COMMERCE.freeShippingBoxPlusSoup ? 1 : Math.ceil(gap / COMMERCE.cheapestSoupPrice);
  return lang === 'es'
    ? `+ envío, o gratis si agregas ${n === 1 ? '1 sopa' : `${n} sopas`}`
    : `+ shipping, or free if you add ${n === 1 ? '1 soup' : `${n} soups`}`;
}

export type CheckoutBlocker = 'slot' | 'postal' | 'outOfZone' | 'slotAndPostal' | null;

// Por qué el botón de pagar está desactivado (null = se puede pagar).
export function checkoutBlocker(state: { slot: string | null; postalValid: boolean; postalInZone: boolean }): CheckoutBlocker {
  if (state.postalValid && !state.postalInZone) return 'outOfZone';
  if (!state.slot && !state.postalValid) return 'slotAndPostal';
  if (!state.slot) return 'slot';
  if (!state.postalValid) return 'postal';
  return null;
}

export function blockerMessage(b: CheckoutBlocker, lang: Lang = 'es'): string {
  const es = {
    slot: 'Elige una franja de entrega para continuar',
    postal: 'Escribe tu código postal para continuar',
    slotAndPostal: 'Elige una franja y escribe tu código postal para continuar',
    outOfZone: 'Aún no llegamos a tu código postal',
  };
  const en = {
    slot: 'Choose a delivery slot to continue',
    postal: 'Enter your postal code to continue',
    slotAndPostal: 'Choose a slot and enter your postal code to continue',
    outOfZone: "We don't deliver to your postal code yet",
  };
  return b ? (lang === 'es' ? es : en)[b] : '';
}

// Ficha de producto: "Pide hasta el domingo 23:59 y llega el lunes 2 de noviembre"
// (el minuto del corte aún cuenta, por eso "hasta el" y no "antes del")
export function deliveryPromise(iso: string, lang: Lang = 'es', short = false): string {
  const { day, time } = cutoffFor(iso, lang);
  return lang === 'es'
    ? `Pide hasta el ${day} ${time} y llega el ${formatDeliveryDate(iso, 'es', short)}`
    : `Order by ${day} ${time} and it arrives ${formatDeliveryDate(iso, 'en', short)}`;
}

// Barra de anuncio de la home: "Pide hasta el domingo 23:59 y llega el lunes 2 de nov · Envío gratis desde $725"
export function announcementText(iso: string, lang: Lang = 'es'): string {
  const ship = formatMXN(COMMERCE.freeShippingMinAmount);
  return `${deliveryPromise(iso, lang, true)} · ${lang === 'es' ? `Envío gratis desde ${ship}` : `Free shipping from ${ship}`}`;
}

// Ficha de producto: "Envío gratis desde $725 · Lleva 11, paga 10" (de settings.json)
export function offerLine(lang: Lang = 'es'): string {
  const ship = formatMXN(COMMERCE.freeShippingMinAmount);
  const every = COMMERCE.freeSoupEvery;
  const es = lang === 'es';
  const parts = [es ? `Envío gratis desde ${ship}` : `Free shipping from ${ship}`];
  if (every) parts.push(es ? `Lleva ${every}, paga ${every - 1}` : `Buy ${every}, pay for ${every - 1}`);
  return parts.join(' · ');
}
