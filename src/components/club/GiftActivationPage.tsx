// /regala/activar: donde la persona que recibe el regalo lo activa con el código de su tarjeta, escoge las
// sopas de su primera entrega (las siguientes las escogemos con ella) y nos dice a dónde llevarlas.
// El regalo sale de api/gift.ts (pago de Stripe); al confirmar, las entregas se escriben en la hoja y Ondo recibe un aviso.
// En modo test, el código SOPA-PRUEBA muestra un regalo de ejemplo que no guarda nada.
import React, { useEffect, useState } from 'react';
import { COMMERCE } from '../../commerce/config';
import { GIFT_OPTIONS } from '../../commerce/plans';
import { formatDeliveryDate } from '../../commerce/delivery';
import type { Frequency } from '../../commerce/plans';
import { SoupPicker, emptyPick, pickDone, pickItems, pickableSoups, type Pick } from './SoupPicker';
import { CTA, H2, INPUT, LABEL, Pills, checkPostal, type Lang } from './ClubParts';
import { CLUB, makeT } from './clubCopy';
import { whatsappLink } from '../../commerce/whatsapp';
import { usePostalLog } from '../usePostalLog';

const A = CLUB.activation;
const S = CLUB.shared;

// Lo que devuelve GET /api/gift (sin teléfonos ni correos).
interface GiftInfo {
  code: string; activated: boolean; expired: boolean; recipientName: string; giverName: string; message: string; soups: number;
  frequency: Frequency; months: number; deliveries: number; firstDelivery: string; choices: string[]; postal: string; demo: boolean;
}
type Lookup = 'idle' | 'checking' | 'notFound' | 'error' | 'active' | 'expired';

const cleanCode = (v: string) => v.toUpperCase().replace(/\s/g, '').slice(0, 20);

