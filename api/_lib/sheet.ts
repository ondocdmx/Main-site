// Envío a la hoja de Google (Apps Script de docs/apps-script/pedidos.gs, ORDERS_WEBHOOK_URL).
// Apps Script responde al POST con un 302 a la URL del resultado: fetch lo sigue con GET.
import { COMMERCE } from '../../src/commerce/config.js';

export type SheetFields = Record<string, string | number | boolean | null | undefined>;
export interface SheetRow { key: string; fields: SheetFields; fieldsIfNew?: SheetFields }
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
export const runSheetOps = (ops: SheetOp[]) => postToSheet({ action: 'batch', ops });
