// Soupscripción nueva y regalos: a qué Product de Stripe va cada cobro y los códigos de regalo.
// Vercel no publica los archivos de api/ que empiezan con "_": esto no es una ruta.
import { randomInt } from 'node:crypto';
import settings from '../../src/content/settings.json' with { type: 'json' };
import products from '../../src/content/products.json' with { type: 'json' };
import { isTestMode } from './catalog.js';

type ClubProduct = 'subscription' | 'gift' | 'shipping';

// Live: los IDs que Omar pega en settings.json. Test: los escribe scripts/stripe-test-club.mjs.
export function clubProductId(kind: ClubProduct): string {
  const products = (settings as any).clubStripeProducts || {};
  const id = isTestMode() ? products[`${kind}Test`] : products[kind];
  if (!id) throw new Error(`Falta clubStripeProducts.${kind}${isTestMode() ? 'Test' : ''} en settings.json`);
  return id;
}

// Código de regalo: SOPA-XXXXXX, sin letras que se confunden (0/O, 1/I/L). 31^6 ≈ 887 millones.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const GIFT_CODE_RE = /^SOPA-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
export function newGiftCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return `SOPA-${code}`;
}

// Metadata de Stripe: máximo 500 caracteres por valor.
export const meta = (v: unknown, max = 490) => String(v ?? '').trim().slice(0, max);

// Sopas de la primera entrega que manda el navegador ([{ id, quantity }]), revisadas contra products.json:
// solo sopas individuales a la venta y justo `size` en total. Devuelve el texto para la metadata
// ("Mega verde x2 | Betabespelta x4") o "Que Ondo escoja"; null si no cuadra.
export function readFirstSoups(items: unknown, size: number, ondoChooses: boolean): string | null {
  if (ondoChooses) return 'Que Ondo escoja';
  if (!Array.isArray(items) || !items.length) return null;
  const counts = new Map<string, number>();
  for (const item of items as any[]) {
    const product: any = (products as any[]).find(p => p._id === item?.id);
    const qty = Number(item?.quantity);
    if (!product || product.isBox || product.soldOut || product.excludeFromFunnel || !Number.isInteger(qty) || qty < 1) return null;
    counts.set(product._id, (counts.get(product._id) || 0) + qty);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (total !== size) return null;
  return meta([...counts].map(([id, n]) => {
    const p: any = (products as any[]).find(x => x._id === id);
    return `${p.title?.es || p.slug} x${n}`;
  }).join(' | '));
}
