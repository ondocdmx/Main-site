// Selector de sopas de una entrega: "Que Ondo escoja" o escoger N sopas con +/−. Cada tarjeta abre una
// ficha corta de la sopa con enlace a su página. Lo usan /soupscripciones y /regala/activar.
import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Info, Minus, Plus, X } from 'lucide-react';
import { imagesFor, productTags, SoupImage, TagChip } from '../shop/media';
import type { Lang } from './ClubParts';
import { CLUB, makeT } from './clubCopy';

const A = CLUB.activation;

export type Pick = { counts: Record<string, number>; ondo: boolean };
export const emptyPick = (): Pick => ({ counts: {}, ondo: false });
export const pickTotal = (p: Pick) => Object.values(p.counts).reduce((a, b) => a + b, 0);
export const pickDone = (p: Pick, size: number) => p.ondo || pickTotal(p) === size;
// Sopas que se pueden escoger: individuales, a la venta (incluye las "solo suscriptores").
export const pickableSoups = (products: any[]) => products.filter(p => !p.isBox && !p.soldOut && !p.excludeFromFunnel);
// Lo que se manda al servidor: [{ id, quantity }]
export const pickItems = (p: Pick) => Object.entries(p.counts).map(([id, quantity]) => ({ id, quantity }));

// select: un desplegable "Ondo escoge" / "Yo escojo" (soupscripción); si no, una casilla (activación del regalo).
export function SoupPicker({ lang, soups, resolveText, size, pick, onChange, select }: {
  lang: Lang; soups: any[]; resolveText: (v: any) => string; size: number; pick: Pick; onChange: (p: Pick) => void;
  select?: { label: string; ondo: string; me: string };
}) {
  const t = makeT(lang);
  const [infoSoup, setInfoSoup] = useState<any>(null);
  const p = pick;
  const left = size - pickTotal(p);
  const setOndo = (_i: number, ondo: boolean) => onChange({ counts: ondo ? {} : p.counts, ondo });
  const change = (_i: number, id: string, delta: number) => {
    const now = p.counts[id] || 0;
    if (delta > 0 && pickTotal(p) >= size) return;
    const next = Math.max(0, now + delta);
    const counts = { ...p.counts, [id]: next };
    if (!next) delete counts[id];
    onChange({ counts, ondo: false });
  };
  const i = 0;
  return (
    <>
      {select && (
        <div className="mb-3 max-w-xs">
          <label htmlFor="quien-escoge" className="block mb-1.5 font-body font-semibold text-[15px] text-brand-ink">{select.label}</label>
          <select id="quien-escoge" value={p.ondo ? 'ondo' : 'me'} onChange={(e) => setOndo(i, e.target.value === 'ondo')}
            className="w-full min-h-[48px] rounded-xl border border-brand-ink/25 bg-brand-card px-3 font-body font-semibold text-[16px] text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-cta">
            <option value="ondo">{select.ondo}</option>
            <option value="me">{select.me}</option>
          </select>
        </div>
      )}
      <p aria-live="polite" className={`font-body font-semibold text-[15px] ${p.ondo || !left ? 'text-brand-deep' : 'text-brand-cta'}`}>
        {p.ondo || !left ? t(A.complete) : t(A.remaining, { n: String(left) })}
      </p>
      {!select && (
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
          <label className="min-h-[44px] inline-flex items-center gap-3 font-body text-[16px] text-brand-ink cursor-pointer">
            <input type="checkbox" checked={p.ondo} onChange={(e) => setOndo(i, e.target.checked)} className="w-5 h-5 accent-brand-deep" />
            {t(A.ondoChooses)}
          </label>
        </div>
      )}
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
      <SoupInfoDialog soup={infoSoup} lang={lang} resolveText={resolveText} onClose={() => setInfoSoup(null)} />
    </>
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

