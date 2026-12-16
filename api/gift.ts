import Stripe from 'stripe';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { findSlot, isPostalInZone, nextDeliveryDate, upcomingDeliveryDates } from '../src/commerce/delivery.js';
import { GIFT_OPTIONS } from '../src/commerce/plans.js';
import { GIFT_CODE_RE, meta, readFirstSoups } from './_lib/club.js';
import { isTestMode } from './_lib/catalog.js';
import { giftActivationOps, giftFromMetadata, type Gift } from './_lib/clubRecords.js';
import { runSheetOps } from './_lib/sheet.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as any,
});

// /regala/activar. GET ?code=SOPA-XXXXXX: el regalo (sin teléfonos ni correos) para armar la página.
// POST: la persona que lo recibe lo activa: sus sopas de la primera entrega, dirección y franja.
// El regalo vive en la metadata del pago de Stripe (lo crea api/create-gift-checkout.ts); al activarlo se
// escriben las entregas en la hoja y el pago queda marcado gift_status=activado (no se activa dos veces).
// En modo test, SOPA-PRUEBA es un regalo de ejemplo que no escribe nada (para revisar la página).
export const DEMO_CODE = 'SOPA-PRUEBA';
const FIRST_CHOICES = 6;

function demoGift(): Gift {
  const first = upcomingDeliveryDates(2)[1];
  return giftFromMetadata({
    gift_code: DEMO_CODE, gift_status: 'pagado', plan_id: 'quincenal6', frequency: 'quincenal', soups_per_delivery: '6', months: '3',
    deliveries: '6', first_delivery: first, recipient_name: 'Carolina', giver_name: 'Ana', recipient_postal: '06700',
    message: 'Para que tus noches de trabajo sepan a casa.', tastes: '',
  });
}

// Pago del regalo por código. La búsqueda de Stripe tarda hasta ~1 minuto en ver un pago nuevo.
async function findGift(code: string): Promise<{ gift: Gift; intentId: string | null; paidAt: number } | null> {
  if (code === DEMO_CODE && isTestMode()) return { gift: demoGift(), intentId: null, paidAt: Math.floor(Date.now() / 1000) };
  const found = await stripe.paymentIntents.search({ query: `metadata['gift_code']:'${code}' AND status:'succeeded'`, limit: 1 });
  const intent = found.data[0];
  if (!intent || intent.metadata?.kind !== 'gift') return null;
  return { gift: giftFromMetadata(intent.metadata as any), intentId: intent.id, paidAt: intent.created };
}

// Plazo de activación (giftOptions.activationDays, 60): pasado ese tiempo desde el pago ya no se activa en la página;
// la persona nos escribe por WhatsApp y Ondo decide.
export function isExpired(paidAt: number, now: Date = new Date()): boolean {
  return now.getTime() / 1000 > paidAt + GIFT_OPTIONS.activationDays * 86_400;
}

// Lunes que se pueden escoger: los próximos, más el que eligió quien regaló si aún no cierra.
export function firstChoices(gift: Gift, now: Date = new Date()): string[] {
  const next = upcomingDeliveryDates(FIRST_CHOICES, now);
  return gift.firstDelivery >= nextDeliveryDate(now) && !next.includes(gift.firstDelivery) ? [gift.firstDelivery, ...next].sort() : next;
}

const readCode = (v: unknown) => String(v || '').trim().toUpperCase();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const b = req.method === 'POST' ? req.body || {} : {};
  const code = readCode(req.method === 'GET' ? req.query.code : b.code);
  if (!GIFT_CODE_RE.test(code) && code !== DEMO_CODE) {
    res.status(400).json({ error: 'code' });
    return;
  }

  let found;
  try {
    found = await findGift(code);
  } catch (err: any) {
    console.error('gift (buscar):', err?.message);
    res.status(500).json({ error: 'server' });
    return;
  }
  if (!found) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const { gift, intentId, paidAt } = found;
  const activated = gift.status === 'activado';
  const expired = !activated && isExpired(paidAt);

  if (req.method === 'GET') {
    res.json({
      code: gift.code, activated, expired, recipientName: gift.recipientName, giverName: gift.giverName, message: gift.message,
      soups: gift.soups, frequency: gift.frequency, months: gift.months, deliveries: gift.deliveries,
      firstDelivery: gift.firstDelivery, choices: firstChoices(gift), postal: gift.recipientPostal, demo: !intentId,
    });
    return;
  }

  if (activated) {
    res.status(409).json({ error: 'already_active' });
    return;
  }
  if (expired) {
    res.status(410).json({ error: 'expired' });
    return;
  }
  const choices = firstChoices(gift);
  const firstDelivery = String(b.firstDelivery || '');
  if (!choices.includes(firstDelivery)) {
    res.status(409).json({ error: 'first_delivery_changed', choices });
    return;
  }
  const firstSoups = readFirstSoups(b.firstSoups, gift.soups, b.ondoChooses === true);
  if (!firstSoups) {
    res.status(400).json({ error: 'soups' });
    return;
  }
  const phone = String(b.phone || '').replace(/\D/g, '');
  const postal = String(b.postal || '');
  const slot = findSlot(String(b.slot || ''));
  const fullName = meta(b.fullName, 120);
  const street = meta(b.street, 200);
  const hood = meta(b.hood, 120);
  if (!fullName || phone.length < 10 || phone.length > 13 || !street || !hood || !slot) {
    res.status(400).json({ error: 'address' });
    return;
  }
  if (!isPostalInZone(postal)) {
    res.status(400).json({ error: 'postal' });
    return;
  }
  if (b.optIn !== true) {
    res.status(400).json({ error: 'opt_in' });
    return;
  }

  const { ops, dates } = giftActivationOps(gift, {
    firstDelivery, firstSoups, taste: meta(b.taste, 60), allergies: meta(b.allergies, 200), fullName, phone, street, hood, postal,
    notes: meta(b.notes, 200), slot: slot.label, optIn: true, email: gift.recipientEmail,
  }, new Date());

  if (!intentId) { // regalo de ejemplo (modo test): no escribe nada
    res.json({ ok: true, firstDelivery, dates, demo: true });
    return;
  }
  try {
    // Primero la hoja: si falla, el regalo sigue sin activar y se puede reintentar.
    await runSheetOps(ops);
    await stripe.paymentIntents.update(intentId, {
      metadata: { gift_status: 'activado', activated_at: new Date().toISOString(), first_delivery: firstDelivery, delivery_dates: dates.join(',') },
    });
    res.json({ ok: true, firstDelivery, dates });
  } catch (err: any) {
    console.error('gift (activar):', err?.message);
    res.status(500).json({ error: 'server' });
  }
}
