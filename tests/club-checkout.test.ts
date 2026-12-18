// Prueba los pagos de la soupscripción nueva y del regalo sin llamar a Stripe.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.fn();
vi.mock('stripe', () => ({
  default: vi.fn().mockImplementation(() => ({ checkout: { sessions: { create } } })),
}));

const { default: subscription } = await import('../api/create-subscription-checkout');
const { default: gift } = await import('../api/create-gift-checkout');
const { GIFT_CODE_RE, newGiftCode } = await import('../api/_lib/club');
const { upcomingDeliveryDates } = await import('../src/commerce/delivery');
const settings = (await import('../src/content/settings.json')).default as any;
const productsJson = (await import('../src/content/products.json')).default as any[];

async function call(handler: any, body: any) {
  const res: any = { statusCode: 200, body: null };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: any) => { res.body = b; return res; };
  await handler({ method: 'POST', body } as any, res);
  return res;
}
const params = () => create.mock.calls[0][0];
// Por defecto "Que Ondo escoja": así cada prueba de precio no tiene que escoger sopas.
const callSub = (body: any) => call(subscription, { ondoChooses: true, ...body });
const total = (p: any) => p.line_items.reduce((n: number, l: any) => n + l.price_data.unit_amount * l.quantity, 0);
const products = settings.clubStripeProducts;

beforeEach(() => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_x'; // modo test: Products *Test de settings.json
  create.mockReset();
  create.mockImplementation(async () => ({ id: 'cs_test', url: 'https://stripe.test', amount_total: null }));
});

describe('api/create-subscription-checkout', () => {
  const expected: Record<string, number> = { mensual4: 53000, mensual6: 70800, mensual8: 92000, quincenal4: 102000, quincenal6: 134400, quincenal8: 176000 };
  for (const [planId, cents] of Object.entries(expected)) {
    it(`${planId}: cobra ${cents / 100} cada mes`, async () => {
      await callSub({ planId, postal: '06700' });
      const p = params();
      expect(p.mode).toBe('subscription');
      expect(total(p)).toBe(cents);
      for (const l of p.line_items) expect(l.price_data.recurring).toEqual({ interval: 'month', interval_count: 1 });
    });
  }

  it('4 sopas: el envío va en su propia línea; 6 sopas: sin envío', async () => {
    await callSub({ planId: 'quincenal4', postal: '06700' });
    expect(params().line_items[1]).toMatchObject({ quantity: 2, price_data: { unit_amount: 5000, product: products.shippingTest } });
    expect(params().line_items[0]).toMatchObject({ quantity: 8, price_data: { unit_amount: 11500, product: products.subscriptionTest } });
    create.mockClear();
    await callSub({ planId: 'mensual6', postal: '06700' });
    expect(params().line_items).toHaveLength(1);
  });

  it('acepta códigos (ONDOFIRST) y guarda el plan en la suscripción', async () => {
    await callSub({ planId: 'mensual6', postal: '06700', taste: 'vegetariana', notes: 'sin cilantro' });
    const p = params();
    expect(p.allow_promotion_codes).toBe(true);
    expect(p.locale).toBe('es-419');
    expect(p.subscription_data.metadata).toMatchObject({ kind: 'subscription', plan_id: 'mensual6', taste: 'vegetariana', notes: 'sin cilantro', delivery_postal: '06700' });
  });

  it('rechaza plan desconocido, el precio del navegador y CP fuera de zona', async () => {
    expect((await callSub({ planId: 'quincenal10', postal: '06700' })).statusCode).toBe(400);
    expect((await callSub({ planId: 'mensual6', postal: '01000' })).statusCode).toBe(400);
    await callSub({ planId: 'mensual6', postal: '06700', price: 1, amount: 1 });
    expect(total(params())).toBe(70800);
  });
});

