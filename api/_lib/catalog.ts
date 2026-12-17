// Catálogo de Stripe para el carrito: a qué Product de Stripe apunta cada sopa y el cupón de la sopa de regalo.
// Vercel no publica los archivos de api/ que empiezan con "_": esto no es una ruta.
import { createHash } from 'node:crypto';
import type Stripe from 'stripe';

export interface CatalogProduct {
  _id: string;
  slug: string;
  stripePriceId?: string;
  stripeProductId?: string; // live, cuando no hay Price ID (ej. la caja veggie)
  stripeTestProductId?: string;
  isBox?: boolean;
}

export const isTestMode = (key = process.env.STRIPE_SECRET_KEY || '') => /^(sk|rk)_test_/.test(key);

// Una Preview de Vercel nunca cobra de verdad: con clave live, el checkout se niega.
export const PREVIEW_LIVE_KEY_ERROR = 'Esta Preview usa la clave live de Stripe. Pon la sk_test_ en Vercel (Preview) y vuelve a desplegar.';
export const isLiveKeyOnPreview = () => process.env.VERCEL_ENV === 'preview' && !isTestMode();

const productCache = new Map<string, Promise<string>>();

// Live: el Product sale de `stripeProductId` o, si no hay, del Price ID de products.json (las ventas siguen sumando por sopa).
// Test: Stripe en modo test tiene su propio catálogo; los IDs los escribe scripts/stripe-test-catalog.mjs.
export function stripeProductId(stripe: Stripe, product: CatalogProduct): Promise<string> {
  if (isTestMode()) {
    if (!product.stripeTestProductId) {
      return Promise.reject(new Error(`Falta stripeTestProductId para ${product.slug}: corre scripts/stripe-test-catalog.mjs`));
    }
    return Promise.resolve(product.stripeTestProductId);
  }
  if (product.stripeProductId) return Promise.resolve(product.stripeProductId);
  if (!product.stripePriceId) return Promise.reject(new Error(`Falta stripePriceId o stripeProductId para ${product.slug}`));
  const key = product.stripePriceId;
  if (!productCache.has(key)) {
    const lookup = stripe.prices.retrieve(key).then(price =>
      typeof price.product === 'string' ? price.product : price.product.id,
    );
    lookup.catch(() => productCache.delete(key)); // un error no se queda en caché
    productCache.set(key, lookup);
  }
  return productCache.get(key)!;
}

const couponCache = new Set<string>();

// Crea el cupón si no existe. El ID depende de su contenido: si cambia la lista de sopas o el %,
// sale un cupón nuevo (los cupones de Stripe no se pueden editar).
export async function ensureCoupon(stripe: Stripe, id: string, params: Stripe.CouponCreateParams): Promise<string> {
  if (couponCache.has(id)) return id;
  try {
    await stripe.coupons.retrieve(id);
  } catch (err: any) {
    if (err?.statusCode !== 404 && err?.code !== 'resource_missing') throw err;
    try {
      await stripe.coupons.create({ ...params, id });
    } catch (createErr: any) {
      if (createErr?.code !== 'resource_already_exists') throw createErr; // otra instancia lo creó a la vez
    }
  }
  couponCache.add(id);
  return id;
}

// "Lleva 11, paga 10": cupón en pesos por el precio de la(s) sopa(s) de regalo (lo calcula priceCart).
// Solo aplica a las sopas individuales: nunca a la caja ni al envío (los cupones no tocan las
// opciones de envío). Mismo importe y catálogo = mismo cupón; una sopa nueva lo rehace solo.
export async function freeSoupCouponId(stripe: Stripe, soups: CatalogProduct[], amountCents: number, freeSoups: number): Promise<string> {
  const productIds = [...new Set(await Promise.all(soups.filter(p => !p.isBox).map(p => stripeProductId(stripe, p))))].sort();
  const hash = createHash('sha256').update(`${amountCents}|${freeSoups}|${productIds.join(',')}`).digest('hex').slice(0, 10);
  return ensureCoupon(stripe, `ondo_free_soup_${amountCents}_${hash}`, {
    amount_off: amountCents,
    currency: 'mxn',
    duration: 'once',
    name: freeSoups === 1 ? 'Sopa de regalo' : `${freeSoups} sopas de regalo`,
    applies_to: { products: productIds },
  });
}

// Solo para tests: vacía las cachés entre casos.
export function resetCatalogCache() {
  productCache.clear();
  couponCache.clear();
}
