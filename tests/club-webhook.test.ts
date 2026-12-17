// Webhook: soupscripción nueva y regalos → hoja (Regalos, Soupscripciones, Pedidos, Clientes) y correos.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const retrieve = vi.fn();
const subRetrieve = vi.fn();
const subUpdate = vi.fn();
let realStripe: any;
vi.mock('stripe', async importOriginal => {
  const Actual: any = (await importOriginal<any>()).default;
  return {
    default: vi.fn().mockImplementation(() => {
      realStripe = new Actual('sk_test_x');
      realStripe.checkout.sessions.retrieve = retrieve;
      realStripe.subscriptions.retrieve = subRetrieve;
      realStripe.subscriptions.update = subUpdate;
      return realStripe;
    }),
  };
});

const SECRET = 'whsec_test_ondo';
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
process.env.ORDERS_WEBHOOK_URL = 'https://script.test/exec';
process.env.ORDERS_WEBHOOK_TOKEN = 'tok';
process.env.STRIPE_SECRET_KEY = 'sk_live_x'; // sin marca de prueba (el test de la marca cambia a sk_test_)

const { default: handler } = await import('../api/stripe-webhook');
const records = await import('../api/_lib/clubRecords');
const { markTestOps } = await import('../api/_lib/sheet');

const sheet = vi.fn();
vi.stubGlobal('fetch', sheet);

async function deliver(type: string, object: any) {
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
  const signature = realStripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  const res: any = { statusCode: 200, body: null };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: any) => { res.body = b; return res; };
  await handler({ method: 'POST', headers: { 'stripe-signature': signature }, body: Buffer.from(payload) } as any, res);
  return res;
}
const sent = (i = 0) => JSON.parse(sheet.mock.calls[i][1].body);
const op = (body: any, type: string, sheetName?: string) => body.ops.find((o: any) => o.type === type && (!sheetName || o.sheet === sheetName));

const GIFT_META = {
  kind: 'gift', gift_code: 'SOPA-ABC234', gift_status: 'pagado', plan_id: 'quincenal6', frequency: 'quincenal',
  soups_per_delivery: '6', months: '3', deliveries: '6', first_delivery: '2027-01-04',
  delivery_dates: '2027-01-04,2027-01-18,2027-02-01,2027-02-15,2027-03-01,2027-03-15', recipient_name: 'Carolina',
  recipient_phone: '5512345678', recipient_email: '', recipient_postal: '06700', giver_name: 'Ana', message: 'Para tus noches de frío',
  tastes: 'verdes', site_url: 'https://preview.ondoclub.com',
};
const giftSession = (over: any = {}) => ({
  id: 'cs_gift', object: 'checkout.session', mode: 'payment', payment_status: 'paid', amount_total: 403200,
  metadata: GIFT_META, customer_details: { email: 'Ana@Example.com', name: 'Ana López', phone: '+525511112222' }, ...over,
});

const SUB_META = {
  kind: 'subscription', plan_id: 'quincenal6', frequency: 'quincenal', soups_per_delivery: '6', deliveries_per_cycle: '2',
  price_per_soup: '112', first_delivery: '2027-01-04', delivery_postal: '06700', first_soups: 'Mega verde x2 | Betabespelta x4',
  taste: 'todo', notes: 'Timbre 2',
};
const subSession = {
  id: 'cs_sub', object: 'checkout.session', mode: 'subscription', payment_status: 'paid', amount_total: 134400, subscription: 'sub_1',
  metadata: SUB_META, customer_details: { email: 'luis@example.com', name: 'Luis', phone: '+525533334444' },
  shipping_details: { name: 'Luis Pérez', address: { line1: 'Calle 2', city: 'CDMX', state: 'CDMX', postal_code: '06700' } },
};

beforeEach(() => {
  for (const f of [retrieve, subRetrieve, subUpdate, sheet]) f.mockReset();
  subUpdate.mockResolvedValue({});
  sheet.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
});

