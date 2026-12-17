// api/welcome-code.ts + api/_lib/welcome.ts: código de bienvenida personal por correo. Stripe y la hoja simulados.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sessionsList = vi.fn();
const promoList = vi.fn();
const promoCreate = vi.fn();
const couponRetrieve = vi.fn();
vi.mock('stripe', () => ({
  default: vi.fn().mockImplementation(() => ({
    checkout: { sessions: { list: sessionsList } },
    promotionCodes: { list: promoList, create: promoCreate },
    coupons: { retrieve: couponRetrieve, create: vi.fn() },
  })),
}));

process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.ORDERS_WEBHOOK_URL = 'https://script.test/exec';
process.env.ORDERS_WEBHOOK_TOKEN = 'tok';
process.env.FRONTEND_URL = 'https://www.ondoclub.com';

const { default: handler } = await import('../api/welcome-code');
const { welcomeCodeFor, WELCOME_CODE_RE, welcomeUsedOps, promotionCodeIds, welcomeEmail } = await import('../api/_lib/welcome');

const sheet = vi.fn();
vi.stubGlobal('fetch', sheet);

async function call(body: any) {
  const res: any = { statusCode: 200, body: null };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: any) => { res.body = b; return res; };
  await handler({ method: 'POST', body, headers: {} } as any, res);
  return res;
}
const sheetOps = () => JSON.parse(sheet.mock.calls[0][1].body).ops;
const NOW = Math.floor(Date.now() / 1000);

beforeEach(() => {
  for (const f of [sessionsList, promoList, promoCreate, couponRetrieve, sheet]) f.mockReset();
  sessionsList.mockResolvedValue({ data: [] });
  promoList.mockResolvedValue({ data: [] });
  promoCreate.mockResolvedValue({ id: 'promo_1' });
  couponRetrieve.mockResolvedValue({ id: 'ondo_bienvenida_10' });
  sheet.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
});

describe('código', () => {
  it('ONDOFIRST- + 5 caracteres, siempre el mismo para el mismo correo', () => {
    const a = welcomeCodeFor('ana@example.com');
    expect(a).toMatch(WELCOME_CODE_RE);
    expect(welcomeCodeFor('ana@example.com')).toBe(a);
    expect(welcomeCodeFor('ana@example.com', 1)).not.toBe(a);
    expect(welcomeCodeFor('beto@example.com')).not.toBe(a);
  });

  it('el correo dice el código, la fecha y que no aplica a regalos', () => {
    const { subject, text, html } = welcomeEmail('ONDOFIRST-ABCDE', NOW + 30 * 86400, 'https://www.ondoclub.com');
    expect(subject).toContain('ONDOFIRST-ABCDE');
    expect(text).toMatch(/10%/);
    expect(text).toMatch(/No aplica a regalos/);
    expect(html).toContain('https://www.ondoclub.com/tienda');
  });
});

