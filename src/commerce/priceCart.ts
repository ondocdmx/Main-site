// Motor de precios del carrito: la ÚNICA función que calcula subtotal, descuento, envío y total.
// Pura (sin red ni estado): la usan el carrito en el navegador y el servidor que crea el pago.
// Todo en centavos MXN.
import { COMMERCE, toCents, type CommerceConfig } from './config.js';

export interface PricedProduct {
  _id: string;
  price: number; // pesos, como en products.json
  isBox?: boolean;
}

export interface CartItem {
  product: PricedProduct;
  quantity: number;
}

// freeSoup = "Lleva 11, paga 10"; welcome = ONDOFIRST (10%). Nunca los dos.
export type DiscountType = 'freeSoup' | 'welcome' | null;
export type FreeShippingReason = 'minAmount' | 'boxPlusSoup' | null;

export interface PricedLine {
  productId: string;
  quantity: number;
  unitPrice: number;
  lineSubtotal: number;
  lineDiscount: number;
  lineTotal: number;
}

export interface CartPricing {
  soupCount: number; // sopas individuales (sin cajas)
  itemCount: number; // sopas + cajas (cada caja cuenta como 1)
  lines: PricedLine[];
  subtotal: number;
  discountType: DiscountType;
  discountPercent: number;
  discountAmount: number;
  shipping: number;
  total: number;
  freeShippingReason: FreeShippingReason;
  amountToFreeShipping: number; // centavos que faltan (subtotal antes de descuentos; con una caja sola, 1 sopa)
  freeSoups: number; // sopas de regalo en este carrito ("Lleva 11, paga 10")
  soupsToFreeSoup: number; // artículos que faltan para la siguiente sopa de regalo (0 = apagado)
}

// Porcentaje que recibe un producto según el descuento del pedido: solo la bienvenida es un %
// (aplica a todo, la caja incluida). La sopa de regalo no es un %: va en pesos, en su línea.
export function discountPercentFor(_product: PricedProduct, pricing: Pick<CartPricing, 'discountType' | 'discountPercent'>): number {
  return pricing.discountType === 'welcome' ? pricing.discountPercent : 0;
}

export function applyPercent(amount: number, percent: number): number {
  return amount - Math.round((amount * percent) / 100);
}

export function priceCart(
  items: CartItem[],
  options: { welcomeCode?: string } = {},
  config: CommerceConfig = COMMERCE,
): CartPricing {
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new Error(`Cantidad inválida para ${item.product._id}`);
    }
  }
  const filled = items.filter(item => item.quantity > 0);

  const soupCount = filled.reduce((n, i) => n + (i.product.isBox ? 0 : i.quantity), 0);
  const boxCount = filled.reduce((n, i) => n + (i.product.isBox ? i.quantity : 0), 0);
  const itemCount = soupCount + boxCount;

  // "Lleva 11, paga 10": por cada 11 artículos, la sopa individual más barata va gratis
  // (floor(artículos / 11)). La caja cuenta como 1 artículo, pero nunca es la de regalo.
  const every = config.freeSoupEvery;
  const freeSoups = every > 0 ? Math.min(Math.floor(itemCount / every), soupCount) : 0;
  // Un solo descuento por pedido: la sopa de regalo gana a la bienvenida.
  const code = (options.welcomeCode || '').trim().toUpperCase();
  const welcomeApplies = freeSoups === 0 && itemCount > 0 && code !== '' && code === config.welcomeCode.toUpperCase();
  const discountType: DiscountType = freeSoups > 0 ? 'freeSoup' : welcomeApplies ? 'welcome' : null;
  const discountPercent = welcomeApplies ? config.welcomePercent : 0;

  // Sopas de regalo: a las líneas más baratas primero (a igual precio, en el orden del carrito).
  const freeUnits = new Map<string, number>();
  let left = freeSoups;
  for (const { product, quantity } of filled.filter(i => !i.product.isBox).sort((a, b) => a.product.price - b.product.price)) {
    if (left === 0) break;
    const n = Math.min(left, quantity);
    freeUnits.set(product._id, (freeUnits.get(product._id) || 0) + n);
    left -= n;
  }

  const lines: PricedLine[] = filled.map(({ product, quantity }) => {
    const unitPrice = toCents(product.price);
    const lineSubtotal = unitPrice * quantity;
    const afterFree = lineSubtotal - unitPrice * (freeUnits.get(product._id) || 0);
    const lineTotal = applyPercent(afterFree, discountPercentFor(product, { discountType, discountPercent }));
    return { productId: product._id, quantity, unitPrice, lineSubtotal, lineDiscount: lineSubtotal - lineTotal, lineTotal };
  });

  const subtotal = lines.reduce((n, l) => n + l.lineSubtotal, 0);
  const discountAmount = lines.reduce((n, l) => n + l.lineDiscount, 0);

  // Envío gratis por monto, contado ANTES de descuentos: usar ONDOFIRST no quita el envío gratis.
  // Excepción (Omar, dic 2026): una caja + al menos 1 sopa individual va gratis aunque no llegue al mínimo.
  const boxPlusSoup = config.freeShippingBoxPlusSoup && boxCount > 0 && soupCount > 0;
  const freeShippingReason: FreeShippingReason = itemCount === 0 ? null
    : subtotal >= config.freeShippingMinAmount ? 'minAmount' : boxPlusSoup ? 'boxPlusSoup' : null;
  const shipping = itemCount === 0 || freeShippingReason ? 0 : config.shippingFee;
  const gap = Math.max(0, config.freeShippingMinAmount - subtotal);
  // Con una caja sola, lo que falta es 1 sopa (la más barata), no el resto hasta el mínimo.
  const amountToFreeShipping = freeShippingReason ? 0
    : config.freeShippingBoxPlusSoup && boxCount > 0 ? Math.min(gap, config.cheapestSoupPrice) : gap;

  return {
    soupCount,
    itemCount,
    lines,
    subtotal,
    discountType,
    discountPercent,
    discountAmount,
    shipping,
    total: subtotal - discountAmount + shipping,
    freeShippingReason,
    amountToFreeShipping,
    freeSoups,
    soupsToFreeSoup: every > 0 ? every - (itemCount % every) : 0,
  };
}

export type CartNudge = { type: 'freeShipping' | 'freeSoup'; count: number } | null;

// Aviso en la tienda cuando falta poco para un beneficio: envío gratis cuando cualquier sopa
// cierra la diferencia (1 sopa de distancia); la sopa de regalo desde 8 artículos (faltan 1 a 3).
export function cartNudge(pricing: CartPricing, config: CommerceConfig = COMMERCE): CartNudge {
  if (pricing.itemCount > 0 && pricing.amountToFreeShipping > 0 && pricing.amountToFreeShipping <= config.cheapestSoupPrice) {
    return { type: 'freeShipping', count: 1 };
  }
  const toFree = pricing.soupsToFreeSoup;
  if (pricing.itemCount > 0 && toFree >= 1 && toFree <= 3) return { type: 'freeSoup', count: toFree };
  return null;
}
