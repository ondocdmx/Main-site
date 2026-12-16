// Correo con la tarjeta del regalo para quien lo compró: código, QR, link de activación y su mensaje.
// Lo manda el Apps Script (MailApp, desde la cuenta de Ondo); el QR va como imagen adjunta en línea (cid:qr).
import QRCode from 'qrcode';
import { formatDeliveryDate } from '../../src/commerce/delivery.js';
import { activationLink, giftPlanLine, type Gift } from './clubRecords.js';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const WHATSAPP = '+52 55 8525 9797';

export async function giftQrBase64(g: Gift): Promise<string> {
  const png = await QRCode.toBuffer(activationLink(g), {
    width: 360, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1F2E14', light: '#FFFDF6' },
  });
  return png.toString('base64');
}

export function giftEmail(g: Gift, buyerName: string) {
  const link = activationLink(g);
  const share = `${g.recipientName}, te regalé sopa de Ondo. Actívala aquí con el código ${g.code}: ${link}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(share)}`;
  const first = g.firstDelivery ? formatDeliveryDate(g.firstDelivery) : '';
  const hello = buyerName ? `Hola, ${buyerName.split(' ')[0]}.` : 'Hola.';
  const subject = `Tu regalo Ondo para ${g.recipientName} está listo`;

  const text = [
    hello, '',
    `Gracias por regalar sopa. Tu regalo para ${g.recipientName} está pagado.`,
    `Para activarlo, ${g.recipientName} entra a este link, escoge sus sopas y nos dice dónde entregarlas:`, '',
    link, `Código: ${g.code}`, '',
    `Regalo: ${giftPlanLine(g)}.`, first ? `Primera entrega sugerida: ${first} (se puede cambiar al activarlo).` : null, '',
    `Mándale el link cuando quieras: reenvía este correo, compártelo por WhatsApp o imprime la tarjeta. ` +
      `${g.recipientName} tiene 60 días desde la compra para activarlo.`,
    `Si tienes dudas, escríbenos por WhatsApp (${WHATSAPP}) o responde a este correo.`, '', 'Ondo',
  ].filter(v => v !== null).join('\n');

  const p = (s: string, extra = '') => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#1F2E14;${extra}">${s}</p>`;
  const html = `<!DOCTYPE html><html lang="es"><body style="margin:0;padding:0;background:#EEEDD9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEEDD9;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:Inter,Helvetica,Arial,sans-serif;">
<tr><td style="padding:0 4px 16px;font-size:28px;font-weight:800;color:#E8711F;letter-spacing:-0.5px;">ondo</td></tr>
<tr><td style="padding:0 4px;">
${p(esc(hello))}
${p(`Gracias por regalar sopa. Tu regalo para <strong>${esc(g.recipientName)}</strong> está pagado. Esta es su tarjeta: con el código, escoge sus sopas y nos dice dónde entregarlas.`)}
</td></tr>
<tr><td style="padding:8px 0 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFDF6;border-radius:20px;border:2px solid #2E4419;">
<tr><td style="padding:24px 24px 8px;text-align:center;">
<p style="margin:0 0 4px;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#3E5A22;">Regalo Ondo</p>
<p style="margin:0 0 12px;font-size:26px;font-weight:800;color:#1F2E14;">Para ${esc(g.recipientName)}</p>
${g.message ? `<p style="margin:0 0 8px;font-size:17px;line-height:1.5;font-style:italic;color:#1F2E14;">"${esc(g.message)}"</p>` : ''}
${g.giverName ? `<p style="margin:0 0 16px;font-size:15px;color:#3E5A22;">De parte de ${esc(g.giverName)}</p>` : ''}
<img src="cid:qr" width="180" height="180" alt="Código QR para activar el regalo" style="display:block;margin:8px auto 12px;border:0;">
<p style="margin:0 0 4px;font-size:13px;color:#3E5A22;">Código</p>
<p style="margin:0 0 18px;font-size:28px;font-weight:800;letter-spacing:2px;color:#1F2E14;font-family:Menlo,Consolas,monospace;">${esc(g.code)}</p>
<a href="${esc(link)}" style="display:inline-block;background:#C2531A;color:#FFFFFF;font-size:17px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:999px;">Activar el regalo</a>
<p style="margin:16px 0 20px;font-size:14px;line-height:1.5;color:#1F2E14;">${esc(giftPlanLine(g))}${first ? `<br>Primera entrega sugerida: ${esc(first)}` : ''}</p>
</td></tr></table>
</td></tr>
<tr><td style="padding:0 4px;">
${p(`<strong>Cómo mandarlo:</strong> reenvía este correo, <a href="${esc(wa)}" style="color:#2E4419;">compártelo por WhatsApp</a> o imprime la tarjeta. ${esc(g.recipientName)} tiene 60 días desde la compra para activarlo. El link es este: <a href="${esc(link)}" style="color:#2E4419;word-break:break-all;">${esc(link)}</a>`)}
${p(`Si tienes dudas, escríbenos por WhatsApp (${WHATSAPP}) o responde a este correo.`)}
${p('Con apapacho,<br>Ana y Omar · Ondo', 'margin-top:20px;')}
</td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text };
}
