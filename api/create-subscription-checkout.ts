import Stripe from 'stripe';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PLANS, pricePlan } from '../src/commerce/plans.js';
import { formatMXN } from '../src/commerce/cartCopy.js';
import { formatDeliveryDate, isPostalInZone, nextDeliveryDate } from '../src/commerce/delivery.js';
import { PREVIEW_LIVE_KEY_ERROR, isLiveKeyOnPreview } from './_lib/catalog.js';
import { clubProductId, meta, readFirstSoups } from './_lib/club.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as any,
});

// Soupscripción nueva (/soupscripciones): se cobra cada 4 semanas lo que dice settings.json →
// subscriptionPlans. El navegador manda solo el plan; el precio lo pone el servidor.
// Los planes viejos (productId* en settings.json) siguen en api/create-checkout-session.ts.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (isLiveKeyOnPreview()) {
    res.status(500).json({ error: PREVIEW_LIVE_KEY_ERROR });
    return;
  }

  const { origin, planId, taste, notes, postal, ondoChooses, firstSoups } = req.body || {};
  const plan = PLANS.find(p => p.id === planId);
  if (!plan) {
    res.status(400).json({ error: 'Elige un plan.' });
    return;
  }
  const deliveryPostal = String(postal || '');
  if (!isPostalInZone(deliveryPostal)) {
    res.status(400).json({ error: 'Aún no entregamos en ese código postal.' });
    return;
  }

  // Sopas de la primera entrega: exactamente las del plan, o que Ondo escoja.
  const first = readFirstSoups(firstSoups, plan.soups, ondoChooses === true);
  if (!first) {
    res.status(400).json({ error: 'Escoge las sopas de tu primera entrega o deja que Ondo escoja.' });
    return;
  }

  const priced = pricePlan(plan);
  const firstDelivery = nextDeliveryDate();
  // Cada mes, el mismo día del mes de la compra (Stripe lo ajusta al último día en meses cortos).
  const recurring = { interval: 'month' as const, interval_count: 1 };
  const frontendUrl = origin || process.env.FRONTEND_URL || 'http://localhost:3000';

  const metadata = {
    kind: 'subscription',
    plan_id: plan.id,
    frequency: plan.frequency,
    soups_per_delivery: String(plan.soups),
    deliveries_per_cycle: String(priced.deliveriesPerCycle),
    price_per_soup: String(plan.pricePerSoup),
    first_delivery: firstDelivery,
    delivery_postal: deliveryPostal,
    first_soups: first,
    taste: meta(taste, 60),
    notes: meta(notes, 200),
  };

  try {
    // Sopas: (sopas por entrega × entregas por cobro) × precio por sopa. Envío aparte, también recurrente.
    const line_items: any[] = [{
      price_data: { currency: 'mxn', unit_amount: priced.perSoup, product: clubProductId('subscription'), recurring },
      quantity: priced.soupsPerCycle,
    }];
    if (priced.shippingPerDelivery > 0) {
      line_items.push({
        price_data: { currency: 'mxn', unit_amount: priced.shippingPerDelivery, product: clubProductId('shipping'), recurring },
        quantity: priced.deliveriesPerCycle,
      });
    }

    const entregas = priced.deliveriesPerCycle === 1 ? '1 entrega' : `${priced.deliveriesPerCycle} entregas`;
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      locale: 'es-419',
      payment_method_types: ['card'],
      phone_number_collection: { enabled: true },
      shipping_address_collection: { allowed_countries: ['MX'] },
      // ONDOFIRST y códigos de eventos sí se pueden usar en la soupscripción (Omar, dic 2026).
      allow_promotion_codes: true,
      line_items,
      custom_text: {
        submit: {
          message: `Cada mes se cobran ${formatMXN(priced.perCycle)}: ${entregas} de ${plan.soups} sopas. ` +
            `Primera entrega: ${formatDeliveryDate(firstDelivery)}. Pausas o cancelas cuando quieras.`,
        },
      },
      metadata,
      subscription_data: { metadata },
      success_url: `${frontendUrl}/soupscripciones?pago=ok&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/soupscripciones`,
    } as any);
    if (session.amount_total != null && session.amount_total !== priced.perCycle) {
      console.warn(`Total distinto: Stripe ${session.amount_total} vs plan ${priced.perCycle} (sesión ${session.id})`);
    }
    res.json({ url: session.url });
  } catch (err: any) {
    console.error('create-subscription-checkout:', err?.message);
    res.status(500).json({ error: 'No pudimos abrir el pago. Inténtalo de nuevo.' });
  }
}