describe('webhook: regalo pagado', () => {
  it('fila en Regalos, comprador en Clientes, tarjeta con QR al comprador y aviso a Ondo', async () => {
    const res = await deliver('checkout.session.completed', giftSession());
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ gift: 'SOPA-ABC234' });
    expect(sheet).toHaveBeenCalledTimes(1);
    const body = sent();
    expect(body).toMatchObject({ token: 'tok', action: 'batch' });
    const regalos = op(body, 'upsert', 'Regalos');
    expect(regalos.rows[0]).toMatchObject({
      key: 'SOPA-ABC234',
      fields: { Para: 'Carolina', 'De parte de': 'Ana', Total: 4032, Entregas: 6, session_id: 'cs_gift' },
      fieldsIfNew: { Estado: 'pagado (sin activar)' },
    });
    expect(op(body, 'upsert', 'Clientes').rows[0]).toMatchObject({ key: 'ana@example.com', fieldsIfNew: { Origen: 'regalo (compra)' } });
    const [card, notice] = body.ops.filter((o: any) => o.type === 'email');
    expect(card).toMatchObject({ to: 'Ana@Example.com', onceKey: 'regalo-tarjeta-SOPA-ABC234', fromName: 'Ondo' });
    expect(card.subject).toBe('Tu regalo Ondo para Carolina está listo');
    expect(card.html).toContain('SOPA-ABC234');
    expect(card.html).toContain('https://preview.ondoclub.com/regala/activar?codigo=SOPA-ABC234');
    expect(card.html).toContain('cid:qr');
    expect(card.html).toContain('Para tus noches de frío');
    expect(card.html).not.toMatch(/—|¡|¿/);
    expect(card.text).toContain('Hola, Ana.');
    expect(Buffer.from(card.inlineImages.qr, 'base64').subarray(1, 4).toString()).toBe('PNG');
    expect(notice).toMatchObject({ onceKey: 'regalo-vendido-SOPA-ABC234', to: 'ondocdmx@gmail.com' });
    expect(retrieve).not.toHaveBeenCalled();
  });

  it('escapa el mensaje en el HTML', async () => {
    await deliver('checkout.session.completed', giftSession({ metadata: { ...GIFT_META, message: '<b>hola</b>' } }));
    const card = sent().ops.find((o: any) => o.onceKey?.startsWith('regalo-tarjeta'));
    expect(card.html).toContain('&lt;b&gt;hola&lt;/b&gt;');
  });

  it('sin pago confirmado no registra nada; si la hoja falla, 500 para que Stripe reintente', async () => {
    expect((await deliver('checkout.session.completed', giftSession({ payment_status: 'unpaid' }))).body).toMatchObject({ ignored: 'gift_unpaid' });
    expect(sheet).not.toHaveBeenCalled();
    sheet.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: false, error: 'token' }) });
    expect((await deliver('checkout.session.completed', giftSession())).statusCode).toBe(500);
  });
});

