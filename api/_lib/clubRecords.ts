// Soupscripción nueva y regalos → filas de la hoja (Pedidos, Regalos, Soupscripciones, Clientes) y correos.
// Puro: recibe lo que ya se leyó de Stripe, sin red. Lo usan api/stripe-webhook.ts y api/gift.ts.
// Las filas de entrega (Pedidos) van en fieldsIfNew: si Stripe reintenta, no se pisa lo que Ondo ya editó
// a mano (sopas escogidas por WhatsApp, estado de entrega).
import { formatMXN } from '../../src/commerce/cartCopy.js';
import { formatDeliveryDate, isPostalInZone } from '../../src/commerce/delivery.js';
import { deliveriesPerCycle, deliverySchedule, giftDeliveryDates, type Frequency } from '../../src/commerce/plans.js';
import { COMMERCE } from '../../src/commerce/config.js';
import type { SheetFields, SheetOp, SheetRow } from './sheet.js';

export const PEDIDOS = 'Pedidos';
export const REGALOS = 'Regalos';
export const SOUPSCRIPCIONES = 'Soupscripciones';
export const CLIENTES = 'Clientes';

const REGALOS_HEADERS = ['Código', 'Estado', 'Pagado', 'Activado', 'Para', 'De parte de', 'Mensaje', 'Plan', 'Sopas por entrega',
  'Frecuencia', 'Meses', 'Entregas', 'Primera entrega', 'Fechas de entrega', 'Total', 'Comprador', 'Correo comprador',
  'Teléfono comprador', 'WhatsApp destinatario', 'Correo destinatario', 'CP', 'Gustos', 'Primeras sopas', 'Alergias',
  'Dirección', 'Franja', 'Notas', 'session_id'];
const SOUPS_HEADERS = ['Suscripción', 'Estado', 'Alta', 'Plan', 'Frecuencia', 'Sopas por entrega', 'Precio por sopa', 'Cobro',
  'Cobros', 'Último cobro', 'Nombre', 'Correo', 'Teléfono', 'Dirección', 'CP', 'Primera entrega', 'Primeras sopas', 'Gustos',
  'Notas', 'Revisar', 'session_id'];
const CLIENTES_HEADERS = ['Clave', 'Nombre', 'Correo', 'Teléfono', 'CP', 'Origen', 'Primera vez', 'Última actividad',
  'Acepta WhatsApp'];

const pesos = (cents: number | null | undefined) => (cents ?? 0) / 100;
const frequencyLabel = (f: string) => (f === 'quincenal' ? 'cada quincena' : 'cada mes');
const fmtDate = (iso: string) => (iso ? formatDeliveryDate(iso) : '');

// ── Regalos ──

export interface Gift {
  code: string;
  status: string; // pagado | activado
  planId: string;
  frequency: Frequency;
  soups: number;
  months: number;
  deliveries: number;
  firstDelivery: string;
  dates: string[];
  recipientName: string;
  recipientPhone: string;
  recipientEmail: string;
  recipientPostal: string;
  giverName: string;
  message: string;
  tastes: string;
  siteUrl: string;
}

export function giftFromMetadata(md: Record<string, string> | null | undefined): Gift {
  const m = md || {};
  return {
    code: m.gift_code || '',
    status: m.gift_status || 'pagado',
    planId: m.plan_id || '',
    frequency: (m.frequency === 'quincenal' ? 'quincenal' : 'mensual') as Frequency,
    soups: Number(m.soups_per_delivery) || 0,
    months: Number(m.months) || 0,
    deliveries: Number(m.deliveries) || 0,
    firstDelivery: m.first_delivery || '',
    dates: (m.delivery_dates || '').split(',').filter(Boolean),
    recipientName: m.recipient_name || '',
    recipientPhone: m.recipient_phone || '',
    recipientEmail: m.recipient_email || '',
    recipientPostal: m.recipient_postal || '',
    giverName: m.giver_name || '',
    message: m.message || '',
    tastes: m.tastes || '',
    siteUrl: m.site_url || process.env.FRONTEND_URL || 'https://www.ondoclub.com',
  };
}

