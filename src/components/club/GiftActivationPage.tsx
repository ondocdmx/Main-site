// /regala/activar: donde la persona que recibe el regalo lo activa con el código de su tarjeta, escoge las
// sopas de sus primeras entregas y nos dice a dónde llevarlas. VISTA PREVIA: usa un regalo de ejemplo y no
// manda nada; cuando se conecte, el regalo saldrá del enlace de la tarjeta y los datos irán a la hoja.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Info, Minus, Plus, X } from 'lucide-react';
import { COMMERCE } from '../../commerce/config';
import { formatDeliveryDate, upcomingDeliveryDates } from '../../commerce/delivery';
import { deliveriesPerCycle, giftDeliveryDates, priceGift, type Frequency } from '../../commerce/plans';
import { imagesFor, productTags, SoupImage, TagChip } from '../shop/media';
import { CTA, H2, INPUT, LABEL, Pills, checkPostal, type Lang } from './ClubParts';
import { CLUB, makeT } from './clubCopy';
import { whatsappLink } from '../../commerce/whatsapp';

const A = CLUB.activation;
const S = CLUB.shared;

// Regalo de ejemplo para la vista previa.
type DemoGift = { recipient: string; giver: string; message: string; soups: number; frequency: Frequency; months: number; first: string; phone: string; postal: string };
function demoGift(): DemoGift {
  return {
    recipient: 'Carolina', giver: 'Ana', message: CLUB.gift.messageDefault.es,
    soups: 6, frequency: 'quincenal', months: 3, first: upcomingDeliveryDates(2)[1], phone: '55 1234 5678', postal: '06700',
  };
}

type Pick = { counts: Record<string, number>; ondo: boolean };
const emptyPick = (): Pick => ({ counts: {}, ondo: false });
const total = (p: Pick) => Object.values(p.counts).reduce((a, b) => a + b, 0);

