// api/gift.ts: buscar el regalo por código y activarlo (hoja + pago marcado). Stripe y la hoja simulados.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const search = vi.fn();
const piUpdate = vi.fn();
vi.mock('stripe', () => ({
  default: vi.fn().mockImplementation(() => ({ paymentIntents: { search, update: piUpdate } })),
}));

process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.ORDERS_WEBHOOK_URL = 'https://script.test/exec';
process.env.ORDERS_WEBHOOK_TOKEN = 'tok';

const { default: handler, firstChoices, isExpired } = await import('../api/gift');
const { upcomingDeliveryDates } = await import('../src/commerce/delivery');
const { giftFromMetadata } = await import('../api/_lib/clubRecords');

const sheet = vi.fn();
vi.stubGlobal('fetch', sheet);

const [D1, D2] = upcomingDeliveryDates(2);
const META = {
  kind: 'gift', gift_code: 'SOPA-ABC234', gift_status: 'pagado', plan_id: 'mensual4', frequency: 'mensual', soups_per_delivery: '4',
  months: '2', deliveries: '2', first_delivery: D2, recipient_name: 'Carolina', recipient_phone: '5512345678', recipient_email: 'caro@example.com',
  recipient_postal: '06700', giver_name: 'Ana', message: 'Hola', tastes: '',
};
const SOUP = '676a3037-59e9-4789-9c82-ab643aafc7d9';

async function call(method: string, data: any) {
  const res: any = { statusCode: 200, body: null, headers: {} };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: any) => { res.body = b; return res; };
  res.setHeader = (k: string, v: string) => { res.headers[k] = v; };
  await handler((method === 'GET' ? { method, query: data } : { method, body: data, query: {} }) as any, res);
  return res;
}
const activation = (over: any = {}) => ({
  code: 'SOPA-ABC234', firstDelivery: D1, ondoChooses: false, firstSoups: [{ id: SOUP, quantity: 4 }], taste: 'todo', allergies: '',
  fullName: 'Carolina Ruiz', phone: '55 1234 5678', street: 'Calle 3 #4', hood: 'Roma', postal: '06700', notes: '', slot: 'slot_10_14', optIn: true,
  ...over,
});

beforeEach(() => {
  for (const f of [search, piUpdate, sheet]) f.mockReset();
  search.mockResolvedValue({ data: [{ id: 'pi_gift', created: Math.floor(Date.now() / 1000) - 86_400, metadata: META }] });
  piUpdate.mockResolvedValue({});
  sheet.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
});

describe('GET /api/gift', () => {
  it('devuelve el regalo sin teléfonos ni correos', async () => {
    const res = await call('GET', { code: 'sopa-abc234' });
    expect(search).toHaveBeenCalledWith({ query: "metadata['gift_code']:'SOPA-ABC234' AND status:'succeeded'", limit: 1 });
    expect(res.body).toMatchObject({ code: 'SOPA-ABC234', activated: false, recipientName: 'Carolina', giverName: 'Ana', soups: 4, deliveries: 2, demo: false });
    expect(JSON.stringify(res.body)).not.toMatch(/5512345678|caro@example/);
    expect(res.body.choices).toContain(D2);
  });

  it('código mal escrito: 400 sin buscar; no existe: 404', async () => {
    expect((await call('GET', { code: 'SOPA-1' })).statusCode).toBe(400);
    expect(search).not.toHaveBeenCalled();
    search.mockResolvedValue({ data: [] });
    expect((await call('GET', { code: 'SOPA-ZZZ999' })).statusCode).toBe(404);
  });

  it('SOPA-PRUEBA en modo test: regalo de ejemplo sin buscar en Stripe', async () => {
    const res = await call('GET', { code: 'SOPA-PRUEBA' });
    expect(res.body).toMatchObject({ demo: true, recipientName: 'Carolina', soups: 6 });
    expect(search).not.toHaveBeenCalled();
  });
});