export const giftPlanLine = (g: Pick<Gift, 'soups' | 'frequency' | 'months' | 'deliveries'>) =>
  `${g.soups} sopas ${frequencyLabel(g.frequency)}, ${g.months === 1 ? '1 mes' : `${g.months} meses`} ` +
  `(${g.deliveries === 1 ? '1 entrega' : `${g.deliveries} entregas`})`;

export const activationLink = (g: Pick<Gift, 'siteUrl' | 'code'>) =>
  `${g.siteUrl.replace(/\/$/, '')}/regala/activar?codigo=${encodeURIComponent(g.code)}`;

// Clientes: una fila por persona (correo en minúsculas; si no hay, el teléfono).
export function customerRow(c: { name?: string; email?: string; phone?: string; postal?: string; origin: string; optIn?: boolean }, now: Date): SheetRow | null {
  const email = (c.email || '').trim().toLowerCase();
  const phone = (c.phone || '').replace(/\D/g, '');
  const key = email || phone;
  if (!key) return null;
  const fields: SheetFields = { 'Última actividad': now.toISOString() };
  if (c.name) fields.Nombre = c.name;
  if (email) fields.Correo = email;
  if (phone) fields['Teléfono'] = phone;
  if (c.postal) fields.CP = c.postal;
  if (c.optIn !== undefined) fields['Acepta WhatsApp'] = c.optIn ? 'sí' : 'no';
  return { key, fields, fieldsIfNew: { Origen: c.origin, 'Primera vez': now.toISOString() } };
}

export const clientesOp = (rows: (SheetRow | null)[]): SheetOp[] => {
  const valid = rows.filter((r): r is SheetRow => !!r);
  return valid.length ? [{ type: 'upsert', sheet: CLIENTES, headers: CLIENTES_HEADERS, rows: valid }] : [];
};

// Regalo pagado: fila en Regalos, comprador en Clientes, tarjeta al comprador y aviso a Ondo.
export function giftPaidOps(session: any, email: { subject: string; html: string; text: string; qrBase64: string }, now: Date): SheetOp[] {
  const g = giftFromMetadata(session.metadata);
  const buyer = session.customer_details || {};
  const ops: SheetOp[] = [{
    type: 'upsert', sheet: REGALOS, headers: REGALOS_HEADERS,
    rows: [{
      key: g.code,
      fields: {
        Pagado: now.toISOString(), Para: g.recipientName, 'De parte de': g.giverName, Mensaje: g.message, Plan: g.planId,
        'Sopas por entrega': g.soups, Frecuencia: g.frequency, Meses: g.months, Entregas: g.deliveries,
        'Primera entrega': g.firstDelivery, 'Fechas de entrega': g.dates.join(', '), Total: pesos(session.amount_total),
        Comprador: buyer.name || '', 'Correo comprador': buyer.email || '', 'Teléfono comprador': buyer.phone || '',
        'WhatsApp destinatario': g.recipientPhone, 'Correo destinatario': g.recipientEmail, CP: g.recipientPostal,
        Gustos: g.tastes, session_id: session.id,
      },
      // Si el regalo ya se activó, un reintento del pago no lo regresa a "pagado".
      fieldsIfNew: { Estado: 'pagado (sin activar)' },
    }],
  }, ...clientesOp([customerRow({ name: buyer.name, email: buyer.email, phone: buyer.phone, origin: 'regalo (compra)' }, now)])];
  if (buyer.email) {
    ops.push({
      type: 'email', onceKey: `regalo-tarjeta-${g.code}`, to: buyer.email, subject: email.subject, html: email.html,
      text: email.text, inlineImages: { qr: email.qrBase64 }, fromName: 'Ondo', replyTo: COMMERCE.reviewEmail,
    });
  }
  ops.push({
    type: 'email', onceKey: `regalo-vendido-${g.code}`, to: COMMERCE.reviewEmail, fromName: 'Ondo web',
    subject: `Regalo vendido ${g.code}: para ${g.recipientName}`,
    text: [
      `Se pagó un regalo (${formatMXN(session.amount_total ?? 0)}).`, '',
      `Código: ${g.code}`, `Para: ${g.recipientName} · WhatsApp ${g.recipientPhone} · CP ${g.recipientPostal}`,
      `De parte de: ${g.giverName || buyer.name || ''} (${buyer.email || 'sin correo'})`,
      `Plan: ${giftPlanLine(g)}`, `Primera entrega sugerida: ${fmtDate(g.firstDelivery)}`, '',
      `Aún no está activado: las entregas aparecen en Pedidos cuando quien lo recibe lo activa.`,
    ].join('\n'),
  });
  return ops;
}

