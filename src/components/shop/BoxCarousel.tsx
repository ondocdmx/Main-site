// Carrusel de cajas: las cajas de products.json (isBox, en su orden) y al final "Regala sopa" (/regala).
// Móvil: se desliza con el dedo y asoma la siguiente tarjeta. Escritorio: flechas. Avanza solo cada 4 s. Lo usan la home ("Empieza aquí")
// y /tienda (arriba de la rejilla, solo sin filtro).
import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import BoxCard from './BoxCard';

type Lang = 'es' | 'en';
const AUTOPLAY_MS = 4000;

export type GiftSlide = { title: string; text: string; cta: string; href: string; image: string; alt: string };

export default function BoxCarousel({ boxes, products, lang, resolveText, badge, quantityOf, onAdd, onRemove, onOpen, gift, onNavigate, label }: {
  boxes: any[];
  products: any[];
  lang: Lang;
  resolveText: (v: any) => string;
  badge: string;
  quantityOf: (productId: string) => number;
  onAdd: (product: any) => void;
  onRemove: (product: any) => void;
  onOpen: (product: any, index: number) => void;
  gift?: GiftSlide;
  onNavigate: (href: string) => void;
  label: string;
}) {
  const es = lang === 'es';
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const count = boxes.length + (gift ? 1 : 0);

  // Qué tarjeta está a la vista (para las flechas y los puntos).
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => {
      const slides = Array.from(el.children) as HTMLElement[];
      const left = el.scrollLeft;
      let best = 0;
      slides.forEach((s, i) => { if (Math.abs(s.offsetLeft - el.offsetLeft - left) < Math.abs(slides[best].offsetLeft - el.offsetLeft - left)) best = i; });
      setIndex(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 ? slides.length - 1 : best);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const go = (i: number) => {
    const el = track.current;
    const slide = el?.children[i] as HTMLElement | undefined;
    if (el && slide) el.scrollTo({ left: slide.offsetLeft - el.offsetLeft, behavior: 'smooth' });
  };

  // Avanza solo cada 4 s (al final vuelve a la primera). Se pausa con el mouse encima o el foco dentro;
  // se apaga para siempre si la persona lo mueve (dedo, rueda, flechas) y nunca corre con "reducir movimiento".
  const root = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [visible, setVisible] = useState(false);
  const indexRef = useRef(0);
  indexRef.current = index;
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (stopped || paused || !visible || count < 2) return;
    const id = window.setInterval(() => go((indexRef.current + 1) % count), AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [stopped, paused, visible, count]);
  const stop = () => setStopped(true);

  if (count === 0) return null;
  const slide = 'shrink-0 snap-start w-[88%] md:w-[86%] lg:w-[80%] flex';

  return (
    <div ref={root} role="region" aria-roledescription={es ? 'carrusel' : 'carousel'} aria-label={label} className="col-span-full"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setPaused(false); }}>
      <div
        ref={track}
        onTouchStart={stop} onWheel={(e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stop(); }} onPointerDown={stop}
        className="-mx-4 px-4 md:mx-0 md:px-0 flex gap-3 md:gap-5 overflow-x-auto snap-x snap-mandatory scroll-px-4 md:scroll-px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {boxes.map((box, i) => (
          <div key={box._id} className={slide} role="group" aria-roledescription={es ? 'tarjeta' : 'slide'} aria-label={`${i + 1} ${es ? 'de' : 'of'} ${count}`}>
            <BoxCard
              product={box}
              products={products}
              lang={lang}
              resolveText={resolveText}
              badge={i === 0 ? badge : ''}
              quantity={quantityOf(box._id)}
              onAdd={() => onAdd(box)}
              onRemove={() => onRemove(box)}
              onOpen={() => onOpen(box, i)}
            />
          </div>
        ))}
        {gift && (
          <div className={slide} role="group" aria-roledescription={es ? 'tarjeta' : 'slide'} aria-label={`${count} ${es ? 'de' : 'of'} ${count}`}>
            <article className="w-full bg-brand-light-orange text-brand-ink rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
              <a href={gift.href} onClick={(e) => { e.preventDefault(); onNavigate(gift.href); }} className="relative block aspect-square md:aspect-auto md:min-h-[360px]" tabIndex={-1} aria-hidden="true">
                <img src={`/images/home/${gift.image}-960.webp`} srcSet={`/images/home/${gift.image}-640.webp 640w, /images/home/${gift.image}-960.webp 960w`}
                  sizes="(min-width: 768px) 40vw, 88vw" alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover object-[50%_20%]" />
              </a>
              <div className="min-w-0 p-5 md:p-8 flex flex-col justify-center">
                <h3 className="font-title font-bold text-[26px] md:text-[32px] leading-tight">{gift.title}</h3>
                <p className="mt-2 font-body text-[16px] leading-relaxed">{gift.text}</p>
                <a
                  href={gift.href}
                  onClick={(e) => { e.preventDefault(); onNavigate(gift.href); }}
                  className="mt-5 min-h-[48px] px-6 self-start inline-flex items-center justify-center rounded-xl bg-brand-deep text-brand-cream font-title font-bold text-[17px]"
                >
                  {gift.cta}
                </a>
              </div>
            </article>
          </div>
        )}
      </div>

      {count > 1 && (
        <div className="mt-3 flex items-center justify-center md:justify-end gap-3">
          <div className="flex gap-1.5 md:hidden" aria-hidden="true">
            {Array.from({ length: count }, (_, i) => (
              <span key={i} className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-brand-deep' : 'w-2 bg-brand-ink/25'}`} />
            ))}
          </div>
          <div className="hidden md:flex gap-2">
            <button type="button" onClick={() => { stop(); go(Math.max(0, index - 1)); }} disabled={index === 0} aria-label={es ? 'Anterior' : 'Previous'}
              className="w-11 h-11 rounded-full border-2 border-brand-ink text-brand-ink flex items-center justify-center disabled:opacity-30">
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => { stop(); go(Math.min(count - 1, index + 1)); }} disabled={index === count - 1} aria-label={es ? 'Siguiente' : 'Next'}
              className="w-11 h-11 rounded-full border-2 border-brand-ink text-brand-ink flex items-center justify-center disabled:opacity-30">
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
