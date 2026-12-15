// Pantalla de "gracias" al volver de Stripe (/soupscripciones?pago=ok&session_id=… y /regala?pago=ok&…).
// Lee el resumen en api/club-summary.ts. Del regalo muestra el código y el link de activación para que
// quien pagó se lo dé a su persona (el correo con la tarjeta llega en el paso 2).
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle, Copy, MessageCircle } from 'lucide-react';
import { formatDeliveryDate } from '../../commerce/delivery';
import { CTA, Rich, type Lang } from './ClubParts';
import { CLUB, makeT } from './clubCopy';

type Summary = {
  kind: 'gift' | 'subscription'; paid: boolean; soups: number; frequency: string; firstDelivery: string;
  giftCode?: string; recipientName?: string;
};

export function returnedFromStripe(): string {
  const q = new URLSearchParams(window.location.search);
  const id = q.get('session_id') || '';
  return q.get('pago') === 'ok' && /^cs_(test|live)_[A-Za-z0-9]+$/.test(id) ? id : '';
}

export default function ClubThanks({ lang, sessionId, activationRoute }: { lang: Lang; sessionId: string; activationRoute: string }) {
  const t = makeT(lang);
  const S = CLUB.shared;
  const [summary, setSummary] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    fetch(`/api/club-summary?session_id=${encodeURIComponent(sessionId)}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setSummary)
      .catch(() => setFailed(true));
  }, [sessionId]);
  useEffect(() => { if (summary) heading.current?.focus(); }, [summary]);

  if (failed) return null; // sin resumen, la página se ve normal
  if (!summary) return <div className="min-h-[200px]" aria-busy="true" />;

  const box = 'max-w-[720px] mx-auto px-5 md:px-8 py-10 md:py-14';
  const freq = (summary.frequency === 'quincenal' ? S.quincenal : S.mensual)[lang].toLowerCase();
  const fecha = summary.firstDelivery ? formatDeliveryDate(summary.firstDelivery, lang) : '';

  if (!summary.paid) {
    return <section className={box}><p className="font-body text-[17px]" role="status">{t(S.thanksPending)}</p></section>;
  }

  const kicker = (
    <p className="inline-flex items-center gap-2 font-body font-semibold text-[13px] tracking-[0.12em] uppercase text-brand-mid">
      <CheckCircle className="w-5 h-5" aria-hidden="true" />{t(S.thanksKicker)}
    </p>
  );

  if (summary.kind === 'subscription') {
    const C = CLUB.soupscription;
    return (
      <section className={box} aria-labelledby="gracias-titulo">
        {kicker}
        <h2 id="gracias-titulo" ref={heading} tabIndex={-1} className="mt-3 font-title font-extrabold text-[36px] md:text-[48px] leading-tight outline-none">{t(C.thanksTitle)}</h2>
        <p className="mt-4 font-body text-[18px] leading-relaxed"><Rich text={t(C.thanksText, { sopas: String(summary.soups), frecuencia: freq, fecha })} /></p>
      </section>
    );
  }

  const C = CLUB.gift;
  const nombre = summary.recipientName || '';
  const code = summary.giftCode || '';
  const link = `${window.location.origin}${activationRoute}?codigo=${encodeURIComponent(code)}`;
  const share = `https://wa.me/?text=${encodeURIComponent(t(C.thanksShare, { nombre, codigo: code, link }))}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* sin portapapeles: el link se ve abajo */ }
  };

  return (
    <section className={box} aria-labelledby="gracias-titulo">
      {kicker}
      <h2 id="gracias-titulo" ref={heading} tabIndex={-1} className="mt-3 font-title font-extrabold text-[36px] md:text-[48px] leading-tight outline-none">{t(C.thanksTitle, { nombre })}</h2>
      <p className="mt-4 font-body text-[18px] leading-relaxed">{t(C.thanksText, { nombre })}</p>
      <div className="mt-6 rounded-2xl bg-brand-deep text-white p-6">
        <p className="font-body font-semibold text-[13px] tracking-[0.12em] uppercase text-white/85">{t(C.thanksCodeLabel)}</p>
        <p className="mt-1 font-title font-extrabold text-[40px] tracking-wider leading-none select-all">{code}</p>
        <p className="mt-4 font-body text-[15px] break-all text-white/90">{link}</p>
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <a href={share} target="_blank" rel="noopener noreferrer" className={`${CTA} gap-2`}>
            <MessageCircle className="w-5 h-5" aria-hidden="true" />{t(C.thanksWhatsapp)}
          </a>
          <button type="button" onClick={copy} className="min-h-[52px] px-6 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-cream text-brand-ink font-title font-bold text-[18px]">
            <Copy className="w-5 h-5" aria-hidden="true" />{copied ? t(C.thanksCopied) : t(C.thanksCopy)}
          </button>
        </div>
        <p className="sr-only" aria-live="polite">{copied ? t(C.thanksCopied) : ''}</p>
      </div>
      <p className="mt-4 font-body text-[16px] text-brand-ink/85">{t(C.thanksSave, { nombre })}</p>
    </section>
  );
}