describe('webhook: soupscripción nueva', () => {
  it('alta: Soupscripciones, entregas del primer cobro en Pedidos, cliente, aviso y datos de entrega en la suscripción', async () => {
    retrieve.mockResolvedValue(subSession);
    const res = await deliver('checkout.session.completed', { id: 'cs_sub', object: 'checkout.session', mode: 'subscription', metadata: SUB_META });
    expect(res.statusCode).toBe(200);
    const body = sent();
    expect(op(body, 'upsert', 'Soupscripciones').rows[0]).toMatchObject({
      key: 'sub_1', fields: { Plan: 'quincenal6', 'Precio por sopa': 112, Cobro: 1344, Nombre: 'Luis Pérez', CP: '06700', Revisar: '' },
      fieldsIfNew: { Estado: 'activa', Cobros: 1 },
    });
    const pedidos = op(body, 'upsert', 'Pedidos').rows;
    expect(pedidos.map((r: any) => [r.key, r.fieldsIfNew['Fecha de entrega'], r.fieldsIfNew.Sopas])).toEqual([
      ['sub_1#1', '2027-01-04', 'Mega verde x2 | Betabespelta x4'],
      ['sub_1#2', '2027-01-18', 'Por escoger con Ondo (6 sopas)'],
    ]);
    expect(pedidos[0].fields).toEqual({});
    expect(pedidos[0].fieldsIfNew).toMatchObject({ Tipo: 'soupscripción', Estado: 'pagado', 'Dirección': 'Calle 2, CDMX, CDMX' });
    expect(op(body, 'email').onceKey).toBe('soupscripcion-alta-sub_1');
    expect(subUpdate).toHaveBeenCalledWith('sub_1', { metadata: expect.objectContaining({ ship_name: 'Luis Pérez', ship_postal: '06700' }) });
  });

  it('marca para revisar un CP de Stripe distinto o fuera de zona', () => {
    const s = { name: '', email: '', phone: '', address: '', postal: '99999' };
    expect(records.subscriberReview(s, '06700')).toBe('CP distinto: página 06700, Stripe 99999 · CP de Stripe fuera de zona: 99999');
  });

  it('renovación: entregas del segundo mes y contador de cobros', async () => {
    const start = Date.parse('2026-12-17T16:00:00Z') / 1000;
    subRetrieve.mockResolvedValue({ id: 'sub_1', start_date: start, metadata: { ...SUB_META, ship_name: 'Luis Pérez', ship_postal: '06700' } });
    const invoice = { object: 'invoice', billing_reason: 'subscription_cycle', subscription: 'sub_1', amount_paid: 134400,
      lines: { data: [{ period: { start: Date.parse('2027-01-17T16:00:00Z') / 1000 } }] } };
    const res = await deliver('invoice.paid', invoice);
    expect(res.body).toMatchObject({ renewal: 'sub_1' });
    const body = sent();
    expect(op(body, 'upsert', 'Soupscripciones').rows[0]).toMatchObject({ key: 'sub_1', fields: { Cobros: 2, Estado: 'activa' } });
    expect(op(body, 'upsert', 'Pedidos').rows.map((r: any) => [r.key, r.fieldsIfNew['Fecha de entrega'], r.fieldsIfNew.Sopas])).toEqual([
      ['sub_1#3', '2027-02-05', 'Por escoger con Ondo (6 sopas)'],
      ['sub_1#4', '2027-02-19', 'Por escoger con Ondo (6 sopas)'],
    ]);
  });

  it('ignora el primer cobro (ya lo registra el alta) y las suscripciones viejas', async () => {
    expect((await deliver('invoice.paid', { object: 'invoice', billing_reason: 'subscription_create', subscription: 'sub_1' })).body)
      .toMatchObject({ ignored: 'invoice' });
    subRetrieve.mockResolvedValue({ id: 'sub_old', start_date: 1, metadata: {} });
    expect((await deliver('invoice.paid', { object: 'invoice', billing_reason: 'subscription_cycle', subscription: 'sub_old', lines: { data: [] } })).body)
      .toMatchObject({ ignored: 'legacy_subscription' });
    expect(sheet).not.toHaveBeenCalled();
  });

  it('cancelada: cambia el estado en Soupscripciones', async () => {
    await deliver('customer.subscription.deleted', { id: 'sub_1', object: 'subscription', metadata: SUB_META });
    expect(op(sent(), 'upsert', 'Soupscripciones').rows[0]).toEqual({ key: 'sub_1', fields: { Estado: 'cancelada' } });
  });
});

