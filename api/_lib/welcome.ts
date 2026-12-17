// Código de bienvenida personal (pop-up): ONDOFIRST-XXXXX, 10% en el primer pedido, uno por correo.
// Vercel no publica los archivos de api/ que empiezan con "_": esto no es una ruta.
//
// El código sale del correo (HMAC con la clave de Stripe): el mismo correo siempre da el mismo código, así que
// no hace falta guardar nada aparte para "uno por correo": basta con buscar el código en Stripe. Si dos correos
// dieran el mismo código (raro: 28 millones de combinaciones), el segundo prueba con el siguiente intento.
import { createHmac } from 'node:crypto';
import type Stripe from 'stripe';
import settings from '../../src/content/settings.json' with { type: 'json' };
import { COMMERCE } from '../../src/commerce/config.js';
import { formatDeliveryDate } from '../../src/commerce/delivery.js';
import { ensureCoupon } from './catalog.js';
import type { SheetOp } from './sheet.js';
import { customerRow, clientesOp } from './clubRecords.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0/O, 1/I/L
const PREFIX = 'ONDOFIRST-';
export const WELCOME_CODE_RE = /^ONDOFIRST-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/;
export const WELCOME_SHEET = 'Bienvenida';
const HEADERS = ['Correo', 'Código', 'Estado', 'Pedido', 'Expira', 'Solicitudes', 'Primera vez', 'Última vez', 'Usado el'];
const MAX_ATTEMPTS = 5;

export const welcomeDays = (): number => Number((settings as any).welcomeCodeDays) || 30;
export const normalizeEmail = (e: unknown) => String(e ?? '').trim().toLowerCase();
export const isValidEmail = (e: string) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export function welcomeCodeFor(email: string, attempt = 0, secret = process.env.STRIPE_SECRET_KEY || ''): string {
  const digest = createHmac('sha256', `ondo-bienvenida|${secret}`).update(`${email}|${attempt}`).digest();
  let code = '';
  for (let i = 0; i < 5; i++) code += ALPHABET[digest[i] % ALPHABET.length];
  return PREFIX + code;
}

// Cupón 10% "una vez" (en la soupscripción solo descuenta el primer cobro). Se crea solo en cada modo.
export const welcomeCouponId = (stripe: Stripe) =>
  ensureCoupon(stripe, `ondo_bienvenida_${COMMERCE.welcomePercent}`, {
    percent_off: COMMERCE.welcomePercent,
    duration: 'once',
    name: `Bienvenida Ondo ${COMMERCE.welcomePercent}%`,
  });

// ¿Este correo ya pagó algo en Ondo? (carrito, soupscripción o regalo). Entonces no le toca código de bienvenida.
export async function hasPaidBefore(stripe: Stripe, email: string): Promise<boolean> {
  const sessions = await stripe.checkout.sessions.list({ customer_details: { email }, status: 'complete', limit: 1 });
  return sessions.data.length > 0;
}

export type WelcomeResult =
  | { status: 'new' | 'resend'; code: string; expiresAt: number }
  | { status: 'skip'; reason: 'buyer' | 'used' | 'expired' | 'collisions' };

export async function issueWelcomeCode(stripe: Stripe, email: string, now: Date = new Date()): Promise<WelcomeResult> {
  if (await hasPaidBefore(stripe, email)) return { status: 'skip', reason: 'buyer' };
  const nowSec = Math.floor(now.getTime() / 1000);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const code = welcomeCodeFor(email, attempt);
    const existing = (await stripe.promotionCodes.list({ code, limit: 1 })).data[0];
    if (existing) {
      if (normalizeEmail(existing.metadata?.email) !== email) continue; // otro correo con el mismo código
      if (existing.times_redeemed >= (existing.max_redemptions ?? 1)) return { status: 'skip', reason: 'used' };
      if (!existing.active || (existing.expires_at && existing.expires_at <= nowSec)) return { status: 'skip', reason: 'expired' };
      return { status: 'resend', code, expiresAt: existing.expires_at ?? nowSec + welcomeDays() * 86400 };
    }
    const expiresAt = nowSec + welcomeDays() * 86400;
    // apiVersion 2024-06-20: el cupón va en `coupon` (los tipos del SDK son de una versión más nueva).
    await stripe.promotionCodes.create({
      coupon: await welcomeCouponId(stripe),
      code,
      max_redemptions: 1,
      expires_at: expiresAt,
      metadata: { kind: 'bienvenida', email },
    } as any);
    return { status: 'new', code, expiresAt };
  }
  return { status: 'skip', reason: 'collisions' };
}

// Fecha de vencimiento en hora de CDMX (AAAA-MM-DD), para el correo y la hoja.
export const mexicoDate = (sec: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(sec * 1000));

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const WHATSAPP = '+52 55 8525 9797';