describe('api/create-subscription-checkout: sopas de la primera entrega', () => {
  const soupsOk = productsJson.filter(p => !p.isBox && !p.soldOut && !p.excludeFromFunnel);
  const [a, b] = soupsOk;

  it('guarda las sopas escogidas por nombre', async () => {
    await call(subscription, { planId: 'mensual6', postal: '06700', firstSoups: [{ id: a._id, quantity: 2 }, { id: b._id, quantity: 4 }] });
    expect(params().subscription_data.metadata.first_soups).toBe(`${a.title.es} x2 | ${b.title.es} x4`);
  });

  it('"Que Ondo escoja"', async () => {
    await call(subscription, { planId: 'mensual6', postal: '06700', ondoChooses: true });
    expect(params().metadata.first_soups).toBe('Que Ondo escoja');
  });

  it('no cobra si no cuadran: de menos, de más, la caja o una sopa que no existe', async () => {
    const box = productsJson.find(p => p.isBox);
    for (const firstSoups of [
      [{ id: a._id, quantity: 5 }],
      [{ id: a._id, quantity: 7 }],
      [{ id: a._id, quantity: 5 }, { id: box._id, quantity: 1 }],
      [{ id: 'no-existe', quantity: 6 }],
      [{ id: a._id, quantity: 6.5 }],
    ]) {
      expect((await call(subscription, { planId: 'mensual6', postal: '06700', firstSoups })).statusCode).toBe(400);
    }
    expect((await call(subscription, { planId: 'mensual6', postal: '06700' })).statusCode).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('api/create-gift-checkout', () => {
  const first = () => upcomingDeliveryDates(5)[1];
  const base = () => ({ frequency: 'quincenal', soups: 6, months: 2, recipientName: 'Carolina', recipientPhone: '55 1234 5678', postal: '06700', firstDelivery: first(), message: 'Te quiero', giverName: 'Ana' });

  it('pago único de cobro del plan × meses, sin códigos de descuento', async () => {
    await call(gift, base());
    const p = params();
    expect(p.mode).toBe('payment');
    expect(p.allow_promotion_codes).toBeUndefined();
    expect(p.line_items).toEqual([{ price_data: { currency: 'mxn', unit_amount: 268800, product: products.giftTest }, quantity: 1 }]);
  });

  it('mensual 4 × 1 mes = $530 (envío incluido)', async () => {
    await call(gift, { ...base(), frequency: 'mensual', soups: 4, months: 1 });
    expect(params().line_items[0].price_data.unit_amount).toBe(53000);
  });

  it('crea un código de regalo y guarda los datos en el pago', async () => {
    await call(gift, base());
    const m = params().payment_intent_data.metadata;
    expect(m.gift_code).toMatch(GIFT_CODE_RE);
    expect(params().metadata).toEqual(m);
    expect(m).toMatchObject({ kind: 'gift', recipient_name: 'Carolina', recipient_phone: '5512345678', recipient_postal: '06700', giver_name: 'Ana', deliveries: '4', first_delivery: first() });
    expect(m.delivery_dates.split(',')).toHaveLength(4);
  });

  it('cada regalo tiene su propio código', () => {
    const codes = new Set(Array.from({ length: 500 }, newGiftCode));
    expect(codes.size).toBe(500);
  });

  it('sin nombre, WhatsApp o en otra zona: no cobra', async () => {
    expect((await call(gift, { ...base(), recipientName: '' })).statusCode).toBe(400);
    expect((await call(gift, { ...base(), recipientPhone: '123' })).statusCode).toBe(400);
    expect((await call(gift, { ...base(), postal: '01000' })).statusCode).toBe(400);
    expect((await call(gift, { ...base(), recipientEmail: 'no-es-correo' })).statusCode).toBe(400);
    expect((await call(gift, { ...base(), soups: 8 })).statusCode).toBe(400);
    expect((await call(gift, { ...base(), months: 3 })).statusCode).toBe(400); // desde dic 2026: 1 o 2 meses
    expect(create).not.toHaveBeenCalled();
  });

  it('fecha que ya pasó: 409 con las fechas nuevas', async () => {
    const res = await call(gift, { ...base(), firstDelivery: '2020-01-06' });
    expect(res.statusCode).toBe(409);
    expect(res.body.choices).toEqual(upcomingDeliveryDates(5));
  });
});