describe('POST /api/welcome-code', () => {
  it('correo nuevo: crea el código en Stripe (1 uso, 30 días) y lo manda por correo; la respuesta no lo trae', async () => {
    const res = await call({ email: '  Ana@Example.com ' });
    expect(res.body).toEqual({ ok: true });
    const code = welcomeCodeFor('ana@example.com');
    const params = promoCreate.mock.calls[0][0];
    expect(params).toMatchObject({ coupon: 'ondo_bienvenida_10', code, max_redemptions: 1, metadata: { kind: 'bienvenida', email: 'ana@example.com' } });
    expect(params.expires_at - NOW).toBeGreaterThanOrEqual(30 * 86400 - 5);
    const ops = sheetOps();
    expect(ops.find((o: any) => o.sheet === 'Bienvenida').rows[0]).toMatchObject({ key: 'ana@example.com', fields: { 'Código': code } });
    expect(ops.find((o: any) => o.sheet === 'Clientes')).toBeTruthy();
    const email = ops.find((o: any) => o.type === 'email');
    expect(email).toMatchObject({ to: 'ana@example.com' });
    expect(email.subject).toContain(code);
    expect(JSON.stringify(res.body)).not.toContain('ONDOFIRST');
  });

  it('ya compró antes: no hay código ni correo, misma respuesta', async () => {
    sessionsList.mockResolvedValue({ data: [{ id: 'cs_1' }] });
    const res = await call({ email: 'ana@example.com' });
    expect(res.body).toEqual({ ok: true });
    expect(sessionsList).toHaveBeenCalledWith({ customer_details: { email: 'ana@example.com' }, status: 'complete', limit: 1 });
    expect(promoCreate).not.toHaveBeenCalled();
    expect(sheet).not.toHaveBeenCalled();
  });

  it('ya lo pidió: reenvía el mismo código sin crear otro', async () => {
    const code = welcomeCodeFor('ana@example.com');
    promoList.mockResolvedValue({ data: [{ code, active: true, times_redeemed: 0, max_redemptions: 1, expires_at: NOW + 86400, metadata: { email: 'ana@example.com' } }] });
    await call({ email: 'ana@example.com' });
    expect(promoCreate).not.toHaveBeenCalled();
    expect(sheetOps().find((o: any) => o.type === 'email').subject).toContain(code);
  });

  it('ya lo usó o venció: no se manda nada', async () => {
    const code = welcomeCodeFor('ana@example.com');
    promoList.mockResolvedValue({ data: [{ code, active: true, times_redeemed: 1, max_redemptions: 1, metadata: { email: 'ana@example.com' } }] });
    await call({ email: 'ana@example.com' });
    promoList.mockResolvedValue({ data: [{ code, active: true, times_redeemed: 0, max_redemptions: 1, expires_at: NOW - 10, metadata: { email: 'ana@example.com' } }] });
    await call({ email: 'ana@example.com' });
    expect(promoCreate).not.toHaveBeenCalled();
    expect(sheet).not.toHaveBeenCalled();
  });

  it('el código ya es de otro correo: usa el siguiente intento', async () => {
    promoList.mockResolvedValueOnce({ data: [{ code: 'x', active: true, times_redeemed: 0, metadata: { email: 'otra@example.com' } }] });
    await call({ email: 'ana@example.com' });
    expect(promoCreate.mock.calls[0][0].code).toBe(welcomeCodeFor('ana@example.com', 1));
  });

  it('correo inválido: 400; campo trampa lleno: ok sin hacer nada', async () => {
    expect((await call({ email: 'ana@' })).statusCode).toBe(400);
    const res = await call({ email: 'bot@example.com', empresa: 'Acme' });
    expect(res.body).toEqual({ ok: true });
    expect(sessionsList).not.toHaveBeenCalled();
  });

  it('en modo test la fila y el correo llegan marcados como prueba', async () => {
    await call({ email: 'ana@example.com' });
    const ops = sheetOps();
    expect(ops.find((o: any) => o.type === 'email').subject).toMatch(/^\[Prueba\]/);
    expect(ops.find((o: any) => o.sheet === 'Bienvenida').rows[0].fieldsIfNew.Estado).toBe('PRUEBA · enviado');
  });
});

describe('después del pago', () => {
  it('marca como usado solo los códigos de bienvenida', () => {
    const session = { id: 'cs_9', total_details: { breakdown: { discounts: [{ discount: { promotion_code: 'promo_a' } }, { discount: { promotion_code: null } }] } } };
    expect(promotionCodeIds(session)).toEqual(['promo_a']);
    const ops = welcomeUsedOps('cs_9', [{ metadata: { kind: 'bienvenida', email: 'Ana@example.com' } }, { metadata: {} }], new Date());
    expect(ops).toHaveLength(1);
    expect((ops[0] as any).rows).toEqual([expect.objectContaining({ key: 'ana@example.com', fields: expect.objectContaining({ Estado: 'usado', Pedido: 'cs_9' }) })]);
  });
});
