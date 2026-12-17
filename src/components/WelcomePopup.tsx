// Pop-up de bienvenida: 10% en el primer pedido con un código personal que llega por correo (api/welcome-code.ts).
// Sale a los 10 s o al llegar a media página. Cerrarlo lo esconde hasta la siguiente visita (sessionStorage) y deja
// un botón "Reclama 10%" abajo a la izquierda que lo vuelve a abrir;
// pedir el código o comprar lo apaga para siempre en ese navegador (localStorage). Textos: settings.json → welcomePopup.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import settings from '../content/settings.json';
import { COMMERCE } from '../commerce/config';
import { whatsappLink } from '../commerce/whatsapp';
import { pushEvent } from '../analytics';

type Lang = 'es' | 'en';
const DONE_KEY = 'ondo_welcome_done';
const CLOSED_KEY = 'ondo_welcome_closed';
const DELAY_MS = 10_000;
const COPY = (settings as any).welcomePopup as Record<string, { es: string; en: string }>;

const read = (store: () => Storage, key: string) => { try { return store().getItem(key); } catch { return null; } };
const write = (store: () => Storage, key: string) => { try { store().setItem(key, '1'); } catch { /* noop */ } };

// Para App.tsx: al volver de un pago, el pop-up no vuelve a salir en ese navegador.
export const markWelcomeDone = () => write(() => localStorage, DONE_KEY);
export const welcomeAlreadyHandled = () => !!read(() => localStorage, DONE_KEY) || !!read(() => sessionStorage, CLOSED_KEY);