export function welcomeEmail(code: string, expiresAt: number, siteUrl: string) {
  const site = siteUrl.replace(/\/$/, '');
  const until = formatDeliveryDate(mexicoDate(expiresAt));
  const pct = `${COMMERCE.welcomePercent}%`;
  const subject = `Tu código de bienvenida: ${code}`;
  const text = [
    'Hola.', '',
    `Este es tu código personal con ${pct} en tu primer pedido en Ondo:`, '',
    code, '',
    `Vale hasta el ${until}, una sola vez.`,
    `Úsalo en la tienda (${site}/tienda) o en el primer mes de tu soupscripción (${site}/soupscripciones): ` +
      'en la página de pago, escríbelo en el campo de código promocional.',
    'No aplica a regalos, y no se suma a la sopa de regalo de "Lleva 11, paga 10".', '',
    `Si tienes dudas, escríbenos por WhatsApp (${WHATSAPP}) o responde a este correo.`, '', 'Ondo',
  ].join('\n');
  const p = (s: string, extra = '') => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#1F2E14;${extra}">${s}</p>`;
  const html = `<!DOCTYPE html><html lang="es"><body style="margin:0;padding:0;background:#EEEDD9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEEDD9;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:Inter,Helvetica,Arial,sans-serif;">
<tr><td style="padding:0 4px 16px;font-size:28px;font-weight:800;color:#E8711F;letter-spacing:-0.5px;">ondo</td></tr>
<tr><td style="padding:0 4px;">${p('Hola.')}${p(`Este es tu código personal con <strong>${pct} en tu primer pedido</strong> en Ondo.`)}</td></tr>
<tr><td style="padding:8px 0 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFDF6;border-radius:20px;border:2px solid #2E4419;">
<tr><td style="padding:24px;text-align:center;">
<p style="margin:0 0 4px;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#3E5A22;">Tu código</p>
<p style="margin:0 0 8px;font-size:28px;font-weight:800;letter-spacing:2px;color:#1F2E14;font-family:Menlo,Consolas,monospace;">${esc(code)}</p>
<p style="margin:0 0 18px;font-size:14px;color:#1F2E14;">${pct} · vale hasta el ${esc(until)} · un solo uso</p>
<a href="${esc(site)}/tienda" style="display:inline-block;background:#C2531A;color:#FFFFFF;font-size:17px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:999px;">Escoger mis sopas</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:0 4px;">
${p(`<strong>Cómo usarlo:</strong> arma tu pedido en la <a href="${esc(site)}/tienda" style="color:#2E4419;">tienda</a> o tu <a href="${esc(site)}/soupscripciones" style="color:#2E4419;">soupscripción</a> (aplica al primer mes). En la página de pago, escribe el código en el campo de código promocional.`)}
${p('No aplica a regalos, y no se suma a la sopa de regalo de "Lleva 11, paga 10".', 'font-size:14px;')}
${p(`Si tienes dudas, escríbenos por WhatsApp (${WHATSAPP}) o responde a este correo.`)}
${p('Con apapacho,<br>Ana y Omar · Ondo', 'margin-top:20px;')}
</td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text };
}

// Hoja: fila en "Bienvenida" (una por correo), la persona en "Clientes" y el correo con el código.
// El correo sale como mucho una vez al día por código (si alguien lo pide varias veces, no se le llena el buzón).
export function welcomeOps(email: string, result: Extract<WelcomeResult, { code: string }>, siteUrl: string, now: Date): SheetOp[] {
  const msg = welcomeEmail(result.code, result.expiresAt, siteUrl);
  const day = mexicoDate(Math.floor(now.getTime() / 1000));
  return [
    {
      type: 'upsert', sheet: WELCOME_SHEET, headers: HEADERS,
      rows: [{
        key: email,
        fields: { Correo: email, 'Código': result.code, Expira: mexicoDate(result.expiresAt), 'Última vez': now.toISOString() },
        fieldsIfNew: { Estado: 'enviado', 'Primera vez': now.toISOString() },
        fieldsAdd: { Solicitudes: 1 },
      }],
    },
    ...clientesOp([customerRow({ email, origin: 'pop-up bienvenida' }, now)]),
    { type: 'email', onceKey: `bienvenida-${result.code}-${day}`, to: email, subject: msg.subject, text: msg.text, html: msg.html },
  ];
}

// Después del pago: si se usó un código de bienvenida, su fila pasa a "usado" con el pedido.
export function promotionCodeIds(session: any): string[] {
  const discounts: any[] = session?.total_details?.breakdown?.discounts || [];
  return discounts.map(d => d?.discount?.promotion_code).map(pc => (typeof pc === 'string' ? pc : pc?.id)).filter(Boolean);
}

export function welcomeUsedOps(sessionId: string, promotionCodes: { metadata?: Record<string, string> | null }[], now: Date): SheetOp[] {
  const rows = promotionCodes
    .filter(pc => pc.metadata?.kind === 'bienvenida' && pc.metadata?.email)
    .map(pc => ({ key: normalizeEmail(pc.metadata!.email), fields: { Estado: 'usado', Pedido: sessionId, 'Usado el': now.toISOString() } }));
  return rows.length ? [{ type: 'upsert', sheet: WELCOME_SHEET, headers: HEADERS, rows }] : [];
}