describe('modo test: pagos de prueba marcados en la hoja real', () => {
  it('Estado y Origen con "PRUEBA · " y correos con "[Prueba]"; en live, sin cambios', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    try {
      await deliver('checkout.session.completed', giftSession());
      const body = sent();
      expect(op(body, 'upsert', 'Regalos').rows[0].fieldsIfNew).toEqual({ Estado: 'PRUEBA · pagado (sin activar)' });
      expect(op(body, 'upsert', 'Clientes').rows[0].fieldsIfNew.Origen).toBe('PRUEBA · regalo (compra)');
      expect(body.ops.filter((o: any) => o.type === 'email').every((o: any) => o.subject.startsWith('[Prueba] '))).toBe(true);
      expect(op(body, 'upsert', 'Regalos').rows[0].fields.Para).toBe('Carolina');
    } finally {
      process.env.STRIPE_SECRET_KEY = 'sk_live_x';
    }
    sheet.mockClear();
    await deliver('checkout.session.completed', giftSession());
    expect(op(sent(), 'upsert', 'Regalos').rows[0].fieldsIfNew).toEqual({ Estado: 'pagado (sin activar)' });
  });

  it('activación de regalo en modo test: las entregas en Pedidos quedan como PRUEBA', () => {
    const { ops } = records.giftActivationOps(records.giftFromMetadata(GIFT_META), {
      firstDelivery: '2027-01-11', firstSoups: 'Que Ondo escoja', taste: '', allergies: '', fullName: 'C', phone: '5512345678',
      street: 'a', hood: 'b', postal: '06700', notes: '', slot: '10–14 h', optIn: true, email: '',
    }, new Date());
    const marked = markTestOps(ops);
    expect((marked.find((o: any) => o.sheet === 'Pedidos') as any).rows[0].fieldsIfNew.Estado).toBe('PRUEBA · pagado');
    expect((marked.find((o: any) => o.sheet === 'Regalos') as any).rows[0].fields.Estado).toBe('PRUEBA · activado');
  });
});

describe('clubRecords', () => {
  it('fechas por cobro: mensual, 1 entrega por mes (mismo día del mes, en día de entrega)', () => {
    expect(records.subscriptionCycleDates('2027-01-04', 'mensual', 0)).toEqual(['2027-01-04']);
    expect(records.subscriptionCycleDates('2027-01-04', 'mensual', 2)).toEqual(['2027-03-05']);
    const t = (iso: string) => Date.parse(iso) / 1000;
    expect(records.cycleIndex(t('2027-03-17T10:00:00Z'), t('2027-01-17T09:00:00Z'))).toBe(2);
    expect(records.cycleIndex(t('2027-02-28T10:00:00Z'), t('2027-01-31T09:00:00Z'))).toBe(1);
  });

  it('activación: una fila por entrega, sin pisar lo editado, y destinatario con su permiso de WhatsApp', () => {
    const g = records.giftFromMetadata(GIFT_META);
    const { ops, dates } = records.giftActivationOps(g, {
      firstDelivery: '2027-01-11', firstSoups: 'Que Ondo escoja', taste: '', allergies: 'nuez', fullName: 'Carolina Ruiz',
      phone: '5512345678', street: 'Calle 3 #4', hood: 'Roma', postal: '06700', notes: '', slot: '10–14 h', optIn: true, email: '',
    }, new Date('2027-01-05T12:00:00Z'));
    expect(dates).toHaveLength(6);
    expect(dates[1]).toBe('2027-01-25');
    const pedidos = ops.find((o: any) => o.sheet === 'Pedidos') as any;
    expect(pedidos.rows).toHaveLength(6);
    expect(pedidos.rows[0]).toMatchObject({ key: 'SOPA-ABC234#1', fields: {}, fieldsIfNew: { Sopas: 'Que Ondo escoja', Pago: 'regalo', Franja: '10–14 h' } });
    expect(pedidos.rows[0].fieldsIfNew.Notas).toContain('Alergias: nuez');
    expect((ops.find((o: any) => o.sheet === 'Regalos') as any).rows[0].fields).toMatchObject({ Estado: 'activado', 'Dirección': 'Calle 3 #4, Roma' });
    expect((ops.find((o: any) => o.sheet === 'Clientes') as any).rows[0]).toMatchObject({ key: '5512345678', fields: { 'Acepta WhatsApp': 'sí' } });
    expect((ops.find((o: any) => o.type === 'email') as any).text).not.toContain('null');
  });
});
