import Stripe from 'stripe';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GIFT_OPTIONS, giftDeliveryDates, priceGift, type Frequency } from '../src/commerce/plans.js';
import { formatMXN } from '../src/commerce/cartCopy.js';
import { formatDeliveryDate, isPostalInZone, upcomingDeliveryDates } from '../src/commerce/delivery.js';
import { PREVIEW_LIVE_KEY_ERROR, isLiveKeyOnPreview } from './_lib/catalog.js';
import { clubProductId, meta, newGiftCode } from './_lib/club.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as any,
});

// Regalo (/regala): pago único que no se renueva. Precio = cobro de 4 semanas del plan × meses
// (priceGift). El código de regalo se crea aquí y se guarda en el pago de Stripe (metadata), junto
// con los datos del regalo: Stripe es el registro, no hay otra base de datos.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (isLiveKeyOnPreview()) {
    res.status(500).json({ error: PREVIEW_LIVE_KEY_ERROR });
    return;
  }

  const b = req.body || {};
  const frequency = b.frequency as Frequency;
  const soups = Number(b.soups);
  const months = Number(b.months);
  if (!['mensual', 'quincenal'].includes(frequency) || !GIFT_OPTIONS.soups.includes(soups) || !GIFT_OPTIONS.months.includes(months)) {
    res.status(400).json({ error: 'Elige sopas, frecuencia y meses.' });
    return;
  }
  let gift;
  try {
    gift = priceGift(frequency, soups, months);
  } catch {
    res.status(400).json({ error: 'Ese regalo no existe.' });
    return;
  }

  const recipientName = meta(b.recipientName, 80);
  const recipientPhone = String(b.recipientPhone || '').replace(/\D/g, '');
  const postal = String(b.postal || '');
  if (!recipientName || recipientPhone.length < 10 || recipientPhone.length > 13) {
    res.status(400).json({ error: 'Escribe el nombre y el WhatsApp de quien recibe.' });
    return;
  }
  if (!isPostalInZone(postal)) {
    res.status(400).json({ error: 'Aún no entregamos en ese código postal.' });
    return;
  }
  const recipientEmail = meta(b.recipientEmail, 120);
  if (recipientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
    res.status(400).json({ error: 'Revisa el correo de quien recibe.' });
    return;
  }
  // La primera entrega se elige entre los próximos lunes; si pasó un corte con la página abierta, 409.
  const choices = upcomingDeliveryDates(GIFT_OPTIONS.firstDeliveryChoices);
  const firstDelivery = String(b.firstDelivery || '');
  if (!choices.includes(firstDelivery)) {
    res.status(409).json({ error: 'first_delivery_changed', choices });
    return;
  }

  const code = newGiftCode();
  const dates = giftDeliveryDates(firstDelivery, frequency, gift.deliveries);
  const frontendUrl = origin(b.origin);
  const metadata = {
    kind: 'gift',
    gift_code: code,
    gift_status: 'pagado',
    plan_id: gift.plan.id,
    frequency,
    soups_per_delivery: String(soups),
    months: String(months),
    deliveries: String(gift.deliveries),
    first_delivery: firstDelivery,
    delivery_dates: dates.join(','),
    recipient_name: recipientName,
    recipient_phone: recipientPhone,
    recipient_email: recipientEmail,
    recipient_postal: postal,
    giver_name: meta(b.giverName, 80),
    message: meta(b.message, GIFT_OPTIONS.messageMaxLength),
    tastes: meta(b.tastes, 200),
    site_url: meta(frontendUrl, 200), // para los links del correo con la tarjeta
  };

  try {
    const entregas = gift.deliveries === 1 ? '1 entrega' : `${gift.deliveries} entregas`;
    const cada = frequency === 'quincenal' ? 'cada quincena' : 'cada mes';
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      locale: 'es-419',
      payment_method_types: ['card'],
      phone_number_collection: { enabled: true },
      // Pago único con envío incluido; sin códigos de descuento (spec del regalo).
      line_items: [{
        price_data: { currency: 'mxn', unit_amount: gift.total, product: clubProductId('gift') },
        quantity: 1,
      }],
      custom_text: {
        submit: {
          message: `Regalo para ${recipientName}: ${soups} sopas ${cada}, ${months === 1 ? '1 mes' : `${months} meses`} (${entregas}). ` +
            `Primera entrega: ${formatDeliveryDate(firstDelivery)}. Pago único de ${formatMXN(gift.total)}, no se renueva.`,
        },
      },
      metadata,
      payment_intent_data: { metadata, description: `Regalo Ondo ${code}` },
      success_url: `${frontendUrl}/regala?pago=ok&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/regala`,
    } as any);
    res.json({ url: session.url });
  } catch (err: any) {
    console.error('create-gift-checkout:', err?.message);
    res.status(500).json({ error: 'No pudimos abrir el pago. Inténtalo de nuevo.' });
  }
}

const origin = (o: unknown) => (typeof o === 'string' && o) || process.env.FRONTEND_URL || 'http://localhost:3000';