describe('POST /api/gift (activar)', () => {
  it('escribe las entregas en la hoja y después marca el pago como activado', async () => {
    const res = await call('POST', activation());
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true, firstDelivery: D1 });
    expect(res.body.dates).toHaveLength(2);
    const body = JSON.parse(sheet.mock.calls[0][1].body);
    const pedidos = body.ops.find((o: any) => o.sheet === 'Pedidos');
    expect(pedidos.rows.map((r: any) => r.key)).toEqual(['SOPA-ABC234#1', 'SOPA-ABC234#2']);
    expect(pedidos.rows[0].fieldsIfNew).toMatchObject({ 'Teléfono': '5512345678', Franja: '10–14 h', Correo: 'caro@example.com' });
    expect(pedidos.rows[0].fieldsIfNew.Sopas).toMatch(/ x4$/);
    expect(piUpdate).toHaveBeenCalledWith('pi_gift', { metadata: expect.objectContaining({ gift_status: 'activado', first_delivery: D1 }) });
  });

  it('no se activa dos veces', async () => {
    search.mockResolvedValue({ data: [{ id: 'pi_gift', metadata: { ...META, gift_status: 'activado' } }] });
    expect((await call('POST', activation())).body).toEqual({ error: 'already_active' });
    expect(sheet).not.toHaveBeenCalled();
  });

  it('rechaza fecha cerrada (409 con opciones), sopas que no cuadran, CP fuera de zona y sin permiso de WhatsApp', async () => {
    const late = await call('POST', activation({ firstDelivery: '2020-01-06' }));
    expect(late.statusCode).toBe(409);
    expect(late.body.choices).toEqual(firstChoices(giftFromMetadata(META)));
    expect((await call('POST', activation({ firstSoups: [{ id: SOUP, quantity: 3 }] }))).body).toEqual({ error: 'soups' });
    expect((await call('POST', activation({ postal: '99999' }))).body).toEqual({ error: 'postal' });
    expect((await call('POST', activation({ optIn: false }))).body).toEqual({ error: 'opt_in' });
    expect((await call('POST', activation({ slot: 'x' }))).body).toEqual({ error: 'address' });
    expect(sheet).not.toHaveBeenCalled();
    expect(piUpdate).not.toHaveBeenCalled();
  });

  it('si la hoja falla, 500 y el regalo sigue sin activar', async () => {
    sheet.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    expect((await call('POST', activation({ ondoChooses: true, firstSoups: [] }))).statusCode).toBe(500);
    expect(piUpdate).not.toHaveBeenCalled();
  });

  it('SOPA-PRUEBA: responde como si se activara, sin escribir nada', async () => {
    const choices = (await call('GET', { code: 'SOPA-PRUEBA' })).body.choices;
    const res = await call('POST', activation({ code: 'SOPA-PRUEBA', firstDelivery: choices[0], ondoChooses: true }));
    expect(res.body).toMatchObject({ ok: true, demo: true });
    expect(sheet).not.toHaveBeenCalled();
  });
});

describe('plazo de activación (60 días desde el pago)', () => {
  const DAY = 86_400;
  it('vence al pasar 60 días exactos', () => {
    const paid = 1_800_000_000;
    expect(isExpired(paid, new Date((paid + 60 * DAY - 60) * 1000))).toBe(false);
    expect(isExpired(paid, new Date((paid + 60 * DAY + 60) * 1000))).toBe(true);
  });

  it('regalo vencido: GET lo dice y POST responde 410 sin escribir nada', async () => {
    search.mockResolvedValue({ data: [{ id: 'pi_gift', created: Math.floor(Date.now() / 1000) - 61 * DAY, metadata: META }] });
    expect((await call('GET', { code: 'SOPA-ABC234' })).body).toMatchObject({ expired: true, activated: false });
    const res = await call('POST', activation());
    expect(res.statusCode).toBe(410);
    expect(res.body).toEqual({ error: 'expired' });
    expect(sheet).not.toHaveBeenCalled();
    expect(piUpdate).not.toHaveBeenCalled();
  });

  it('un regalo ya activado no cuenta como vencido', async () => {
    search.mockResolvedValue({ data: [{ id: 'pi_gift', created: Math.floor(Date.now() / 1000) - 90 * DAY, metadata: { ...META, gift_status: 'activado' } }] });
    expect((await call('GET', { code: 'SOPA-ABC234' })).body).toMatchObject({ expired: false, activated: true });
  });
});
