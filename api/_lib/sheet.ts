// Envío a la hoja de Google (Apps Script de docs/apps-script/pedidos.gs, ORDERS_WEBHOOK_URL).
// Apps Script responde al POST con un 302 a la URL del resultado: fetch lo sigue con GET.
import { COMMERCE } from '../../src/commerce/config.js';
import { isTestMode } from './catalog.js';

export type SheetFields = Record<string, string | number | boolean | null | undefined>;
// fieldsAdd: suma al número que ya tenga la celda (ej. Veces + 1); necesita el Apps Script de dic 2026 (v2.1).
export interface SheetRow { key: string; fields: SheetFields; fieldsIfNew?: SheetFields; fieldsAdd?: Record<string, number> }
export type SheetOp =
  | { type: 'upsert'; sheet: string; headers?: string[]; rows: SheetRow[] }
  | { type: 'email'; onceKey: string; to: string; subject: string; text: string; html?: string;
      inlineImages?: Record<string, string>; fromName?: string; replyTo?: string };

export async function postToSheet(body: Record<string, unknown>): Promise<any> {
  const url = process.env.ORDERS_WEBHOOK_URL;
  if (!url) throw new Error('ORDERS_WEBHOOK_URL no está configurada');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: process.env.ORDERS_WEBHOOK_TOKEN || '', reviewEmail: COMMERCE.reviewEmail, ...body }),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`La hoja respondió ${res.status}`);
  const result: any = await res.json().catch(() => ({}));
  if (result?.ok !== true) throw new Error(`La hoja no confirmó: ${result?.error || 'sin respuesta'}`);
  return result;
}

// Varias filas y correos en una sola llamada (todo o error: Stripe reintenta y las filas se actualizan por clave).
export const runSheetOps = (ops: SheetOp[]) => postToSheet({ action: 'batch', ops: isTestMode() ? markTestOps(ops) : ops });

// Modo test (Preview con sk_test_) escribe en la misma hoja que producción: los pagos de prueba se marcan
// para que nadie los entregue. Estado y Origen empiezan con "PRUEBA · " y los correos llevan "[Prueba]".
export const TEST_MARK = 'PRUEBA · ';
const MARKED = ['Estado', 'Origen'];
const markFields = (f: SheetFields | undefined) => {
  if (!f) return f;
  const out: SheetFields = { ...f };
  for (const k of MARKED) if (out[k] !== undefined && out[k] !== '') out[k] = `${TEST_MARK}${out[k]}`;
  return out;
};
export function markTestOps(ops: SheetOp[]): SheetOp[] {
  return ops.map(op => op.type === 'email'
    ? { ...op, subject: `[Prueba] ${op.subject}` }
    : { ...op, rows: op.rows.map(r => ({ ...r, fields: markFields(r.fields)!, fieldsIfNew: markFields(r.fieldsIfNew) })) });
}

// Pedido del carrito en modo test: mismo aviso en Estado y en el nombre (que sale en el correo de revisión).
export function markTestOrder<T extends { status: string; name: string }>(order: T): T {
  return isTestMode() ? { ...order, status: `${TEST_MARK}${order.status}`, name: `[Prueba] ${order.name}` } : order;
}
