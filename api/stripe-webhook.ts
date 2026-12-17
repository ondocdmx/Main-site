import Stripe from 'stripe';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { buildOrderRecord, type OrderRecord } from './_lib/orders.js';
import { markTestOrder, postToSheet, runSheetOps } from './_lib/sheet.js';
import {
  giftFromMetadata, giftPaidOps, subscriberFromSession, subscriberMetadata, subscriptionRenewalOps, subscriptionStartOps,
  subscriptionStatusOps,
} from './_lib/clubRecords.js';
import { giftEmail, giftQrBase64 } from './_lib/giftEmail.js';
import { promotionCodeIds, welcomeUsedOps } from './_lib/welcome.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as any,
});

// Stripe firma el cuerpo tal cual llega: hay que leerlo sin que Vercel lo convierta en JSON.
export const config = { api: { bodyParser: false } };

const HANDLED = new Set([
  'checkout.session.completed', // tarjeta: pagado; OXXO: ficha emitida (aún sin pagar)
  'checkout.session.async_payment_succeeded', // OXXO pagado
  'checkout.session.async_payment_failed', // OXXO vencido sin pagar
  'invoice.paid', // soupscripción nueva: cada renovación (cada 4 semanas)
  'customer.subscription.deleted', // soupscripción nueva: cancelada
]);

// En Vercel, leer req.body lo convierte en JSON (y se pierde el texto firmado): se lee el stream
// directamente. Solo si alguien ya lo consumió (express.raw en server.ts) se usa req.body.
async function readRawBody(req: VercelRequest): Promise<Buffer> {
  const stream = req as any;
  if (stream.readable && !stream.readableEnded && typeof stream[Symbol.asyncIterator] === 'function') {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    return Buffer.concat(chunks);
  }
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body);
  throw new Error('No se pudo leer el cuerpo del webhook');
}

// Manda el pedido a la hoja "Pedidos" (Apps Script). La hoja actualiza la fila por session_id
// y manda el correo de revisión una sola vez.
// En modo test va marcado como prueba (la idempotencia sigue usando el estado sin marca).
const saveOrder = (order: OrderRecord) => postToSheet({ order: markTestOrder(order) });

// Regalo pagado: fila en Regalos, tarjeta (con QR) al comprador, aviso a Ondo. Reintentar es seguro:
// la fila se actualiza por código y cada correo sale una sola vez (pestaña Correos).
async function recordGift(session: Stripe.Checkout.Session) {
  if (session.payment_status !== 'paid') return { ignored: 'gift_unpaid' };
  const gift = giftFromMetadata(session.metadata as any);
  const email = giftEmail(gift, session.customer_details?.name || '');
  await runSheetOps(giftPaidOps(session, { ...email, qrBase64: await giftQrBase64(gift) }, new Date()));
  return { gift: gift.code };
}

// Código de bienvenida usado → su fila en "Bienvenida" pasa a "usado". Informativo: si falla, no se reintenta
// el pedido por esto (Stripe ya cuenta el uso del código).
async function recordWelcomeUse(session: any) {
  try {
    const ids = promotionCodeIds(session);
    if (!ids.length) return;
    const codes = await Promise.all(ids.map(id => stripe.promotionCodes.retrieve(id)));
    const ops = welcomeUsedOps(session.id, codes, new Date());
    if (ops.length) await runSheetOps(ops);
  } catch (err: any) {
    console.error('stripe-webhook (bienvenida):', err?.message);
  }
}

// Alta de la soupscripción nueva: hoja y datos de entrega copiados a la suscripción (para los cobros siguientes).
async function recordSubscriptionStart(eventSession: Stripe.Checkout.Session) {
  const session: any = await stripe.checkout.sessions.retrieve(eventSession.id, { expand: ['total_details.breakdown'] });
  await runSheetOps(subscriptionStartOps(session, new Date()));
  await recordWelcomeUse(session);
  const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
  if (subId) await stripe.subscriptions.update(subId, { metadata: subscriberMetadata(subscriberFromSession(session)) });
  return { subscription: subId };
}

