// Lo que rodea a todas las páginas: barra de anuncio, cabecera, footer y botón flotante de WhatsApp (móvil).
import React, { useEffect, useState } from 'react';
import { Menu, MessageCircle, ShoppingCart, X } from 'lucide-react';
import { announcementText } from '../../commerce/cartCopy';
import { activeDeliveryNotice, nextDeliveryDate } from '../../commerce/delivery';
import { whatsappLink } from '../../commerce/whatsapp';

type Lang = 'es' | 'en';
export type NavLink = { href: string; label: string };

// Próxima entrega, recalculada al volver a la pestaña y cada minuto (el corte puede pasar con la página abierta).
export function useNextDelivery(): string {
  const [iso, setIso] = useState(() => nextDeliveryDate());
  useEffect(() => {
    const refresh = () => setIso(nextDeliveryDate());
    const id = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return iso;
}

// `children` reemplaza el texto de la próxima entrega (las páginas del club tienen el suyo).
// Si hay aviso de reparto (settings.json → deliveryNotice), va encima, en naranja claro.
export function AnnouncementBar({ deliveryIso, lang, children }: { deliveryIso: string; lang: Lang; children?: React.ReactNode }) {
  const notice = activeDeliveryNotice(lang);
  return (
    <>
      {notice && (
        <p role="status" className="bg-brand-light-orange text-brand-ink text-center font-body font-semibold text-[14px] leading-snug px-4 py-2">
          {notice}
        </p>
      )}
      <p className="bg-brand-deep text-brand-cream text-center font-body font-semibold text-[14px] leading-snug px-4 py-2">
        {children ?? announcementText(deliveryIso, lang)}
      </p>
    </>
  );
}

// Enlaces internos: el clic lo maneja App (rutas sin recargar); el href sirve para abrir en otra pestaña.
const internalClick = (onNavigate: (href: string) => void, href: string, after?: () => void) => (e: React.MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  after?.();
  onNavigate(href);
};

function LangSwitch({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="flex items-center font-body font-semibold text-[14px]" role="group" aria-label={lang === 'es' ? 'Idioma' : 'Language'}>
      {(['es', 'en'] as const).map(l => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`min-h-[44px] min-w-[40px] px-2 uppercase ${lang === l ? 'text-brand-ink underline underline-offset-4' : 'text-brand-ink/70 hover:text-brand-ink'}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export function SiteHeader({ lang, setLang, links, cartCount, onOpenCart, onNavigate, active, cta }: {
  lang: Lang;
  setLang: (l: Lang) => void;
  links: NavLink[];
  cartCount: number;
  onOpenCart: () => void;
  onNavigate: (href: string) => void;
  active?: string; // href del enlace de la página actual (se marca en naranja)
  cta?: { label: string; href: string; onClick: () => void }; // botón a la derecha (páginas del club)
}) {
  const es = lang === 'es';
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-30 bg-brand-cream border-b border-brand-ink/10">
      <div className="max-w-7xl mx-auto px-2 md:px-6 h-16 md:h-20 grid grid-cols-[1fr_auto_1fr] items-center">
        <div className="flex items-center">
          <button
            type="button"
            className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-ink"
            aria-expanded={open}
            aria-controls="menu-movil"
            aria-label={es ? (open ? 'Cerrar menú' : 'Abrir menú') : (open ? 'Close menu' : 'Open menu')}
            onClick={() => setOpen(o => !o)}
          >
            {open ? <X className="w-6 h-6" aria-hidden="true" /> : <Menu className="w-6 h-6" aria-hidden="true" />}
          </button>
          <nav className="hidden md:flex items-center gap-6 font-title font-bold text-[17px] text-brand-ink" aria-label={es ? 'Principal' : 'Main'}>
            {links.map(l => (
              <a key={l.href} href={l.href} onClick={internalClick(onNavigate, l.href)} aria-current={active === l.href ? 'page' : undefined}
                className={`min-h-[44px] flex items-center hover:underline underline-offset-4 ${active === l.href ? 'text-brand-cta' : ''}`}>{l.label}</a>
            ))}
          </nav>
        </div>

        <a href="/" onClick={internalClick(onNavigate, '/', close)} className="flex items-center min-h-[44px]" aria-label={es ? 'Ondo, inicio' : 'Ondo, home'}>
          <img src="/images/ondo-logo-orange.png" alt="" width={388} height={210} className="h-9 md:h-12 w-auto" />
        </a>

        <div className="flex items-center justify-end gap-1 md:gap-3">
          <div className="hidden md:block"><LangSwitch lang={lang} setLang={setLang} /></div>
          {cta && (
            <a href={cta.href} onClick={(e) => { e.preventDefault(); cta.onClick(); }}
              className="hidden lg:inline-flex min-h-[44px] px-5 items-center rounded-xl bg-brand-cta text-white font-title font-bold text-[16px] order-last">
              {cta.label}
            </a>
          )}
          <button
            type="button"
            onClick={onOpenCart}
            aria-label={es ? `Ver carrito, ${cartCount} ${cartCount === 1 ? 'artículo' : 'artículos'}` : `View cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`}
            className="relative min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-ink"
          >
            <ShoppingCart className="w-7 h-7" aria-hidden="true" />
            {cartCount > 0 && (
              <span aria-hidden="true" className="absolute top-0.5 right-0 min-w-[20px] h-5 px-1 rounded-full bg-brand-cta text-white font-body font-bold text-[12px] leading-5 text-center">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {open && (
        <nav id="menu-movil" className="md:hidden border-t border-brand-ink/10 bg-brand-cream px-4 pb-4" aria-label={es ? 'Principal' : 'Main'}>
          <ul className="font-title font-bold text-[20px] text-brand-ink">
            {links.map(l => (
              <li key={l.href} className="border-b border-brand-ink/10">
                <a href={l.href} onClick={internalClick(onNavigate, l.href, close)} aria-current={active === l.href ? 'page' : undefined}
                  className={`min-h-[52px] flex items-center ${active === l.href ? 'text-brand-cta' : ''}`}>{l.label}</a>
              </li>
            ))}
            <li className="border-b border-brand-ink/10">
              <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="min-h-[52px] flex items-center gap-2">
                <MessageCircle className="w-5 h-5" aria-hidden="true" /> WhatsApp
              </a>
            </li>
          </ul>
          <div className="pt-2"><LangSwitch lang={lang} setLang={setLang} /></div>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter({ lang, tagline, links, instagramUrl, email, onNavigate, raised }: {
  lang: Lang;
  tagline: string;
  links: NavLink[];
  instagramUrl: string;
  email: string;
  onNavigate: (href: string) => void;
  raised: boolean; // deja sitio a la barra del carrito (móvil)
}) {
  const es = lang === 'es';
  return (
    <footer className={`bg-brand-ink text-brand-cream px-4 md:px-6 pt-12 ${raised ? 'pb-28 md:pb-12' : 'pb-12'}`}>
      <div className="max-w-7xl mx-auto md:grid md:grid-cols-2 md:gap-12">
        <div>
          <img src="/images/ondo-logo-orange.png" alt="Ondo" width={388} height={210} loading="lazy" className="h-12 w-auto" />
          <p className="mt-4 font-body text-[16px] leading-relaxed max-w-md">{tagline}</p>
        </div>
        <div className="mt-6 md:mt-0 flex items-start gap-4">
          <div className="flex-1 min-w-0">
          <ul className="flex flex-wrap gap-x-5 font-body text-[15px]">
            {links.map(l => (
              <li key={l.label}>
                <a href={l.href} onClick={internalClick(onNavigate, l.href)} className="min-h-[44px] inline-flex items-center underline underline-offset-4">{l.label}</a>
              </li>
            ))}
            {instagramUrl && (
              <li><a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="min-h-[44px] inline-flex items-center underline underline-offset-4">Instagram</a></li>
            )}
            {email && (
              <li><a href={`mailto:${email}`} className="min-h-[44px] inline-flex items-center underline underline-offset-4">{email}</a></li>
            )}
          </ul>
          <p className="mt-6 font-body text-[13px] text-brand-cream/80">© {new Date().getFullYear()} Ondo</p>
          </div>
          <a
            href={whatsappLink(es ? 'Hola Ondo, tengo una pregunta.' : 'Hi Ondo, I have a question.')}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={es ? 'Escríbenos por WhatsApp' : 'Message us on WhatsApp'}
            className="shrink-0 w-12 h-12 -mt-1 flex items-center justify-center text-brand-cream hover:text-white"
          >
            <WhatsAppIcon className="w-8 h-8" />
          </a>
        </div>
      </div>
    </footer>
  );
}

// Logo de WhatsApp (glifo de Simple Icons), en el color del texto.
export function WhatsAppIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

// Botón flotante (solo móvil). Aparece al bajar (no tapa los botones del hero) y sube cuando está
// la barra del carrito para no taparla.
export function WhatsAppFloat({ lang, raised }: { lang: Lang; raised: boolean }) {
  const es = lang === 'es';
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 500);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!scrolled) return null;
  return (
    <a
      href={whatsappLink(es ? 'Hola Ondo, tengo una pregunta.' : 'Hi Ondo, I have a question.')}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={es ? 'Escríbenos por WhatsApp' : 'Message us on WhatsApp'}
      className={`md:hidden fixed right-4 z-40 w-14 h-14 rounded-full bg-brand-deep text-brand-cream flex items-center justify-center shadow-lg ${raised ? 'bottom-[calc(88px+env(safe-area-inset-bottom))]' : 'bottom-[calc(16px+env(safe-area-inset-bottom))]'}`}
    >
      <MessageCircle className="w-7 h-7" aria-hidden="true" />
    </a>
  );
}