export interface Activation {
  firstDelivery: string;
  firstSoups: string;
  taste: string;
  allergies: string;
  fullName: string;
  phone: string;
  street: string;
  hood: string;
  postal: string;
  notes: string;
  slot: string; // etiqueta ("9–13 h")
  optIn: boolean;
  email: string;
}

// Regalo activado: Regalos actualizado, una fila por entrega en Pedidos, destinatario en Clientes, aviso a Ondo.
export function giftActivationOps(g: Gift, a: Activation, now: Date): { ops: SheetOp[]; dates: string[] } {
  const dates = giftDeliveryDates(a.firstDelivery, g.frequency, g.deliveries);
  const address = [a.street, a.hood].filter(Boolean).join(', ');
  const deliveryRows: SheetRow[] = dates.map((date, i) => ({
    key: `${g.code}#${i + 1}`,
    fields: {},
    fieldsIfNew: {
      Estado: 'pagado', Pago: 'regalo', Actualizado: now.toISOString(), 'Fecha de entrega': date, Franja: a.slot,
      Nombre: a.fullName, Correo: a.email, 'Teléfono': a.phone, 'Dirección': address, 'CP carrito': a.postal,
      Sopas: i === 0 ? a.firstSoups : `Por escoger con Ondo (${g.soups} sopas)`, Total: 0, Tipo: 'regalo',
      Notas: [`Regalo ${g.code} · entrega ${i + 1} de ${dates.length}`, a.allergies && `Alergias: ${a.allergies}`, a.notes]
        .filter(Boolean).join(' · '),
    },
  }));
  const ops: SheetOp[] = [
    {
      type: 'upsert', sheet: REGALOS, headers: REGALOS_HEADERS,
      rows: [{
        key: g.code,
        fields: {
          Estado: 'activado', Activado: now.toISOString(), 'Primera entrega': a.firstDelivery, 'Fechas de entrega': dates.join(', '),
          'Primeras sopas': a.firstSoups, Gustos: a.taste || g.tastes, Alergias: a.allergies, 'Dirección': address, CP: a.postal,
          Franja: a.slot, Notas: a.notes, 'WhatsApp destinatario': a.phone,
        },
      }],
    },
    { type: 'upsert', sheet: PEDIDOS, rows: deliveryRows },
    ...clientesOp([customerRow({ name: a.fullName, email: a.email, phone: a.phone, postal: a.postal, origin: 'regalo (recibe)', optIn: a.optIn }, now)]),
    {
      type: 'email', onceKey: `regalo-activado-${g.code}`, to: COMMERCE.reviewEmail, fromName: 'Ondo web',
      subject: `Regalo activado ${g.code}: ${a.fullName}`,
      text: [
        `${a.fullName} activó su regalo${g.giverName ? ` (de parte de ${g.giverName})` : ''}.`, '',
        `Plan: ${giftPlanLine(g)}`,
        `Entregas: ${dates.map(d => fmtDate(d)).join(', ')} · ${a.slot}`,
        `Primera entrega: ${a.firstSoups}`,
        `Dirección: ${address} · CP ${a.postal}`, `WhatsApp: ${a.phone}${a.email ? ` · ${a.email}` : ''}`,
        a.taste ? `Gustos: ${a.taste}` : null, a.allergies ? `Alergias: ${a.allergies}` : null, a.notes ? `Notas: ${a.notes}` : null, '',
        `Las ${dates.length} entregas ya están en la hoja Pedidos. Para las siguientes, escríbele por WhatsApp para escoger sus sopas.`,
      ].filter(v => v !== null).join('\n'),
    },
  ];
  return { ops, dates };
}