// Renovación: solo los cobros de cada ciclo (el primero ya lo registró el alta) y solo la soupscripción nueva.
async function recordRenewal(invoice: any) { // Stripe.Invoice con apiVersion 2024-06-20 (trae invoice.subscription)
  if (invoice.billing_reason !== 'subscription_cycle' || !invoice.subscription) return { ignored: 'invoice' };
  const subId = typeof invoice.subscription === 'string' ? invoice.subscription : invoice.subscription.id;
  const subscription = await stripe.subscriptions.retrieve(subId);
  if (subscription.metadata?.kind !== 'subscription') return { ignored: 'legacy_subscription' };
  const periodStart = invoice.lines?.data?.[0]?.period?.start ?? invoice.period_end;
  await runSheetOps(subscriptionRenewalOps(subscription, periodStart, invoice.amount_paid, new Date()));
  return { renewal: subId };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'STRIPE_WEBHOOK_SECRET no está configurada' });
    return;
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await readRawBody(req), String(req.headers['stripe-signature'] || ''), secret);
  } catch (err: any) {
    res.status(400).json({ error: `Firma inválida: ${err.message}` });
    return;
  }

  if (!HANDLED.has(event.type)) {
    res.json({ received: true, ignored: event.type });
    return;
  }
  // Soupscripción nueva y regalos (las suscripciones viejas, sin metadata.kind, se siguen leyendo en el Dashboard).
  // 500 = Stripe reintenta; es seguro, porque la hoja actualiza por clave y cada correo sale una vez.
  const club = clubHandler(event);
  if (club) {
    try {
      res.json({ received: true, ...(await club()) });
    } catch (err: any) {
      console.error('stripe-webhook (club):', err?.message);
      res.status(500).json({ error: 'No se pudo registrar' });
    }
    return;
  }
  const eventSession = event.data.object as Stripe.Checkout.Session;
  if (eventSession.mode !== 'payment') {
    // Las suscripciones viejas siguen leyéndose en el Dashboard de Stripe (Fase 5); solo se anota el código de bienvenida.
    if (event.type === 'checkout.session.completed' && (eventSession.total_details?.amount_discount ?? 0) > 0) {
      try {
        await recordWelcomeUse(await stripe.checkout.sessions.retrieve(eventSession.id, { expand: ['total_details.breakdown'] }));
      } catch { /* informativo */ }
    }
    res.json({ received: true, ignored: 'subscription' });
    return;
  }

  try {
    // Se relee la sesión con la versión de API fijada (forma estable) y con sus líneas y el pago.
    const session: any = await stripe.checkout.sessions.retrieve(eventSession.id, {
      expand: ['line_items', 'payment_intent.latest_charge', 'total_details.breakdown'],
    });
    const order = buildOrderRecord(session, event.type);
    const intent = session.payment_intent && typeof session.payment_intent === 'object' ? session.payment_intent : null;

    // Idempotente: el pago guarda el último estado registrado. El mismo evento dos veces = un pedido.
    if (intent?.metadata?.ondo_order_status === order.status) {
      res.json({ received: true, duplicate: true });
      return;
    }

    await saveOrder(order);
    if (intent) await stripe.paymentIntents.update(intent.id, { metadata: { ondo_order_status: order.status } });
    if (event.type === 'checkout.session.completed') await recordWelcomeUse(session);
    res.json({ received: true, status: order.status, review: order.review_reasons.length > 0 });
  } catch (err: any) {
    // 500 = Stripe reintenta (hasta 3 días). Reintentar es seguro: la hoja actualiza por session_id.
    console.error('stripe-webhook:', err?.message);
    res.status(500).json({ error: 'No se pudo registrar el pedido' });
  }
}

// Qué evento es de la soupscripción nueva o de un regalo. null = sigue el camino del carrito.
function clubHandler(event: Stripe.Event): (() => Promise<Record<string, unknown>>) | null {
  if (event.type === 'invoice.paid') return () => recordRenewal(event.data.object as Stripe.Invoice);
  if (event.type === 'customer.subscription.deleted') {
    const sub = event.data.object as Stripe.Subscription;
    if (sub.metadata?.kind !== 'subscription') return async () => ({ ignored: 'legacy_subscription' });
    return async () => {
      await runSheetOps(subscriptionStatusOps(sub.id, 'cancelada'));
      return { cancelled: sub.id };
    };
  }
  const session = event.data.object as Stripe.Checkout.Session;
  const kind = session.metadata?.kind;
  if (kind === 'gift') {
    // Tarjeta: llega pagado en checkout.session.completed; los otros eventos de checkout no aplican.
    if (event.type !== 'checkout.session.completed') return async () => ({ ignored: 'gift_event' });
    return () => recordGift(session);
  }
  if (kind === 'subscription' && session.mode === 'subscription') {
    if (event.type !== 'checkout.session.completed') return async () => ({ ignored: 'subscription_event' });
    return () => recordSubscriptionStart(session);
  }
  return null;
}
