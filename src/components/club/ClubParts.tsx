// Piezas compartidas de /soupscripciones y /regala (y la activación del regalo): las dos páginas se arman
// con estos mismos componentes y solo cambia el contenido (spec "Regala sopa", 10 dic 2026).
// Textos en src/content/club.json; precios en settings.json vía src/commerce/plans.ts.
import React, { useId } from 'react';
import { CheckCircle, MessageCircle, Motorbike } from 'lucide-react';
import { HomeImage, HERO_SIZES } from '../home/HomePage';
import { isPostalInZone, isValidPostal, normalizePostal } from '../../commerce/delivery';
import { whatsappLink } from '../../commerce/whatsapp';

export type Lang = 'es' | 'en';
export type Bilingual = { es: string; en: string };

export const H2 = 'font-title font-bold text-[32px] md:text-[44px] leading-tight text-brand-ink';
export const CTA = 'min-h-[52px] px-8 inline-flex items-center justify-center rounded-xl bg-brand-cta text-white font-title font-bold text-[18px]';
export const INPUT = 'w-full min-h-[48px] rounded-xl border border-brand-ink/30 bg-brand-card px-4 font-body text-[16px] text-brand-ink placeholder:text-brand-ink/50 focus:outline-none focus:ring-2 focus:ring-brand-deep';
export const LABEL = 'block mb-1.5 font-body font-semibold text-[15px] text-brand-ink';