// ── Soupscripción ──

// Entregas del cobro número `cycle` (0 = el alta): un cobro por mes; quincenal = 2 entregas por cobro.
export function subscriptionCycleDates(firstDelivery: string, frequency: Frequency, cycle: number): string[] {
  const per = deliveriesPerCycle(frequency);
  return deliverySchedule(firstDelivery, frequency, (cycle + 1) * per).slice(cycle * per);
}

// Cuántos cobros van desde el alta: se cobra cada mes, el mismo día del mes (Stripe ajusta el 29–31).
export function cycleIndex(periodStart: number, startDate: number): number {
  const a = new Date(startDate * 1000);
  const b = new Date(periodStart * 1000);
  return Math.max(0, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth());
}

export interface Subscriber { name: string; email: string; phone: string; address: string; postal: string }

// Datos de entrega del checkout; se copian a la metadata de la suscripción para los cobros siguientes.
export function subscriberFromSession(session: any): Subscriber {
  const shipping = session.shipping_details ?? session.collected_information?.shipping_details ?? null;
  const addr = shipping?.address ?? {};
  return {
    name: shipping?.name || session.customer_details?.name || '',
    email: session.customer_details?.email || '',
    phone: session.customer_details?.phone || '',
    address: [addr.line1, addr.line2, addr.city, addr.state].filter(Boolean).join(', '),
    postal: String(addr.postal_code || '').trim(),
  };
}

export const subscriberMetadata = (s: Subscriber) => ({
  ship_name: s.name.slice(0, 200), ship_email: s.email.slice(0, 200), ship_phone: s.phone.slice(0, 40),
  ship_address: s.address.slice(0, 490), ship_postal: s.postal.slice(0, 10),
});

export const subscriberFromMetadata = (m: Record<string, string>): Subscriber => ({
  name: m.ship_name || '', email: m.ship_email || '', phone: m.ship_phone || '', address: m.ship_address || '', postal: m.ship_postal || '',
});

export function subscriberReview(s: Subscriber, cartPostal: string): string {
  const reasons: string[] = [];
  if (!s.postal) reasons.push('Stripe no tiene código postal');
  else {
    if (cartPostal && s.postal !== cartPostal) reasons.push(`CP distinto: página ${cartPostal}, Stripe ${s.postal}`);
    if (!isPostalInZone(s.postal)) reasons.push(`CP de Stripe fuera de zona: ${s.postal}`);
  }
  return reasons.join(' · ');
}

function cycleDeliveryRows(subId: string, m: Record<string, string>, s: Subscriber, cycle: number, now: Date, review: string): SheetRow[] {
  const frequency = (m.frequency === 'quincenal' ? 'quincenal' : 'mensual') as Frequency;
  const dates = subscriptionCycleDates(m.first_delivery, frequency, cycle);
  const perCycle = dates.length;
  return dates.map((date, i) => {
    const n = cycle * perCycle + i + 1;
    return {
      key: `${subId}#${n}`,
      fields: {},
      fieldsIfNew: {
        Estado: 'pagado', Pago: 'tarjeta', Actualizado: now.toISOString(), 'Fecha de entrega': date,
        Franja: 'Por confirmar por WhatsApp', Nombre: s.name, Correo: s.email, 'Teléfono': s.phone, 'Dirección': s.address,
        'CP Stripe': s.postal, 'CP carrito': m.delivery_postal || '',
        Sopas: n === 1 && m.first_soups ? m.first_soups : `Por escoger con Ondo (${m.soups_per_delivery} sopas)`,
        Tipo: 'soupscripción', Revisar: review,
        Notas: [`Soupscripción ${m.plan_id} · cobro ${cycle + 1} · entrega ${n}`, n === 1 && m.notes].filter(Boolean).join(' · '),
      },
    };
  });
}