export default function GiftActivationPage({ lang, products, resolveText }: {
  lang: Lang;
  products: any[];
  resolveText: (v: any) => string;
}) {
  const t = makeT(lang);
  const gift = useMemo(demoGift, []);
  const priced = priceGift(gift.frequency, gift.soups, gift.months);
  // La persona puede cambiar el día que eligió quien regaló (quizá no está esa semana).
  const [first, setFirst] = useState(gift.first);
  const firstOptions = useMemo(() => {
    const next = upcomingDeliveryDates(6);
    return next.includes(gift.first) ? next : [gift.first, ...next].sort();
  }, [gift.first]);
  const dates = giftDeliveryDates(first, gift.frequency, priced.deliveries);
  // Escoge en la página las sopas de su primer mes (1 entrega si es mensual, 2 si es quincenal);
  // las siguientes se coordinan por WhatsApp.
  const pickCount = Math.min(deliveriesPerCycle(gift.frequency), priced.deliveries);
  const soups = products.filter(p => !p.isBox && !p.soldOut);

  const [code, setCode] = useState(() => (new URLSearchParams(window.location.search).get('codigo') || '').toUpperCase().slice(0, 20));
  const [codeError, setCodeError] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [picks, setPicks] = useState<Pick[]>(() => Array.from({ length: pickCount }, emptyPick));
  const [taste, setTaste] = useState('todo');
  const [allergies, setAllergies] = useState('');
  const [fullName, setFullName] = useState(gift.recipient);
  const [phone, setPhone] = useState(gift.phone);
  const [street, setStreet] = useState('');
  const [hood, setHood] = useState('');
  const [postal, setPostal] = useState(gift.postal);
  const [notes, setNotes] = useState('');
  const [slot, setSlot] = useState<string>(COMMERCE.deliverySlots[0]?.id ?? '');
  const [optIn, setOptIn] = useState(false);
  const [missing, setMissing] = useState('');
  const [done, setDone] = useState(false);
  const [infoSoup, setInfoSoup] = useState<any>(null);

  const freq = (gift.frequency === 'mensual' ? S.mensual : S.quincenal)[lang].toLowerCase();
  const duration = `${gift.months} ${gift.months === 1 ? (lang === 'es' ? 'mes' : 'month') : (lang === 'es' ? 'meses' : 'months')}`;
  const longDate = (iso: string) => formatDeliveryDate(iso, lang);

  const unlock = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = code.replace(/[^a-z0-9]/gi, '').length >= 6;
    setCodeError(!ok);
    if (ok) setUnlocked(true);
  };

  const change = (i: number, id: string, delta: number) => setPicks(prev => prev.map((p, j) => {
    if (j !== i) return p;
    const now = p.counts[id] || 0;
    if (delta > 0 && total(p) >= gift.soups) return p;
    const next = Math.max(0, now + delta);
    const counts = { ...p.counts, [id]: next };
    if (!next) delete counts[id];
    return { counts, ondo: false };
  }));
  const setOndo = (i: number, ondo: boolean) => setPicks(prev => prev.map((p, j) => (j === i ? { counts: ondo ? {} : p.counts, ondo } : p)));
  const copyFirst = () => setPicks(prev => prev.map((p, j) => (j === 0 ? p : { counts: { ...prev[0].counts }, ondo: prev[0].ondo })));

  const confirm = (e: React.FormEvent) => {
    e.preventDefault();
    const lacks: string[] = [];
    if (picks.some(p => !p.ondo && total(p) !== gift.soups)) lacks.push(t(A.missingSoups));
    if (!fullName.trim() || phone.replace(/\D/g, '').length < 10 || !street.trim() || !hood.trim() || checkPostal(postal) !== 'ok') lacks.push(t(A.missingAddress));
    if (!optIn) lacks.push(t(A.missingOptIn));
    if (lacks.length) { setMissing(t(A.missing, { campos: lacks.join(', ') })); return; }
    setMissing('');
    setDone(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (done) {
    return (
      <main id="contenido" className="bg-brand-cream px-4 md:px-6 py-16 md:py-24">
        <div className="max-w-2xl mx-auto text-center">
          <h1 className="font-title font-extrabold text-[36px] md:text-[52px] leading-tight text-brand-ink">{t(A.doneTitle, { nombre: fullName.split(' ')[0] })}</h1>
          <p className="mt-4 font-body text-[18px] leading-relaxed text-brand-ink/90">{t(A.doneBody, { fecha: longDate(dates[0]) })}</p>
          <p className="mt-6 rounded-xl bg-chip-butter px-4 py-3 font-body text-[15px] text-brand-ink">{t(A.donePreview)}</p>
        </div>
      </main>
    );
  }

  return (
    <main id="contenido" className="bg-brand-cream">
      <section className="px-4 md:px-6 pt-10 md:pt-16 pb-8" aria-labelledby="activar-title">
        <div className="max-w-3xl mx-auto">
          <p className="font-body font-semibold text-[14px] tracking-[0.12em] uppercase text-brand-deep">{t(A.kicker)}</p>
          <h1 id="activar-title" className="mt-3 font-title font-extrabold text-[40px] md:text-[60px] leading-[1.02] tracking-tight text-brand-ink">
            {t(A.title, { nombre: gift.recipient })}
          </h1>
          <p className="mt-4 font-body text-[18px] leading-relaxed text-brand-ink/90">
            {t(A.body, { de: gift.giver, sopas: String(gift.soups), frecuencia: freq, duracion: duration })}
          </p>
          {gift.message && (
            <figure className="mt-6 rounded-2xl bg-brand-card border border-brand-ink/10 p-6">
              <figcaption className="font-body font-semibold text-[14px] text-brand-ink/80">{t(A.messageFrom, { de: gift.giver })}</figcaption>
              <blockquote className="mt-2 font-title font-bold text-[24px] md:text-[28px] leading-snug text-brand-ink">“{gift.message}”</blockquote>
            </figure>
          )}

          {!unlocked && (
            <form onSubmit={unlock} className="mt-8" noValidate>
              <label htmlFor="codigo" className={LABEL}>{t(A.codeLabel)}</label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input id="codigo" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().slice(0, 20)); setCodeError(false); }}
                  autoComplete="off" autoCapitalize="characters" placeholder={t(A.codePlaceholder)}
                  aria-invalid={codeError || undefined} aria-describedby="codigo-ayuda" className={`${INPUT} font-semibold tracking-wider`} />
                <button type="submit" className={CTA}>{t(A.codeCta)}</button>
              </div>
              <p id="codigo-ayuda" aria-live="polite" className={`mt-2 font-body text-[15px] ${codeError ? 'text-brand-cta font-semibold' : 'text-brand-ink/80'}`}>
                {codeError ? t(A.codeInvalid) : t(A.codePreviewHint)}
              </p>
            </form>
          )}
        </div>
      </section>

      {unlocked && (
        <form onSubmit={confirm} noValidate className="px-4 md:px-6 pb-16 md:pb-24">
          <div className="max-w-3xl mx-auto">
            {/* 1 · Primera entrega */}
            <fieldset>
              <legend className={H2}>1. {t(A.stepFirst)}</legend>
              <p className="mt-2 mb-4 font-body text-[16px] text-brand-ink/90">{t(A.firstIntro, { de: gift.giver, fecha: longDate(gift.first) })}</p>
              <Pills name="primera-entrega" value={first} onChange={setFirst}
                options={firstOptions.map(d => ({ value: d, label: formatDeliveryDate(d, lang, true) }))} />
            </fieldset>

            {/* 2 · Sopas del primer mes */}
            <h2 className={`${H2} mt-12`}>2. {t(A.stepSoups)}</h2>
            <p className="mt-2 font-body text-[16px] text-brand-ink/90">
              {t(priced.deliveries <= pickCount ? A.soupsIntroAll : pickCount === 1 ? A.soupsIntroOne : A.soupsIntroMonth, { sopas: String(gift.soups) })}
            </p>
            {picks.map((p, i) => {
              const left = gift.soups - total(p);
              return (
                <fieldset key={i} className="mt-6 rounded-2xl bg-brand-card p-4 md:p-6">
                  <legend className="sr-only">{t(A.deliveryN, { n: String(i + 1) })}</legend>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-title font-bold text-[22px] text-brand-ink">
                      {t(A.deliveryN, { n: String(i + 1) })} · <span className="font-body font-semibold text-[16px]">{longDate(dates[i])}</span>
                    </h3>
                    <p aria-live="polite" className={`font-body font-semibold text-[15px] ${p.ondo || !left ? 'text-brand-deep' : 'text-brand-cta'}`}>
                      {p.ondo || !left ? t(A.complete) : t(A.remaining, { n: String(left) })}
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
                    <label className="min-h-[44px] inline-flex items-center gap-3 font-body text-[16px] text-brand-ink cursor-pointer">
                      <input type="checkbox" checked={p.ondo} onChange={(e) => setOndo(i, e.target.checked)} className="w-5 h-5 accent-brand-deep" />
                      {t(A.ondoChooses)}
                    </label>
                    {i > 0 && (
                      <button type="button" onClick={copyFirst} className="min-h-[44px] font-body font-semibold text-[15px] text-brand-deep underline underline-offset-4">
                        {t(A.sameAsFirst)}
                      </button>
                    )}
                  </div>
                  {!p.ondo && (
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {soups.map(soup => {
                        const n = p.counts[soup._id] || 0;
                        const title = resolveText(soup.title);
                        return (
                          <li key={soup._id} className={`flex items-center gap-3 rounded-xl border p-2 ${n ? 'border-brand-deep bg-chip-leaf/40' : 'border-brand-ink/15'}`}>
                            {/* Foto y nombre abren la ficha corta de la sopa */}
                            <button type="button" onClick={() => setInfoSoup(soup)} aria-label={t(A.soupInfo, { sopa: title })}
                              className="min-w-0 flex-1 flex items-center gap-3 text-left rounded-lg focus-visible:outline-2 focus-visible:outline-brand-cta">
                              <SoupImage image={imagesFor(soup.slug).plated} alt="" sizes="56px" className="w-14 h-14 rounded-lg shrink-0" />
                              <span className="min-w-0 flex-1">
                                <span className="block font-body font-semibold text-[15px] leading-tight text-brand-ink">{title}</span>
                                <span className="mt-1 flex flex-wrap items-center gap-1">
                                  {productTags(soup).slice(0, 2).map(tag => <React.Fragment key={tag.slug.current}><TagChip tag={tag} lang={lang} /></React.Fragment>)}
                                  <span className="inline-flex items-center gap-0.5 font-body font-semibold text-[12px] text-brand-deep underline underline-offset-2">
                                    <Info className="w-3.5 h-3.5" aria-hidden="true" />{t(A.soupInfoHint)}
                                  </span>
                                </span>
                              </span>
                            </button>
                            <div className="flex items-center shrink-0">
                              <button type="button" onClick={() => change(i, soup._id, -1)} disabled={!n} aria-label={t(A.remove, { sopa: title })}
                                className="w-11 h-11 flex items-center justify-center rounded-full text-brand-ink disabled:opacity-30"><Minus className="w-5 h-5" aria-hidden="true" /></button>
                              <span className="w-6 text-center font-title font-bold text-[18px] text-brand-ink" aria-live="polite">{n}</span>
                              <button type="button" onClick={() => change(i, soup._id, 1)} disabled={!left} aria-label={t(A.add, { sopa: title })}
                                className="w-11 h-11 flex items-center justify-center rounded-full bg-brand-deep text-white disabled:opacity-30"><Plus className="w-5 h-5" aria-hidden="true" /></button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </fieldset>
              );
            })}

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

            <button type="submit" className={`${CTA} mt-8 w-full sm:w-auto`}>{t(A.confirm)}</button>
            <p aria-live="polite" className={missing ? 'mt-3 font-body font-semibold text-[15px] text-brand-cta' : 'sr-only'}>{missing}</p>
          </div>
        </form>
      )}
      <SoupInfoDialog soup={infoSoup} lang={lang} resolveText={resolveText} onClose={() => setInfoSoup(null)} />
    </main>
  );
}

// Ficha corta de una sopa (datos de products.json), con enlace a su página en otra pestaña.
// <dialog> nativo: atrapa el foco, Esc lo cierra y al cerrar el foco vuelve a la tarjeta.
function SoupInfoDialog({ soup, lang, resolveText, onClose }: {
  soup: any | null; lang: Lang; resolveText: (v: any) => string; onClose: () => void;
}) {
  const t = makeT(lang);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (soup && !d.open) d.showModal();
    if (!soup && d.open) d.close();
  }, [soup]);
  const title = soup ? resolveText(soup.title) : '';
  const paragraphs = soup ? resolveText(soup.description).split(/\n+/).map(p => p.trim()).filter(Boolean) : [];
  const facts = soup ? [resolveText(soup.size), resolveText(soup.servings)].filter(Boolean).join(' · ') : '';
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      aria-labelledby="sopa-info-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] rounded-2xl bg-brand-card p-0 text-brand-ink backdrop:bg-black/50"
    >
      {soup && (
        <div className="relative">
          <button type="button" onClick={onClose} aria-label={t(A.close)}
            className="absolute top-3 right-3 z-10 w-11 h-11 rounded-full bg-brand-card/90 flex items-center justify-center text-brand-ink">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <SoupImage image={imagesFor(soup.slug).plated} alt={title} sizes="(min-width: 640px) 512px, 100vw" className="w-full aspect-[4/3] rounded-t-2xl" />
          <div className="p-5 md:p-6">
            <h2 id="sopa-info-title" className="font-title font-bold text-[28px] leading-tight first-letter:uppercase">{title}</h2>
            {resolveText(soup.descriptor) && <p className="mt-1 font-body text-[15px] text-brand-ink/80">{resolveText(soup.descriptor)}</p>}
            <div className="mt-3 flex flex-wrap gap-1">{productTags(soup).map(tag => <React.Fragment key={tag.slug.current}><TagChip tag={tag} lang={lang} /></React.Fragment>)}</div>
            {paragraphs.map((p, i) => <p key={i} className="mt-3 font-body text-[16px] leading-relaxed">{p}</p>)}
            <dl className="mt-4 space-y-2 font-body text-[15px]">
              {resolveText(soup.ingredients) && <div><dt className="font-semibold">{t(A.ingredients)}</dt><dd className="text-brand-ink/90">{resolveText(soup.ingredients)}</dd></div>}
              {resolveText(soup.allergens) && <div><dt className="font-semibold">{t(A.allergens)}</dt><dd className="text-brand-ink/90">{resolveText(soup.allergens)}</dd></div>}
            </dl>
            {facts && <p className="mt-3 font-body text-[14px] text-brand-ink/80">{facts}</p>}
            <a href={`/sopas/${encodeURIComponent(soup.slug)}`} target="_blank" rel="noopener noreferrer"
              className="mt-5 min-h-[44px] inline-flex items-center gap-2 font-body font-semibold text-[16px] text-brand-deep underline underline-offset-4">
              {t(A.fullPage)} <ExternalLink className="w-4 h-4" aria-hidden="true" /><span className="sr-only">{t(A.newTab)}</span>
            </a>
          </div>
        </div>
      )}
    </dialog>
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