export default function GiftActivationPage({ lang, products, resolveText }: {
  lang: Lang;
  products: any[];
  resolveText: (v: any) => string;
}) {
  const t = makeT(lang);
  const soups = pickableSoups(products);

  const [code, setCode] = useState(() => cleanCode(new URLSearchParams(window.location.search).get('codigo') || ''));
  const [lookup, setLookup] = useState<Lookup>('idle');
  const [gift, setGift] = useState<GiftInfo | null>(null);
  // La persona puede cambiar el día que eligió quien regaló (quizá no está esa semana).
  const [first, setFirst] = useState('');
  const [choices, setChoices] = useState<string[]>([]);
  const [pick, setPick] = useState<Pick>(emptyPick);
  const [taste, setTaste] = useState('todo');
  const [allergies, setAllergies] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [hood, setHood] = useState('');
  const [postal, setPostal] = useState('');
  usePostalLog(postal, 'activación');
  const [notes, setNotes] = useState('');
  const [slot, setSlot] = useState<string>(COMMERCE.deliverySlots[0]?.id ?? '');
  const [optIn, setOptIn] = useState(false);
  const [missing, setMissing] = useState('');
  const [sending, setSending] = useState(false);
  const [doneDate, setDoneDate] = useState('');

  const findGift = async (value: string) => {
    setLookup('checking');
    try {
      const res = await fetch(`/api/gift?code=${encodeURIComponent(value)}`);
      if (res.status === 400 || res.status === 404) { setLookup('notFound'); return; }
      if (!res.ok) { setLookup('error'); return; }
      const data: GiftInfo = await res.json();
      if (data.activated) { setLookup('active'); return; }
      if (data.expired) { setLookup('expired'); return; }
      setGift(data);
      setFirst(data.choices.includes(data.firstDelivery) ? data.firstDelivery : data.choices[0]);
      setChoices(data.choices);
      setFullName(data.recipientName);
      setPostal(data.postal);
      setLookup('idle');
    } catch {
      setLookup('error');
    }
  };

  // Si llega con ?codigo= (el link de la tarjeta), se busca solo.
  useEffect(() => { if (code) findGift(code); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const unlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.replace(/[^a-z0-9]/gi, '').length < 6) { setLookup('notFound'); return; }
    findGift(code);
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gift || sending) return;
    const lacks: string[] = [];
    if (!pickDone(pick, gift.soups)) lacks.push(t(A.missingSoups));
    if (!fullName.trim() || phone.replace(/\D/g, '').length < 10 || !street.trim() || !hood.trim() || checkPostal(postal) !== 'ok') lacks.push(t(A.missingAddress));
    if (!optIn) lacks.push(t(A.missingOptIn));
    if (lacks.length) { setMissing(t(A.missing, { campos: lacks.join(', ') })); return; }
    setMissing('');
    setSending(true);
    try {
      const res = await fetch('/api/gift', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: gift.code, firstDelivery: first, ondoChooses: pick.ondo, firstSoups: pickItems(pick), taste, allergies,
          fullName, phone, street, hood, postal, notes, slot, optIn,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setDoneDate(data.firstDelivery || first);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (data.error === 'first_delivery_changed' && Array.isArray(data.choices)) {
        setChoices(data.choices);
        setFirst(data.choices[0]);
        setMissing(t(A.firstChanged));
      } else if (data.error === 'already_active') {
        setMissing(t(A.alreadyActive));
      } else if (data.error === 'expired') {
        setMissing(t(A.codeExpired, { dias: String(GIFT_OPTIONS.activationDays) }));
      } else {
        setMissing(t(A.activateError));
      }
    } catch {
      setMissing(t(A.activateError));
    } finally {
      setSending(false);
    }
  };

  const longDate = (iso: string) => formatDeliveryDate(iso, lang);

  if (gift && doneDate) {
    return (
      <main id="contenido" className="bg-brand-cream px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-2xl mx-auto text-center">
          <h1 className="font-title font-extrabold text-[36px] md:text-[52px] leading-tight text-brand-ink">{t(A.doneTitle, { nombre: fullName.split(' ')[0] })}</h1>
          <p className="mt-4 font-body text-[18px] leading-relaxed text-brand-ink/90">{t(A.doneBody, { fecha: longDate(doneDate) })}</p>
          {gift.demo && <p className="mt-6 rounded-xl bg-chip-butter px-4 py-3 font-body text-[15px] text-brand-ink">{t(A.demoNotice)}</p>}
        </div>
      </main>
    );
  }

  const giver = gift?.giverName || t(A.someone);
  const freq = gift ? (gift.frequency === 'mensual' ? S.mensual : S.quincenal)[lang].toLowerCase() : '';
  const duration = gift ? `${gift.months} ${gift.months === 1 ? (lang === 'es' ? 'mes' : 'month') : (lang === 'es' ? 'meses' : 'months')}` : '';
  const lookupMessage = {
    idle: t(A.codeHint), checking: t(A.codeChecking), notFound: t(A.codeNotFound), error: t(A.codeServerError), active: t(A.alreadyActive),
    expired: t(A.codeExpired, { dias: String(GIFT_OPTIONS.activationDays) }),
  }[lookup];
  const problem = lookup === 'notFound' || lookup === 'error' || lookup === 'active' || lookup === 'expired';
  const helpMessage = lookup === 'expired'
    ? (lang === 'es' ? `Hola Ondo, mi regalo ${code} venció y quiero ver si todavía lo puedo activar.` : `Hi Ondo, my gift ${code} has expired and I'd like to see if I can still activate it.`)
    : (lang === 'es' ? `Hola Ondo, tengo una duda sobre mi regalo ${code}.` : `Hi Ondo, I have a question about my gift ${code}.`);

  return (
    <main id="contenido" className="bg-brand-cream">
      <section className="px-4 md:px-6 pt-10 md:pt-16 pb-8" aria-labelledby="activar-title">
        <div className="max-w-3xl mx-auto">
          <p className="font-body font-semibold text-[14px] tracking-[0.12em] uppercase text-brand-deep">{t(A.kicker)}</p>
          <h1 id="activar-title" className="mt-3 font-title font-extrabold text-[40px] md:text-[60px] leading-[1.02] tracking-tight text-brand-ink">
            {gift ? t(A.title, { nombre: gift.recipientName }) : t(A.titleGeneric)}
          </h1>
          <p className="mt-4 font-body text-[18px] leading-relaxed text-brand-ink/90">
            {gift ? t(A.body, { de: giver, sopas: String(gift.soups), frecuencia: freq, duracion: duration }) : t(A.bodyGeneric)}
          </p>
          {gift?.message && (
            <figure className="mt-6 rounded-2xl bg-brand-card border border-brand-ink/10 p-6">
              {gift.giverName && <figcaption className="font-body font-semibold text-[14px] text-brand-ink/80">{t(A.messageFrom, { de: gift.giverName })}</figcaption>}
              <blockquote className="mt-2 font-title font-bold text-[24px] md:text-[28px] leading-snug text-brand-ink">“{gift.message}”</blockquote>
            </figure>
          )}
          {gift?.demo && <p className="mt-6 rounded-xl bg-chip-butter px-4 py-3 font-body text-[15px] text-brand-ink">{t(A.demoNotice)}</p>}

          {!gift && (
            <form onSubmit={unlock} className="mt-8" noValidate>
              <label htmlFor="codigo" className={LABEL}>{t(A.codeLabel)}</label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input id="codigo" value={code} onChange={(e) => { setCode(cleanCode(e.target.value)); if (lookup !== 'checking') setLookup('idle'); }}
                  autoComplete="off" autoCapitalize="characters" placeholder={t(A.codePlaceholder)}
                  aria-invalid={lookup === 'notFound' || undefined} aria-describedby="codigo-ayuda" className={`${INPUT} font-semibold tracking-wider`} />
                <button type="submit" disabled={lookup === 'checking'} className={`${CTA} disabled:opacity-60`}>{t(A.codeCta)}</button>
              </div>
              <p id="codigo-ayuda" aria-live="polite" className={`mt-2 font-body text-[15px] ${problem ? 'text-brand-cta font-semibold' : 'text-brand-ink/80'}`}>
                {lookupMessage}
              </p>
              {(lookup === 'expired' || lookup === 'active') && (
                <a href={whatsappLink(helpMessage)} target="_blank" rel="noopener noreferrer"
                  className="mt-4 min-h-[48px] px-6 inline-flex items-center justify-center rounded-xl bg-brand-deep text-white font-title font-bold text-[17px]">
                  {t(A.whatsappCta)}
                </a>
              )}
            </form>
          )}
        </div>
      </section>

      {gift && (
        <form onSubmit={confirm} noValidate className="px-4 md:px-6 pb-16 md:pb-24">
          <div className="max-w-3xl mx-auto">
            {/* 1 · Primera entrega */}
            <fieldset>
              <legend className={H2}>1. {t(A.stepFirst)}</legend>
              <p className="mt-2 mb-4 font-body text-[16px] text-brand-ink/90">{t(A.firstIntro, { de: giver, fecha: longDate(gift.firstDelivery) })}</p>
              <Pills name="primera-entrega" value={first} onChange={setFirst}
                options={choices.map(d => ({ value: d, label: formatDeliveryDate(d, lang, true) }))} />
            </fieldset>

            {/* 2 · Sopas de la primera entrega (las siguientes se escogen con Ondo) */}
            <fieldset className="mt-12">
              <legend className={H2}>2. {t(A.stepSoups)}</legend>
              <p className="mt-2 font-body text-[16px] text-brand-ink/90">
                {t(gift.deliveries === 1 ? A.soupsIntroAll : A.soupsIntroOne, { sopas: String(gift.soups) })}
              </p>
              <div className="mt-6 rounded-2xl bg-brand-card p-4 md:p-6">
                <h3 className="mb-1 font-title font-bold text-[22px] text-brand-ink">
                  {t(A.stepFirst)} · <span className="font-body font-semibold text-[16px]">{longDate(first)}</span>
                </h3>
                <SoupPicker lang={lang} soups={soups} resolveText={resolveText} size={gift.soups} pick={pick} onChange={setPick} />
              </div>
            </fieldset>

            {/* 2 · Gustos */}
            <fieldset className="mt-12">
              <legend className={H2}>3. {t(A.stepTastes)}</legend>
              <div className="mt-4">
                <Pills name="gustos-regalo" value={taste} onChange={setTaste} options={A.tastes.map(o => ({ value: o.id, label: t(o.label) }))} />
              </div>
              <label htmlFor="alergias" className={`${LABEL} mt-4`}>{t(A.allergiesLabel)}</label>
              <input id="alergias" value={allergies} onChange={(e) => setAllergies(e.target.value.slice(0, 200))} placeholder={t(A.allergiesPlaceholder)} className={INPUT} />
            </fieldset>

            {/* 3 · Dirección */}
            <fieldset className="mt-12">
              <legend className={H2}>4. {t(A.stepAddress)}</legend>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field id="nombre" label={t(A.fullName)} value={fullName} onChange={setFullName} autoComplete="name" />
                <Field id="whatsapp" label={t(A.phone)} value={phone} onChange={setPhone} autoComplete="tel" type="tel" />
                <Field id="calle" label={t(A.street)} value={street} onChange={setStreet} autoComplete="address-line1" />
                <Field id="colonia" label={t(A.neighborhood)} value={hood} onChange={setHood} autoComplete="address-level3" />
                <div>
                  <Field id="cp" label={t(A.postal)} value={postal} onChange={(v) => setPostal(v.replace(/\D/g, '').slice(0, 5))} autoComplete="postal-code" inputMode="numeric" />
                  {checkPostal(postal) === 'no' && (
                    <p className="mt-2 font-body text-[15px] text-brand-ink">
                      {t(A.postalNo)}{' '}
                      <a className="font-semibold underline underline-offset-4" target="_blank" rel="noopener noreferrer"
                        href={whatsappLink(lang === 'es' ? `Hola Ondo, me regalaron sopa y mi código postal es ${postal}.` : `Hi Ondo, I got a soup gift and my postal code is ${postal}.`)}>WhatsApp</a>
                    </p>
                  )}
                </div>
              </div>
              <label htmlFor="indicaciones" className={`${LABEL} mt-4`}>{t(A.notes)}</label>
              <input id="indicaciones" value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 200))} placeholder={t(A.notesPlaceholder)} className={INPUT} />
              <fieldset className="mt-5">
                <legend className={LABEL}>{t(A.slot)}</legend>
                <Pills name="franja" value={slot} onChange={setSlot} options={COMMERCE.deliverySlots.map(s => ({ value: s.id, label: s.label }))} />
              </fieldset>
              <label className="mt-6 flex items-start gap-3 font-body text-[16px] text-brand-ink cursor-pointer min-h-[44px]">
                <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} className="mt-1 w-5 h-5 shrink-0 accent-brand-deep" />
                {t(A.whatsappOptIn)}
              </label>
            </fieldset>

            <button type="submit" disabled={sending} className={`${CTA} mt-8 w-full sm:w-auto disabled:opacity-60`}>{sending ? t(A.sending) : t(A.confirm)}</button>
            <p aria-live="polite" className={missing ? 'mt-3 font-body font-semibold text-[15px] text-brand-cta' : 'sr-only'}>{missing}</p>
          </div>
        </form>
      )}
    </main>
  );
}

function Field({ id, label, value, onChange, autoComplete, type = 'text', inputMode }: {
  id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string;
  type?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
}) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input id={id} type={type} inputMode={inputMode} autoComplete={autoComplete} value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 120))} className={INPUT} />
    </div>
  );
}