// Alta: fila en Soupscripciones, entregas del primer cobro en Pedidos, cliente y aviso a Ondo.
export function subscriptionStartOps(session: any, now: Date): SheetOp[] {
  const m: Record<string, string> = session.metadata || {};
  const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
  const s = subscriberFromSession(session);
  const review = subscriberReview(s, m.delivery_postal || '');
  const rows = cycleDeliveryRows(subId, m, s, 0, now, review);
  return [
    {
      type: 'upsert', sheet: SOUPSCRIPCIONES, headers: SOUPS_HEADERS,
      rows: [{
        key: subId,
        fields: {
          Plan: m.plan_id, Frecuencia: m.frequency, 'Sopas por entrega': Number(m.soups_per_delivery) || '',
          'Precio por sopa': Number(m.price_per_soup) || '', Cobro: pesos(session.amount_total), Nombre: s.name,
          Correo: s.email, 'Teléfono': s.phone, 'Dirección': s.address, CP: s.postal, 'Primera entrega': m.first_delivery,
          'Primeras sopas': m.first_soups, Gustos: m.taste, Notas: m.notes, Revisar: review, session_id: session.id,
        },
        fieldsIfNew: { Estado: 'activa', Alta: now.toISOString(), Cobros: 1, 'Último cobro': now.toISOString() },
      }],
    },
    { type: 'upsert', sheet: PEDIDOS, rows },
    ...clientesOp([customerRow({ name: s.name, email: s.email, phone: s.phone, postal: s.postal, origin: 'soupscripción' }, now)]),
    {
      type: 'email', onceKey: `soupscripcion-alta-${subId}`, to: COMMERCE.reviewEmail, fromName: 'Ondo web',
      subject: `Nueva soupscripción: ${s.name || s.email} (${m.plan_id})`,
      text: [
        `${s.name} (${s.email} · ${s.phone}) se suscribió: ${m.soups_per_delivery} sopas ${frequencyLabel(m.frequency)}, ` +
          `${formatMXN(session.amount_total ?? 0)} cada mes.`,
        `Entregas de este cobro: ${rows.map(r => fmtDate(String(r.fieldsIfNew!['Fecha de entrega']))).join(', ')}`,
        `Primera entrega: ${m.first_soups}`, `Dirección: ${s.address} · CP ${s.postal}`,
        m.taste && `Gustos: ${m.taste}`, m.notes && `Notas: ${m.notes}`, review && `REVISAR: ${review}`, '',
        'Escríbele por WhatsApp para confirmar la franja de entrega.',
      ].filter(Boolean).join('\n'),
    },
  ];
}

// Cobro de renovación (invoice.paid): entregas del nuevo cobro en Pedidos y contador en Soupscripciones.
export function subscriptionRenewalOps(subscription: any, periodStart: number, amountPaid: number, now: Date): SheetOp[] {
  const m: Record<string, string> = subscription.metadata || {};
  const cycle = cycleIndex(periodStart, subscription.start_date);
  const s = subscriberFromMetadata(m);
  return [
    {
      type: 'upsert', sheet: SOUPSCRIPCIONES, headers: SOUPS_HEADERS,
      rows: [{ key: subscription.id, fields: { Estado: 'activa', Cobros: cycle + 1, 'Último cobro': now.toISOString(), Cobro: pesos(amountPaid) } }],
    },
    { type: 'upsert', sheet: PEDIDOS, rows: cycleDeliveryRows(subscription.id, m, s, cycle, now, subscriberReview(s, m.delivery_postal || '')) },
  ];
}

export function subscriptionStatusOps(subscriptionId: string, status: string): SheetOp[] {
  return [{ type: 'upsert', sheet: SOUPSCRIPCIONES, headers: SOUPS_HEADERS, rows: [{ key: subscriptionId, fields: { Estado: status } }] }];
}
