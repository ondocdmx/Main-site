import Stripe from 'stripe';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { PREVIEW_LIVE_KEY_ERROR, isLiveKeyOnPreview } from './_lib/catalog.js';
import { runSheetOps } from './_lib/sheet.js';
import { isValidEmail, issueWelcomeCode, normalizeEmail, welcomeOps } from './_lib/welcome.js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as any,
});

// Pop-up de bienvenida (src/components/WelcomePopup.tsx): manda por correo un código personal ONDOFIRST-XXXXX.
// La respuesta es la misma pase lo que pase (código nuevo, reenvío, ya compró, ya lo usó): así el pop-up no
// revela quién es cliente. El código nunca va en la respuesta, solo en el correo.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (isLiveKeyOnPreview()) {
    res.status(500).json({ error: PREVIEW_LIVE_KEY_ERROR });
    return;
  }
  // Campo trampa: invisible para personas; los bots lo llenan.
  if (String(req.body?.empresa || '').trim()) {
    res.json({ ok: true });
    return;
  }
  const email = normalizeEmail(req.body?.email);
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'invalid_email' });
    return;
  }
  try {
    const now = new Date();
    const result = await issueWelcomeCode(stripe, email, now);
    if (result.status !== 'skip') {
      const site = process.env.FRONTEND_URL || (typeof req.headers.origin === 'string' && req.headers.origin) || 'https://www.ondoclub.com';
      await runSheetOps(welcomeOps(email, result, site, now));
    }
    res.json({ ok: true });
  } catch (err: any) {
    console.error('welcome-code:', err?.message);
    res.status(500).json({ error: 'server' });
  }
}
