// api/log-postal.ts: cada código postal escrito en el sitio se suma en la pestaña "Códigos postales".
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.ORDERS_WEBHOOK_URL = 'https://script.test/exec';
process.env.ORDERS_WEBHOOK_TOKEN = 'tok';
process.env.STRIPE_SECRET_KEY = 'sk_live_x';

const { default: handler } = await import('../api/log-postal');
const sheet = vi.fn();
vi.stubGlobal('fetch', sheet);

async function call(body: any) {
  const res: any = { statusCode: 200, body: null };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: any) => { res.body = b; return res; };
  await handler({ method: 'POST', body } as any, res);
  return res;
}

beforeEach(() => {
  sheet.mockReset();
  sheet.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
});

describe('api/log-postal', () => {
  it('suma el código (Veces + 1), dice si está en zona y dónde se escribió; sin datos personales', async () => {
    expect((await call({ postal: '06700', origin: 'carrito' })).body).toEqual({ ok: true });
    const op = JSON.parse(sheet.mock.calls[0][1].body).ops[0];
    expect(op).toMatchObject({ type: 'upsert', sheet: 'Códigos postales' });
    expect(op.headers[0]).toBe('Código postal');
    expect(op.rows[0]).toMatchObject({ key: '06700', fields: { 'En zona': 'sí', Origen: 'carrito' }, fieldsAdd: { Veces: 1 } });
    await call({ postal: '01000', origin: 'regalo' });
    expect(JSON.parse(sheet.mock.calls[1][1].body).ops[0].rows[0].fields['En zona']).toBe('no');
  });

  it('rechaza códigos y orígenes inválidos sin escribir', async () => {
    expect((await call({ postal: '0670', origin: 'carrito' })).statusCode).toBe(400);
    expect((await call({ postal: '06700', origin: 'x' })).statusCode).toBe(400);
    expect(sheet).not.toHaveBeenCalled();
  });

  it('en modo test, el origen va marcado como prueba', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_x';
    try {
      await call({ postal: '06700', origin: 'carrito' });
      expect(JSON.parse(sheet.mock.calls[0][1].body).ops[0].rows[0]).toMatchObject({ fields: { Origen: 'PRUEBA · carrito' }, fieldsAdd: { Veces: 1 } });
    } finally {
      process.env.STRIPE_SECRET_KEY = 'sk_live_x';
    }
  });
});
