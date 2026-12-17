import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isPostalInZone } from '../src/commerce/delivery.js';
import { runSheetOps } from './_lib/sheet.js';

// Cada código postal que alguien escribe en el sitio (src/components/usePostalLog.ts), sumado por código en la
// pestaña "Códigos postales" de la hoja (Apps Script v2): veces, si está en zona, dónde se escribió por última vez.
// Sin datos personales. Público: solo acepta un código de 5 dígitos y un origen conocido.
const ORIGINS = ['carrito', 'soupscripción', 'regalo', 'activación'];
export const POSTAL_SHEET = 'Códigos postales';
const HEADERS = ['Código postal', 'En zona', 'Veces', 'Origen', 'Primera vez', 'Última vez'];

export function postalLogOps(postal: string, origin: string, now: Date) {
  return [{
    type: 'upsert' as const, sheet: POSTAL_SHEET, headers: HEADERS,
    rows: [{
      key: postal,
      fields: { 'En zona': isPostalInZone(postal) ? 'sí' : 'no', Origen: origin, 'Última vez': now.toISOString() },
      fieldsIfNew: { 'Primera vez': now.toISOString() },
      fieldsAdd: { Veces: 1 },
    }],
  }];
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const postal = String(req.body?.postal || '');
  const origin = String(req.body?.origin || '');
  if (!/^\d{5}$/.test(postal) || !ORIGINS.includes(origin)) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  try {
    await runSheetOps(postalLogOps(postal, origin, new Date()));
    res.json({ ok: true });
  } catch (err: any) {
    console.error('log-postal:', err?.message);
    res.status(500).json({ error: 'server' });
  }
}
