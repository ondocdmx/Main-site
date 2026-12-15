import Stripe from 'stripe';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as any,
});

// Resumen para la pantalla de "gracias" de /soupscripciones y /regala. Solo lectura.
// Del regalo devuelve el código (lo necesita quien pagó para dárselo a su persona) y el nombre de
// quien recibe; nada más personal (ni teléfonos, ni correos, ni direcciones).
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const sessionId = String(req.query.session_id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
    res.status(400).json({ error: 'session_id inválido' });
    return;
  }
  try {
    const session: any = await stripe.checkout.sessions.retrieve(sessionId);
    const m = session.metadata || {};
    if (m.kind !== 'gift' && m.kind !== 'subscription') {
      res.status(404).json({ error: 'No es una soupscripción ni un regalo' });
      return;
    }
    const paid = session.payment_status === 'paid';
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      kind: m.kind,
      paid,
      planId: m.plan_id || '',
      soups: Number(m.soups_per_delivery) || 0,
      frequency: m.frequency || '',
      firstDelivery: m.first_delivery || '',
      amountTotal: session.amount_total,
      ...(m.kind === 'gift' ? {
        giftCode: paid ? m.gift_code || '' : '',
        recipientName: m.recipient_name || '',
        months: Number(m.months) || 0,
        deliveries: Number(m.deliveries) || 0,
      } : {}),
    });
  } catch {
    res.status(404).json({ error: 'Pago no encontrado' });
  }
}