export default function WelcomePopup({ lang, blocked, raised, hidePill, privacyHref, shopHref, onNavigate }: {
  lang: Lang;
  blocked: boolean; // carrito abierto, popup de pago, menú… o una página donde no va
  raised: boolean; // en móvil, deja sitio a la barra del carrito
  hidePill: boolean; // la ficha de producto tiene su propia barra abajo
  privacyHref: string;
  shopHref: string;
  onNavigate: (href: string) => void;
}) {
  const [due, setDue] = useState(false);
  const [open, setOpen] = useState(false);
  // Lo cerró en esta visita sin pedir el código: queda el botón para reabrirlo.
  const [pill, setPill] = useState(() => !read(() => localStorage, DONE_KEY) && !!read(() => sessionStorage, CLOSED_KEY));
  const [email, setEmail] = useState('');
  const [trap, setTrap] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'invalid' | 'error'>('idle');
  const dialogRef = useRef<HTMLDivElement>(null);
  const t = (k: string) => (COPY[k]?.[lang] || COPY[k]?.es || '')
    .replace('{pct}', `${COMMERCE.welcomePercent}%`)
    .replace('{dias}', String((settings as any).welcomeCodeDays || 30));

  // Cuándo toca: 10 s o media página, lo que pase primero (una vez por visita).
  useEffect(() => {
    if (welcomeAlreadyHandled()) return;
    const fire = () => setDue(true);
    const timer = window.setTimeout(fire, DELAY_MS);
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max > 0 && window.scrollY >= max / 2) fire();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.clearTimeout(timer); window.removeEventListener('scroll', onScroll); };
  }, []);

  useEffect(() => {
    if (due && !blocked && !open && state === 'idle' && !welcomeAlreadyHandled()) {
      setOpen(true);
      pushEvent('welcome_popup_view');
    }
  }, [due, blocked, open, state]);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    if (state !== 'done') {
      write(() => sessionStorage, CLOSED_KEY);
      setPill(true);
    }
    setOpen(false);
  }

  if (!open) {
    if (!pill || blocked || hidePill || state === 'done') return null;
    return (
      <button
        type="button"
        onClick={() => { setState('idle'); setOpen(true); pushEvent('welcome_popup_reopen'); }}
        className={`fixed left-4 z-40 min-h-[44px] px-4 rounded-full bg-brand-cta text-white font-title font-bold text-[15px] shadow-lg md:bottom-6 ${raised ? 'bottom-[calc(88px+env(safe-area-inset-bottom))]' : 'bottom-[calc(16px+env(safe-area-inset-bottom))]'}`}
      >
        {t('pill')}
      </button>
    );
  }
  if (blocked && state !== 'done') return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) { setState('invalid'); return; }
    setState('sending');
    try {
      const res = await fetch('/api/welcome-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value, empresa: trap }),
      });
      if (res.status === 400) { setState('invalid'); return; }
      if (!res.ok) throw new Error(String(res.status));
      markWelcomeDone();
      setState('done');
      pushEvent('welcome_signup');
    } catch {
      setState('error');
    }
  }

  const done = state === 'done';
  return (
    <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/40 md:p-4" onClick={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bienvenida-titulo"
        tabIndex={-1}
        onClick={e => e.stopPropagation()}
        className="relative w-full md:max-w-md bg-brand-card text-brand-ink rounded-t-3xl md:rounded-3xl shadow-2xl px-6 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none"
      >
        <button
          type="button"
          onClick={close}
          aria-label={t('close')}
          className="absolute top-2 right-2 w-11 h-11 flex items-center justify-center rounded-full text-[28px] leading-none hover:bg-brand-ink/5"
        >
          <span aria-hidden="true">×</span>
        </button>

        {done ? (
          <div role="status">
            <h2 id="bienvenida-titulo" className="font-title font-extrabold text-[30px] leading-tight pr-8">{t('doneTitle')}</h2>
            <p className="mt-3 font-body text-[16px] leading-relaxed">{t('doneBody')}</p>
            <a
              href={shopHref}
              onClick={(e) => { e.preventDefault(); setOpen(false); onNavigate(shopHref); }}
              className="mt-6 w-full min-h-[52px] inline-flex items-center justify-center rounded-full bg-brand-cta text-white font-title font-bold text-[18px]"
            >
              {t('doneButton')}
            </a>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <p className="font-body font-semibold text-[14px] text-brand-mid">{t('kicker')}</p>
            <h2 id="bienvenida-titulo" className="mt-1 font-title font-extrabold text-[32px] md:text-[36px] leading-tight pr-8">{t('title')}</h2>
            <p className="mt-3 font-body text-[16px] leading-relaxed">{t('body')}</p>

            <label htmlFor="bienvenida-correo" className="block mt-5 mb-1 font-body font-semibold text-[14px]">{t('label')}</label>
            <input
              id="bienvenida-correo"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={e => { setEmail(e.target.value); if (state === 'invalid' || state === 'error') setState('idle'); }}
              aria-invalid={state === 'invalid'}
              aria-describedby={state === 'invalid' || state === 'error' ? 'bienvenida-error' : undefined}
              className="w-full h-14 px-4 rounded-xl border border-brand-ink/30 bg-white font-body text-[17px] focus:outline-none focus:ring-2 focus:ring-brand-deep"
              placeholder="tu@correo.com"
            />
            {/* Campo trampa para bots: fuera de la pantalla y fuera del orden de tabulación */}
            <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
              <label htmlFor="bienvenida-empresa">Empresa</label>
              <input id="bienvenida-empresa" tabIndex={-1} autoComplete="off" value={trap} onChange={e => setTrap(e.target.value)} />
            </div>
            {(state === 'invalid' || state === 'error') && (
              <p id="bienvenida-error" role="alert" className="mt-2 font-body text-[14px] text-[#A3360F]">
                {t(state)}{' '}
                {state === 'error' && (
                  <a href={whatsappLink(lang === 'es' ? 'Hola Ondo, quiero mi código de bienvenida.' : 'Hi Ondo, I would like my welcome code.')}
                    target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">WhatsApp</a>
                )}
              </p>
            )}

            <button
              type="submit"
              disabled={state === 'sending'}
              className="mt-4 w-full min-h-[52px] rounded-full bg-brand-cta text-white font-title font-bold text-[18px] disabled:opacity-70"
            >
              {state === 'sending' ? t('sending') : t('button')}
            </button>
            <p className="mt-3 font-body text-[13px] leading-snug text-brand-ink/80">{t('fine')}</p>
            <p className="mt-1 font-body text-[13px] leading-snug text-brand-ink/80">
              {t('privacy')}{' '}
              <a href={privacyHref} target="_blank" rel="noopener" className="underline underline-offset-2 inline-block py-1">{t('privacyLink')}</a>.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