// Texto con **negritas** (club.json). Sin HTML: solo negritas.
export function Rich({ text }: { text: string }) {
  return <>{text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</>;
}

// ── Hero: texto a la izquierda, foto a la derecha con la etiqueta de precio ──
export function ClubHero({ kicker, title, body, primary, link, badge, image }: {
  kicker: string; title: string; body: string;
  primary: { label: string; onClick: () => void; href: string };
  link?: { label: string; onClick: () => void; href: string }; // enlace de texto bajo el botón

  badge: { top: string; price: string; unit: string };
  // Foto vertical 4:5 de public/images/home/ (scripts/build-home-images.mjs). `position`: qué parte se ve
  // en el recorte cuadrado del celular (CSS object-position).
  image: { name: string; alt: string; position: string };
}) {
  const click = (fn: () => void) => (e: React.MouseEvent) => { e.preventDefault(); fn(); };
  return (
    <section className="bg-brand-cream md:px-6 md:py-12" aria-labelledby="club-title">
      <div className="max-w-7xl mx-auto flex flex-col-reverse md:grid md:grid-cols-2 md:gap-12 md:items-center">
        <div className="px-4 md:px-0 pt-6 pb-10 md:py-0">
          <p className="font-body font-semibold text-[14px] tracking-[0.12em] uppercase text-brand-deep">{kicker}</p>
          <h1 id="club-title" className="mt-3 font-title font-extrabold text-[44px] md:text-[64px] leading-[1.02] tracking-tight text-brand-ink">{title}</h1>
          <p className="mt-4 font-body text-[18px] leading-relaxed text-brand-ink/90 max-w-xl">{body}</p>
          <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-x-6 gap-y-2">
            <a href={primary.href} onClick={click(primary.onClick)} className={CTA}>{primary.label}</a>
            {link && (
              <a href={link.href} onClick={click(link.onClick)}
                className="min-h-[44px] self-center sm:self-auto inline-flex items-center font-body font-semibold text-[17px] text-brand-ink underline underline-offset-4">
                {link.label}
              </a>
            )}
          </div>
        </div>
        <div className="relative aspect-square md:aspect-[4/5] md:w-full md:max-w-[544px] md:mx-auto md:rounded-2xl overflow-hidden">
          <HomeImage name={image.name} widths={[640, 960, 1200]} ratio={4 / 5} eager sizes={HERO_SIZES} alt={image.alt}
            className="[object-position:var(--pos)] md:[object-position:50%_50%]" style={{ '--pos': image.position } as React.CSSProperties} />
          <p className="absolute left-4 bottom-4 rounded-xl bg-brand-card px-4 py-2.5 text-brand-ink shadow-sm">
            <span className="block font-body text-[13px]">{badge.top}</span>
            <span className="font-title font-extrabold text-[28px] leading-none">{badge.price}</span>{' '}
            <span className="font-body font-semibold text-[14px]">{badge.unit}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

// ── Así funciona: tres pasos numerados ──
export function HowItWorks({ title, steps }: { title: string; steps: { title: string; desc: string }[] }) {
  return (
    <section id="como-funciona" className="bg-brand-card px-4 md:px-6 py-12 md:py-20 scroll-mt-16" aria-labelledby="club-pasos">
      <div className="max-w-7xl mx-auto">
        <h2 id="club-pasos" className={H2}>{title}</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-3 md:gap-10">
          {steps.map((s, i) => (
            <li key={i}>
              <span aria-hidden="true" className="w-12 h-12 rounded-full bg-brand-orange text-brand-ink font-title font-bold text-[22px] flex items-center justify-center">{i + 1}</span>
              <h3 className="mt-3 font-title font-bold text-[22px] leading-tight text-brand-ink">{s.title}</h3>
              <p className="mt-1 font-body text-[16px] leading-relaxed text-brand-ink/85">{s.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// Moto con líneas de velocidad detrás (envío gratis "en camino").
export function MovingMoto({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center ${className}`} aria-hidden="true">
      <svg viewBox="0 0 12 24" className="h-full w-auto -mr-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M3 8h7M1 12h9M4 16h6" />
      </svg>
      <Motorbike className="h-full w-auto" />
    </span>
  );
}

// ── Paso numerado del armador ──
export function BuilderStep({ n, title, children, as = 'fieldset' }: { n: number; title: string; children: React.ReactNode; as?: 'fieldset' | 'div' }) {
  const heading = <span className="font-title font-bold text-[20px] text-brand-ink">{n}. {title}</span>;
  if (as === 'div') {
    return <div className="mt-8 first:mt-0"><h3 className="mb-3">{heading}</h3>{children}</div>;
  }
  return (
    <fieldset className="mt-8 first:mt-0">
      <legend className="mb-3">{heading}</legend>
      {children}
    </fieldset>
  );
}

// ── Tarjetas de opción (radio): sopas, frecuencia, meses ──
export function ChoiceCards<T extends string | number>({ name, options, value, onChange, columns }: {
  name: string;
  options: { value: T; big: string; small: string; badge?: { text: string; label: string } }[];
  value: T;
  onChange: (v: T) => void;
  columns: 2 | 3;
}) {
  return (
    <div className={`grid gap-3 ${columns === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {options.map(o => {
        const checked = o.value === value;
        return (
          <label key={String(o.value)} className="cursor-pointer">
            <input type="radio" name={name} className="peer sr-only" checked={checked} onChange={() => onChange(o.value)} />
            <span className={`relative block h-full min-h-[64px] rounded-xl border px-4 py-3 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-brand-cta ${checked ? 'bg-brand-deep border-brand-deep text-white' : 'bg-brand-card border-brand-ink/25 text-brand-ink hover:border-brand-ink'}`}>
              <span className={`block font-title font-extrabold leading-tight ${o.big.length > 3 ? 'text-[18px]' : 'text-[30px]'}`}>{o.big}</span>
              <span className={`block font-body text-[14px] ${checked ? 'text-white/90' : 'text-brand-ink/80'}`}>{o.small}</span>
              {o.badge && (
                // Moto + "gratis" arriba a la derecha (envío gratis con ese número de sopas).
                <span className={`absolute top-2 right-2.5 flex flex-col items-center leading-none ${checked ? 'text-white' : 'text-brand-deep'}`}>
                  <MovingMoto className="h-7" />
                  <span aria-hidden="true" className="mt-0.5 font-body font-bold text-[12px]">{o.badge.text}</span>
                  <span className="sr-only">{o.badge.label}</span>
                </span>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}

// ── Píldoras (radio): gustos, primera entrega ──
export function Pills<T extends string>({ name, options, value, onChange }: {
  name: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(o => {
        const checked = o.value === value;
        return (
          <label key={o.value} className="cursor-pointer">
            <input type="radio" name={name} className="peer sr-only" checked={checked} onChange={() => onChange(o.value)} />
            <span className={`min-h-[44px] px-4 inline-flex items-center rounded-full border font-body font-semibold text-[15px] transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-brand-cta ${checked ? 'bg-brand-deep border-brand-deep text-white' : 'bg-brand-card border-brand-ink/25 text-brand-ink hover:border-brand-ink'}`}>
              {o.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}

// ── Código postal con botón "Revisar" (misma lista de zonas que el carrito y el servidor) ──
export type PostalStatus = 'idle' | 'invalid' | 'ok' | 'no';

export function checkPostal(cp: string): PostalStatus {
  if (!isValidPostal(cp)) return 'invalid';
  return isPostalInZone(cp) ? 'ok' : 'no';
}

export function PostalField({ label, value, status, onChange, onCheck, okText, noText, invalidText, checkLabel, whatsappMessage, hideLabel }: {
  label: string; value: string; status: PostalStatus;
  onChange: (v: string) => void; onCheck: () => void;
  okText: string; noText: string; invalidText: string; checkLabel: string; whatsappMessage: string; hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : LABEL}>{label}</label>
      <div className="flex gap-2">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="06700"
          value={value}
          onChange={(e) => onChange(normalizePostal(e.target.value))}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onCheck(); } }}
          aria-describedby={`${id}-msg`}
          aria-invalid={status === 'invalid' || status === 'no' ? true : undefined}
          className={INPUT}
        />
        <button type="button" onClick={onCheck} className="shrink-0 min-h-[48px] px-5 rounded-xl border-2 border-brand-ink text-brand-ink font-title font-bold text-[16px]">
          {checkLabel}
        </button>
      </div>
      <div id={`${id}-msg`} aria-live="polite" className="mt-2 font-body text-[15px]">
        {status === 'ok' && <p className="flex items-center gap-2 text-brand-deep font-semibold"><CheckCircle className="w-5 h-5" aria-hidden="true" />{okText}</p>}
        {status === 'invalid' && <p className="text-brand-cta font-semibold">{invalidText}</p>}
        {status === 'no' && (
          <div className="rounded-xl bg-chip-clay px-4 py-3 text-brand-ink">
            <p>{noText}</p>
            <a href={whatsappLink(whatsappMessage)} target="_blank" rel="noopener noreferrer"
              className="mt-2 min-h-[44px] inline-flex items-center gap-2 font-semibold underline underline-offset-4">
              <MessageCircle className="w-5 h-5" aria-hidden="true" /> WhatsApp
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Tarjeta resumen (verde oscura, fija a la derecha en escritorio) ──
export function SummaryCard({ kicker, price, unit, rows, boxLabel, boxValue, payLabel, onPay, note, notice, upgrade, busy }: {
  kicker: string; price: string; unit: string;
  rows: [string, string][];
  boxLabel: string; boxValue: string;
  payLabel: string; onPay: () => void; note: string;
  notice: string; // aviso bajo el botón (vista previa o lo que falta); vacío = nada
  upgrade?: React.ReactNode;
  busy?: string; // texto del botón mientras se abre el pago (desactivado)
}) {
  return (
    <aside aria-label={kicker} className="rounded-2xl bg-brand-deep text-white p-6 md:p-7">
      <p className="font-body font-semibold text-[13px] tracking-[0.12em] uppercase text-white/85">{kicker}</p>
      <p className="mt-2 font-title font-extrabold text-[52px] leading-none" aria-live="polite">{price}</p>
      <p className="mt-1 font-body text-[15px] text-white/90">{unit}</p>
      <dl className="mt-5 pt-4 border-t border-white/20 space-y-2 font-body text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-white/85">{k}</dt>
            <dd className="font-semibold text-right">{v}</dd>
          </div>
        ))}
      </dl>
      {upgrade}
      <div className="mt-5 rounded-xl bg-brand-cream text-brand-ink px-4 py-3 flex items-center justify-between gap-3">
        <span className="font-body text-[15px]">{boxLabel}</span>
        <span className="font-title font-extrabold text-[24px] leading-none">{boxValue}</span>
      </div>
      <button type="button" onClick={onPay} disabled={!!busy} aria-busy={!!busy || undefined}
        className="mt-4 w-full min-h-[52px] rounded-xl bg-brand-cta text-white font-title font-bold text-[18px] disabled:opacity-80">
        {busy || payLabel}
      </button>
      <p className="mt-3 font-body text-[14px] leading-snug text-white/85">{note}</p>
      <p aria-live="polite" className={notice ? 'mt-3 rounded-xl bg-white/10 px-4 py-3 font-body text-[14px] leading-snug' : 'sr-only'}>{notice}</p>
    </aside>
  );
}

// ── Tabla de precios ──
export function PriceTable({ title, head, rows, note, highlight }: {
  title: string; head: string[]; rows: string[][]; note: string; highlight?: [number, number];
}) {
  return (
    <div className="mt-10">
      <h3 className="font-title font-bold text-[20px] text-brand-ink">{title}</h3>
      <div className="mt-3 overflow-x-auto rounded-xl">
        <table className="w-full min-w-[340px] border-collapse font-body text-[15px] text-brand-ink">
          <thead className="bg-chip-leaf text-left">
            <tr>{head.map(h => <th key={h} scope="col" className="px-3 md:px-4 py-3 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody className="bg-brand-card">
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-brand-ink/10">
                {r.map((cell, j) => j === 0
                  ? <th key={j} scope="row" className="px-3 md:px-4 py-3 text-left font-semibold">
                      {cell.split('\n').map((line, k) => k === 0 ? line : <span key={k} className="block font-normal text-[13px] text-brand-ink/80">{line}</span>)}
                    </th>
                  : <td key={j} className={`px-3 md:px-4 py-3 ${highlight && highlight[0] === i && highlight[1] === j ? 'font-bold text-brand-cta' : ''}`}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 font-body text-[14px] text-brand-ink/85">{note}</p>
    </div>
  );
}

// ── Productores ──
export function Producers({ title, names, lang }: { title: string; names: string[]; lang: Lang }) {
  return (
    <section className="bg-brand-card px-4 md:px-6 py-12 md:py-20" aria-labelledby="club-productores">
      <div className="max-w-7xl mx-auto md:grid md:grid-cols-2 md:gap-12 md:items-center">
        <div className="aspect-[3/2] rounded-2xl overflow-hidden">
          <HomeImage name="huerto" widths={[640, 1000]} ratio={3 / 2} sizes="(min-width: 768px) 50vw, 100vw"
            alt={lang === 'es' ? 'Caja de jitomates de productor local' : 'A crate of tomatoes from a local grower'} />
        </div>
        <div className="mt-6 md:mt-0">
          <h2 id="club-productores" className="font-title font-bold text-[28px] md:text-[36px] leading-tight text-brand-ink">{title}</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {names.map(n => <li key={n} className="rounded-md bg-chip-leaf px-2.5 py-1.5 font-body font-semibold text-[14px] text-brand-ink">{n}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

// ── Banda verde con la foto del congelador: lleva a la otra página ──
export function CrossSellBand({ title, text, cta, lang }: {
  title: string; text: string; lang: Lang;
  cta: { label: string; href: string; onClick?: () => void }; // sin onClick = enlace externo (WhatsApp), en otra pestaña
}) {
  return (
    <section className="bg-brand-deep text-brand-cream md:grid md:grid-cols-2" aria-labelledby="club-banda">
      <div className="aspect-[3/2] md:aspect-auto md:min-h-[400px]">
        <HomeImage name="congelador" widths={[640, 1000]} ratio={3 / 2} sizes="(min-width: 768px) 50vw, 100vw"
          alt={lang === 'es' ? 'Una mano toma una bolsa de sopa Ondo del congelador' : 'A hand takes a pouch of Ondo soup from the freezer'} />
      </div>
      <div className="px-4 md:px-12 py-10 md:py-16 flex flex-col justify-center items-start">
        <h2 id="club-banda" className="font-title font-bold text-[32px] md:text-[40px] leading-tight">{title}</h2>
        <p className="mt-3 font-body text-[17px] leading-relaxed text-brand-cream/95 max-w-xl">{text}</p>
        {cta.onClick
          ? <a href={cta.href} onClick={(e) => { e.preventDefault(); cta.onClick!(); }} className={`${CTA} mt-6`}>{cta.label}</a>
          : <a href={cta.href} target="_blank" rel="noopener noreferrer" className={`${CTA} mt-6 gap-2`}><MessageCircle className="w-5 h-5" aria-hidden="true" />{cta.label}</a>}
      </div>
    </section>
  );
}
