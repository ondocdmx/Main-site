import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { ShoppingCart, Search, User, X, Menu, Plus, Minus, Mail, CheckCircle, AlertTriangle } from 'lucide-react';
// Contenido de la web (textos, sopas, fotos, zonas de reparto): se edita en estos JSON.
// Exportado de Sanity en la migración (scripts/export-sanity.mjs); ver AGENTS.md.
import settingsContent from './content/settings.json';
import productsContent from './content/products.json';
import {
  pushEvent, pushEcommerce, productToItem,
  captureAttribution, saveCheckoutSnapshot, readCheckoutSnapshot, firePurchaseOnce,
} from './analytics';
import { priceCart, discountPercentFor, applyPercent, cartNudge } from './commerce/priceCart';
import { COMMERCE, toCents } from './commerce/config';
import { formatDeliveryDate, nextDeliveryDate } from './commerce/delivery';
import { formatMXN, nudgeMessage } from './commerce/cartCopy';
import type { CheckoutRequest, CheckoutResult } from './components/CartDrawer';
import type { OrderSummary } from './components/OrderSuccess';
import ShopSection from './components/shop/ShopSection';
// Se cargan aparte, solo cuando hacen falta: la home pinta antes (Lighthouse, fase 3).
const CartDrawer = lazy(() => import('./components/CartDrawer'));
const OrderSuccess = lazy(() => import('./components/OrderSuccess'));
const ProductPage = lazy(() => import('./components/shop/ProductPage'));
const WelcomePopup = lazy(() => import('./components/WelcomePopup'));
const PrivacyPage = lazy(() => import('./components/PrivacyPage'));
import { StickyCartBar, AddedToast } from './components/shop/CartBar';
import type { ShopFilter } from './components/shop/shopList';
import HomePage, { type Testimonials } from './components/home/HomePage';
import { AnnouncementBar, SiteFooter, SiteHeader, WhatsAppFloat, useNextDelivery } from './components/home/SiteChrome';
import type { FaqItem } from './components/home/Faq';
import { fillTokens, homeTokens } from './components/home/homeCopy';
import { giftMeta, shopMeta, soupscriptionMeta } from './seo';
import SoupscriptionPage, { BUILDER_ID } from './components/club/SoupscriptionPage';
import GiftPage, { GIFT_BUILDER_ID } from './components/club/GiftPage';
import GiftActivationPage from './components/club/GiftActivationPage';
import { Rich } from './components/club/ClubParts';
import { CLUB, makeT } from './components/club/clubCopy';
import faqContent from './content/faq.json';
import testimonialsContent from './content/testimonials.json';

// Dónde se agregó al carrito (add_to_cart → add_location en GA4; ver docs/TRACKING.md).
export type AddLocation = 'grid' | 'product_page' | 'completa_tu_caja' | 'carrito';

// Próxima entrega (hora de Ciudad de México, corte en settings.json). El funnel la calcula al cargar la página;
// el carrito la recalcula cada minuto.
const nextDelivery = nextDeliveryDate();
const nextEs = formatDeliveryDate(nextDelivery, 'es');
const nextEn = formatDeliveryDate(nextDelivery, 'en');

// Carrito guardado en el navegador (solo _id + cantidad; los precios se leen siempre de products.json).
const CART_KEY = 'ondo_cart';
function loadSavedCart(): { product: any; quantity: number }[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return (Array.isArray(saved) ? saved : [])
      .map((l: any) => ({ product: (productsContent as any[]).find(p => p._id === l?.id), quantity: l?.quantity }))
      .filter(l => l.product && !l.product.soldOut && !l.product.onlySubscriptions && Number.isInteger(l.quantity) && l.quantity > 0);
  } catch {
    return [];
  }
}

const t = {
  es: {
    navShop: "TIENDA",
    navSubs: "SUSCRIPCIÓN",
    navSteps: "CÓMO FUNCIONA",
    navAbout: "NOSOTROS",
    emptyCart: "Tu carrito está vacío",
    subtotal: "Subtotal",
    checkout: "Ir a pagar",
    heroTitle: "FIRST WE SOUP",
    heroSub: "Nuestra misión es nutrir cuerpo y comunidad con profundidad — en sabor, origen y experiencia.",
    shopNow: "¡APAPÁCHATE!",
    filtersTitle: "Filtros",
    filterBundle: "Vegetariano",
    filterNew: "Frío",
    filterBestseller: "Caliente",
    filterVegan: "Vegano",
    sortBy: "Ordenar por",
    addToCart: "Agregar al Carrito",
    splitTitle: "SIPS AND SIMMERS,\nSHIPPED.",
    splitSub: "Sin compromiso • Nunca te quedes sin stock",
    subscribeSave: "SUSCRÍBETE Y AHORRA",
    offLife: "20% de descuento de por vida",
    stepsTitle: "La cena es así de fácil",
    step1Title: "1. Elige tus sopas",
    step1Desc: "Navega y elige de nuestras recetas curadas desde nuestra tienda.",
    step2Title: "2. Recibe fresco",
    step2Desc: "Ingredientes frescos entregados en la puerta de tu casa.",
    step3Title: "3. Disfruta con confianza",
    step3Desc: "Sigue simples instrucciones y disfruta deliciosos platillos caseros sin estrés.",
    aboutTitle: "Nutrición para un\nmundo acelerado.",
    aboutSub: "In soup we trust. Nuestra misión es nutrir cuerpo y comunidad con profundidad — en sabor, origen y experiencia.",
    bestSellersTitle: "CALDOS MÁS VENDIDOS",
    shopBestSellers: "COMPRA LOS MÁS VENDIDOS",
    subscribeTab: "Suscripción",
    singleTab: "Una sola compra",
    deliverySlotTitle: "¿Cuándo te enviamos tu pedido?",
    deliverySlotSub: `Tu próxima entrega es el ${nextEs}. Elige tu franja horaria:`,
    slot1: `${nextEs.charAt(0).toUpperCase() + nextEs.slice(1)} · 9:00 – 13:00`,
    slot2: `${nextEs.charAt(0).toUpperCase() + nextEs.slice(1)} · 13:00 – 17:00`,
    slot3: `${nextEs.charAt(0).toUpperCase() + nextEs.slice(1)} · 17:00 – 21:00`,
    deliveryContactTitle: "¿Cómo te avisamos cuando vamos de camino?",
    deliveryPhone: "Teléfono",
    deliveryEmail: "Email",
    deliveryContactNote: "Introduce al menos uno para poder avisarte.",
    deliverySlotRequired: "Selecciona una franja horaria para continuar.",
    deliveryContactRequired: "Introduce un teléfono o email para que podamos avisarte de la entrega.",
  },
  en: {
    navShop: "SHOP",
    navSubs: "SUBSCRIPTION",
    navSteps: "HOW IT WORKS",
    navAbout: "ABOUT",
    emptyCart: "Your cart is empty",
    subtotal: "Subtotal",
    checkout: "Go to checkout",
    heroTitle: "FIRST WE SOUP",
    heroSub: "Our Mission is to nourish body and community with depth — in flavor, sourcing, and experience.",
    shopNow: "¡APAPÁCHATE!",
    filtersTitle: "Filters",
    filterBundle: "Vegetarian",
    filterNew: "Cold",
    filterBestseller: "Hot",
    filterVegan: "Vegan",
    sortBy: "Sort by",
    addToCart: "Add to Cart",
    splitTitle: "SIPS AND SIMMERS,\nSHIPPED.",
    splitSub: "No Commitment • Never Run Out",
    subscribeSave: "SUBSCRIBE & SAVE",
    offLife: "20% Off for Life",
    stepsTitle: "Dinner's easy as 1, 2, 3",
    step1Title: "1. Pick your meals",
    step1Desc: "Browse and choose from our chef-curated recipes from our shop each week.",
    step2Title: "2. Ingredients arrive fresh",
    step2Desc: "Fresh, portioned ingredients are delivered right to your door in a convenient box.",
    step3Title: "3. Cook with confidence",
    step3Desc: "Follow simple instructions and enjoy delicious, home-cooked meals without the stress.",
    aboutTitle: "Nutrition for a\nrushed world.",
    aboutSub: "In soup we trust. Our Mission is to nourish body and community with depth — in flavor, sourcing, and experience.",
    bestSellersTitle: "BEST SELLING BROTH",
    shopBestSellers: "SHOP BEST SELLERS",
    subscribeTab: "Subscription",
    singleTab: "Single Purchase",
    deliverySlotTitle: "When should we deliver your order?",
    deliverySlotSub: `Your next delivery is on ${nextEn}. Choose your time slot:`,
    slot1: `${nextEn} · 9:00 – 13:00`,
    slot2: `${nextEn} · 13:00 – 17:00`,
    slot3: `${nextEn} · 17:00 – 21:00`,
    deliveryContactTitle: "How should we notify you when we're on our way?",
    deliveryPhone: "Phone",
    deliveryEmail: "Email",
    deliveryContactNote: "Enter at least one so we can reach you.",
    deliverySlotRequired: "Please select a time slot to continue.",
    deliveryContactRequired: "Please enter a phone or email so we can notify you about your delivery.",
  }
};

// Ruta del funnel de suscripción (usada en nav, routing y vercel.json)
const SOUPSCRIPTION_ROUTE = '/soupscripciones';
// Catálogo completo con filtros (antes /sopas y /#shop, que redirigen aquí)
const SHOP_ROUTE = '/tienda';
// Regalo de sopa y su activación (la persona que lo recibe; vista previa por ahora)
const GIFT_ROUTE = '/regala';
const GIFT_ACTIVATION_ROUTE = '/regala/activar';
// Aviso de privacidad (texto en src/content/privacy.json)
const PRIVACY_ROUTE = '/privacidad';
// Al volver de un pago (carrito, soupscripción o regalo) el pop-up de bienvenida ya no sale en este navegador.
// Misma clave que src/components/WelcomePopup.tsx.
const WELCOME_DONE_KEY = 'ondo_welcome_done';
if (typeof window !== 'undefined' && /[?&]session_id=/.test(window.location.search)) {
  try { localStorage.setItem(WELCOME_DONE_KEY, '1'); } catch { /* noop */ }
}

export default function App() {
  const [lang, setLang] = useState<'es' | 'en'>('es');
  const [purchaseMode, setPurchaseMode] = useState<'subscription' | 'single'>('subscription');
  const [cart, setCart] = useState<{product: any, quantity: number}[]>(loadSavedCart);
  const [isCartOpen, setIsCartOpen] = useState(false);
  // El carrito se monta la primera vez que se abre (y se queda montado para su animación).
  const [cartMounted, setCartMounted] = useState(false);
  useEffect(() => { if (isCartOpen) setCartMounted(true); }, [isCartOpen]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const settings: any = settingsContent;
  // Productos ya ordenados por `order` (asc)
  const displayProducts: any[] = productsContent;

  // Cart mixing warning
  const [showMixWarning, setShowMixWarning] = useState(false);
  const [mixPendingProduct, setMixPendingProduct] = useState<{ product: any; location: AddLocation; quantity: number } | null>(null);
  // Aviso "Agregada · Ver carrito": cambia en cada agregado (0 = cerrado)
  const [toastStamp, setToastStamp] = useState(0);

  // Product detail popup
  // Ficha de producto (/sopas/:slug): página propia; al volver, la home recupera su scroll.
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const homeScrollY = useRef<number | null>(null);
  const cameFromSite = useRef(false);
  const viewedProductId = useRef<string | null>(null);

  // Filtros de la tienda (settings.json → shopFilters)
  const shopFilters = (settingsContent as any).shopFilters as ShopFilter[];

  // Payment success confirmation
  const [showPaymentSuccess, setShowPaymentSuccess] = useState(false);
  const [paymentSuccessType, setPaymentSuccessType] = useState<'subscription' | 'payment' | null>(null);
  const [orderSummary, setOrderSummary] = useState<OrderSummary | null | false>(null);

  useEffect(() => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart.map(l => ({ id: l.product._id, quantity: l.quantity })))); } catch { /* noop */ }
  }, [cart]);

  useEffect(() => {
    // Capturar atribución ANTES de limpiar la URL
    captureAttribution();
    const params = new URLSearchParams(window.location.search);
    const isSubscriptionSuccess = params.get('subscription') === 'success';
    const isPaymentSuccess = params.get('payment') === 'success';
    if (isSubscriptionSuccess || isPaymentSuccess) {
      const type = isSubscriptionSuccess ? 'subscription' : 'payment';
      setPaymentSuccessType(type);
      setShowPaymentSuccess(true);
      // purchase con transaction_id único (session_id de Stripe) y guard anti-refresco
      const sessionId = params.get('session_id') || '';
      const snap = readCheckoutSnapshot();
      const matchingSnap = snap && snap.type === type ? snap : null;
      if (type === 'subscription') {
        if (matchingSnap) firePurchaseOnce(sessionId, type, matchingSnap.items, matchingSnap.value);
      } else {
        // Pedido del carrito: se vacía el carrito guardado y se lee el resumen real de Stripe.
        setCart([]);
        fetch(`/api/checkout-summary?session_id=${encodeURIComponent(sessionId)}`)
          .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
          .then((summary: OrderSummary) => {
            setOrderSummary(summary);
            // OXXO sin pagar todavía no es una venta: no se manda purchase (ver docs/TRACKING.md).
            if (matchingSnap && summary.paymentStatus !== 'unpaid') {
              firePurchaseOnce(sessionId, type, matchingSnap.items, (summary.amountSubtotal - summary.amountDiscount) / 100);
            }
          })
          .catch(() => {
            setOrderSummary(false);
            if (matchingSnap) firePurchaseOnce(sessionId, type, matchingSnap.items, matchingSnap.value);
          });
      }
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // ── Client-side routing (pathname) ─────────────────────────────
  const [route, setRoute] = useState<string>(() => window.location.pathname);
  const productRouteMatch = route.match(/^\/sopas\/(.+?)\/?$/);
  const productSlugFromRoute = productRouteMatch ? decodeURIComponent(productRouteMatch[1]) : null;
  const isProductRoute = !!productSlugFromRoute;
  const cleanRoute = route.replace(/\/+$/, '');
  const isSoupcripcionesRoute = cleanRoute === SOUPSCRIPTION_ROUTE;
  const isGiftRoute = cleanRoute === GIFT_ROUTE;
  const isGiftActivationRoute = cleanRoute === GIFT_ACTIVATION_ROUTE;
  const isPrivacyRoute = cleanRoute === PRIVACY_ROUTE;
  const isShopRoute = route.replace(/\/+$/, '') === SHOP_ROUTE;
  const routeProduct = productSlugFromRoute
    ? (displayProducts.find((p: any) => p.slug === productSlugFromRoute) ?? null)
    : null;

  const navigate = (path: string) => {
    window.history.pushState({}, '', path);
    setRoute(path);
  };

  // Back/forward del navegador: sincroniza UI con la ruta
  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      setRoute(path);
      if (!path.startsWith('/sopas/')) {
        setSelectedProduct(null);
        viewedProductId.current = null;
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // URLs viejas de la tienda: /sopas y /#shop -> /tienda (Vercel ya redirige /sopas; esto cubre el resto)
  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path === '/sopas' || (path === '' && window.location.hash === '#shop')) {
      window.history.replaceState({}, '', SHOP_ROUTE + window.location.search);
      setRoute(SHOP_ROUTE);
    }
  }, []);

  // Título de /tienda (el HTML del build ya lo trae; esto cubre la navegación dentro de la web)
  useEffect(() => {
    if (!isShopRoute) return;
    const old = document.title;
    document.title = shopMeta(lang).title;
    return () => { document.title = old; };
  }, [isShopRoute, lang]);

  // URLs legacy ?product=slug -> /sopas/slug
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('product');
    if (!slug) return;
    const target = `/sopas/${encodeURIComponent(slug)}`;
    window.history.replaceState({}, '', target);
    setRoute(target);
  }, []);

  // /sopas/:slug -> abre la ficha de producto correspondiente
  useEffect(() => {
    if (!productSlugFromRoute) return;
    const product = displayProducts.find((p: any) => p.slug === productSlugFromRoute);
    if (product) {
      if (product._id !== viewedProductId.current) {
        // Ref y no estado: el efecto vuelve a correr al terminar la carga y no debe repetir view_item.
        viewedProductId.current = product._id;
        setSelectedProduct(product);
        pushEcommerce('view_item', [productToItem(product)]);
      }
    } else {
      setSelectedProduct(null);
    }
  }, [productSlugFromRoute, displayProducts]);

  useEffect(() => {
    if (routeProduct || homeScrollY.current === null) return;
    const y = homeScrollY.current;
    homeScrollY.current = null;
    requestAnimationFrame(() => window.scrollTo(0, y));
  }, [routeProduct]);

  // Título de las páginas del club (el HTML del build ya lo trae; esto cubre la navegación dentro de la web)
  useEffect(() => {
    const meta = isSoupcripcionesRoute ? soupscriptionMeta(lang) : isGiftRoute ? giftMeta(lang) : isGiftActivationRoute ? giftMeta(lang)
      : isPrivacyRoute ? { title: lang === 'es' ? 'Aviso de privacidad · Ondo' : 'Privacy notice · Ondo' } : null;
    if (!meta) return;
    const old = document.title;
    document.title = meta.title;
    return () => { document.title = old; };
  }, [isSoupcripcionesRoute, isGiftRoute, isGiftActivationRoute, isPrivacyRoute, lang]);

  // Al llegar con un ancla (/#preguntas), baja a esa sección.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  }, []);

  const getSetting = (key: string, defaultVal: any = null) => {
    return settings?.[key] ?? defaultVal;
  };

  const getSettingText = (key: string, defaultVal: any = null): string => {
    return resolveText(getSetting(key, defaultVal));
  };

  const content = t[lang];

  // Helper: resolve title/description fields that may be translationRecord or plain string
  const resolveText = (field: any): string => {
    if (!field) return '';
    if (typeof field === 'string') return field;
    const val = field[lang] || field.es || field.en;
    if (typeof val === 'string') return val;
    return '';
  };

  const products = displayProducts;

  // Helper: ruta de imagen (texto, ej. /images/cms/foto.webp) o '' si no hay
  const resolveImage = (img: any): string => (typeof img === 'string' ? img : '');

  // Enlaces internos de cabecera, home y footer: '/tienda', '/soupscripciones' o una sección de la home ('/#preguntas').
  const goTo = (href: string) => {
    const [path, hash] = href.split('#');
    const target = path || '/';
    if (hash) {
      if (route !== '/' || target !== '/') navigate(`/#${hash}`);
      else window.history.replaceState({}, '', `/#${hash}`);
      requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' }));
      return;
    }
    if (target !== route) navigate(target);
    window.scrollTo(0, 0);
  };

  // Todos los botones de soupscripción (tienda, ficha, home) llevan a su página.
  const openFunnel = () => goTo(SOUPSCRIPTION_ROUTE);

  // Abrir ficha de producto con URL propia (/sopas/:slug)
  // Toque en una tarjeta de la tienda: select_item (con su posición) y luego la ficha.
  const selectProduct = (product: any, index: number, list = 'tienda') => {
    pushEcommerce('select_item', [{ ...productToItem(product), index, item_list_id: list, item_list_name: list }], {
      item_list_id: list, item_list_name: list,
    });
    openProduct(product);
  };

  const openProduct = (product: any) => {
    if (!product?.slug) return;
    if (!isProductRoute) homeScrollY.current = window.scrollY;
    cameFromSite.current = true;
    navigate(`/sopas/${encodeURIComponent(product.slug)}`);
  };

  // Flecha de la ficha: atrás en el historial si vinimos de la web; si se entró directo, a la tienda.
  const closeProductPage = () => {
    if (cameFromSite.current) { window.history.back(); return; }
    homeScrollY.current = null;
    navigate(SHOP_ROUTE);
    window.scrollTo(0, 0);
  };

  const doAddToCart = (product: any, location: AddLocation, quantity = 1) => {
    setCart(prev => {
      const exists = prev.find(item => item.product._id === product._id);
      if (exists) {
        return prev.map(item => item.product._id === product._id ? { ...item, quantity: item.quantity + quantity } : item);
      }
      return [...prev, { product, quantity }];
    });
    pushEcommerce('add_to_cart', [productToItem(product, quantity)], { add_location: location });
    setToastStamp(Date.now());
  };

  const addToCart = (product: any, location: AddLocation, quantity = 1) => {
    // Check purchase type mixing
    const cartType = cart.length > 0 ? (cart[0].product as any).purchaseType : null;
    const productType = (product as any).purchaseType || purchaseMode;
    if (cartType && cartType !== productType) {
      setMixPendingProduct({ product, location, quantity });
      setShowMixWarning(true);
      return;
    }
    doAddToCart(product, location, quantity);
  };

  const updateQuantity = (productId: string, delta: number) => {
    // Bajar a 0 (desde la tienda o el carrito) quita la sopa del carrito.
    setCart(prev => prev
      .map(item => item.product._id === productId ? { ...item, quantity: item.quantity + delta } : item)
      .filter(item => item.quantity > 0));
  };

  
  const cartItemCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const openCart = () => {
    setIsCartOpen(true);
    if (cart.length > 0) pushEcommerce('view_cart', cart.map((item: any) => productToItem(item.product, item.quantity)));
  };

  // Precios, descuento y envío del carrito: siempre desde el motor (src/commerce/priceCart.ts),
  // el mismo que usa el servidor al crear el pago. Aquí no se hacen cuentas de dinero.
  const pricing = priceCart(cart);
  // % que recibe el producto con el carrito actual (0 = sin descuento). Solo la bienvenida es un %.
  const productDiscountPct = (product: any) => discountPercentFor(product, pricing);
  const productUnitPrice = (product: any) => applyPercent(toCents(product.price), productDiscountPct(product));
  // Precio de tarjeta y ficha: con el % del carrito actual si aplica (tachado el de lista).
  const shopPriceOf = (product: any) => {
    const pct = productDiscountPct(product);
    return pct
      ? { now: formatMXN(productUnitPrice(product)), before: formatMXN(toCents(product.price)), percent: pct }
      : { now: formatMXN(toCents(product.price)) };
  };
  // Aviso "te falta poco": sobre la rejilla y en el aviso que sale al agregar.
  const nudgeText = nudgeMessage(cartNudge(pricing), lang);
  const handleCartCheckout = async ({ slot, postal, deliveryDate }: CheckoutRequest): Promise<CheckoutResult> => {
    const genericError = lang === 'es' ? 'No pudimos abrir el pago. Inténtalo de nuevo.' : "We couldn't open checkout. Please try again.";
    // begin_checkout + snapshot (value con descuento aplicado, sin envío)
    const cartGA4Items = cart.map((item: { product: any; quantity: number }) => productToItem(item.product, item.quantity));
    const cartValue = (pricing.subtotal - pricing.discountAmount) / 100;
    pushEcommerce('begin_checkout', cartGA4Items, { value: Number(cartValue.toFixed(2)) });
    saveCheckoutSnapshot('payment', cartGA4Items, cartValue);
    try {
      const res = await fetch('/api/create-cart-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: window.location.origin,
          items: cart.map(item => ({ id: item.product._id, quantity: item.quantity })),
          deliverySlot: slot,
          deliveryPostal: postal,
          deliveryDate,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.deliveryDate) return { deliveryDate: data.deliveryDate };
      if (data.url) {
        window.location.href = data.url;
        return {};
      }
      return { error: data.error || genericError };
    } catch (err) {
      console.error('Cart checkout error:', err);
      return { error: genericError };
    }
  };

  // Home y cabecera: próxima entrega (se recalcula sola) y textos con sus datos de settings.json.
  const nextDeliveryIso = useNextDelivery();
  const copyTokens = homeTokens(nextDeliveryIso, lang, settings);
  const homeText = (key: string) => fillTokens(getSettingText(key, ''), copyTokens);
  const es = lang === 'es';
  const navLinks = [
    { href: SHOP_ROUTE, label: es ? 'Tienda' : 'Shop' },
    { href: SOUPSCRIPTION_ROUTE, label: es ? 'Soupscripción' : 'Soupscription' },
    { href: GIFT_ROUTE, label: es ? 'Regala sopa' : 'Give soup' },
    { href: '/#preguntas', label: es ? 'Preguntas' : 'FAQ' },
  ];
  const footerLinks = [
    { href: SOUPSCRIPTION_ROUTE, label: es ? 'Soupscripción' : 'Soupscription' },
    { href: GIFT_ROUTE, label: es ? 'Regala sopa' : 'Give soup' },
    { href: '/#faq-zonas', label: es ? 'Envíos y zonas' : 'Delivery areas' },
    { href: '/#preguntas', label: es ? 'Preguntas' : 'FAQ' },
    { href: PRIVACY_ROUTE, label: es ? 'Aviso de privacidad' : 'Privacy notice' },
  ];
  // Páginas del club: su propia barra de anuncio y un botón que baja al armador.
  const clubT = makeT(lang);
  const scrollTo = (id: string) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  const clubBar = isSoupcripcionesRoute ? <Rich text={clubT(CLUB.soupscription.bar)} />
    : isGiftRoute ? <Rich text={clubT(CLUB.gift.bar)} /> : undefined;
  const headerCta = isSoupcripcionesRoute ? { label: clubT(CLUB.soupscription.headerCta), href: `#${BUILDER_ID}`, onClick: scrollTo(BUILDER_ID) }
    : isGiftRoute ? { label: clubT(CLUB.gift.headerCta), href: `#${GIFT_BUILDER_ID}`, onClick: scrollTo(GIFT_BUILDER_ID) } : undefined;
  const activeLink = isSoupcripcionesRoute ? SOUPSCRIPTION_ROUTE : isGiftRoute || isGiftActivationRoute ? GIFT_ROUTE : isShopRoute ? SHOP_ROUTE : undefined;
  const quantityOf = (id: string) => cart.find(item => item.product._id === id)?.quantity || 0;

  return (
    <div className="min-h-screen bg-ondo-beige text-ondo-black font-body">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-brand-card focus:px-4 focus:py-2 focus:rounded-lg">
        {es ? 'Saltar al contenido' : 'Skip to content'}
      </a>
      <AnnouncementBar deliveryIso={nextDeliveryIso} lang={lang}>{clubBar}</AnnouncementBar>
      <SiteHeader lang={lang} setLang={setLang} links={navLinks} cartCount={cartItemCount} onOpenCart={openCart} onNavigate={goTo}
        active={activeLink} cta={headerCta} />

      {/* Carrito: src/components/CartDrawer.tsx */}
      {cartMounted && (
      <Suspense fallback={null}>
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onBrowse={() => { setIsCartOpen(false); goTo(SHOP_ROUTE); }}
        cart={cart}
        pricing={pricing}
        lang={lang}
        resolveText={resolveText}
        resolveImage={resolveImage}
        onChangeQuantity={updateQuantity}
        products={products}
        onAddProduct={(product: any) => addToCart(product, 'carrito')}
        onCheckout={handleCartCheckout}
      />
      </Suspense>
      )}

      {/* Barra del carrito (móvil) y aviso al agregar: src/components/shop/CartBar.tsx */}
      {!isCartOpen && <StickyCartBar pricing={pricing} lang={lang} onOpenCart={openCart} />}
      <AddedToast
        stamp={isCartOpen ? 0 : toastStamp}
        lang={lang}
        raised={pricing.itemCount > 0}
        message={nudgeText}
        onOpenCart={() => { setToastStamp(0); openCart(); }}
        onDone={() => setToastStamp(0)}
      />

      {routeProduct ? (
        <Suspense fallback={<div className="min-h-screen" />}>
        <ProductPage
          product={routeProduct}
          products={products}
          lang={lang}
          resolveText={resolveText}
          heatingText={getSettingText('productHeating', { es: '[CÓMO CALENTARLA]', en: '[HOW TO HEAT IT]' })}
          storageText={getSettingText('productStorage', { es: '[CONSERVACIÓN]', en: '[STORAGE]' })}
          priceOf={shopPriceOf}
          unitCents={productUnitPrice}
          onAdd={addToCart}
          onBack={closeProductPage}
          onOpenFunnel={openFunnel}
          onSelect={(product: any, index: number) => selectProduct(product, index, 'completa_tu_caja')}
        />
        </Suspense>
      ) : (
      <>
      {isSoupcripcionesRoute ? (
        <SoupscriptionPage lang={lang} onNavigate={goTo} giftRoute={GIFT_ROUTE} activationRoute={GIFT_ACTIVATION_ROUTE}
          products={products} resolveText={resolveText} />
      ) : isGiftRoute ? (
        <GiftPage lang={lang} onNavigate={goTo} subscriptionRoute={SOUPSCRIPTION_ROUTE} activationRoute={GIFT_ACTIVATION_ROUTE} />
      ) : isGiftActivationRoute ? (
        <GiftActivationPage lang={lang} products={products} resolveText={resolveText} />
      ) : isPrivacyRoute ? (
        <Suspense fallback={<div className="min-h-screen" />}><PrivacyPage lang={lang} /></Suspense>
      ) : isShopRoute ? (
        <main id="contenido">
          {/* Tienda completa: src/components/shop/ */}
          <ShopSection
            products={products}
            filters={shopFilters}
            lang={lang}
            resolveText={resolveText}
            title={getSettingText('shopTitle', { es: 'El menú', en: 'The menu' })}
            headingLevel={1}
            gift={{ title: homeText('homeWay3Title'), text: homeText('homeWay3Desc'), cta: homeText('homeWay3Link'), href: GIFT_ROUTE, image: 'club-regalo', alt: '' }}
            onNavigate={goTo}
            boxBadge={getSettingText('boxBadge', '')}
            nudgeText={nudgeText}
            priceOf={shopPriceOf}
            quantityOf={quantityOf}
            onAdd={(product: any) => addToCart(product, 'grid')}
            onRemove={(product: any) => updateQuantity(product._id, -1)}
            onOpen={selectProduct}
            onOpenFunnel={openFunnel}
          >
            {/* Soup-scripción bajo la rejilla (se replantea en la fase 5) */}
            <div className="mt-12 pt-8 border-t border-brand-ink/15 flex flex-col md:flex-row items-center justify-between gap-4">
              <p className="font-body text-[17px] text-brand-ink text-center md:text-left">
                {homeText('shopClubText')}
              </p>
              <a
                href={SOUPSCRIPTION_ROUTE}
                onClick={(e) => { e.preventDefault(); goTo(SOUPSCRIPTION_ROUTE); }}
                className="shrink-0 min-h-[48px] px-6 inline-flex items-center rounded-xl border-2 border-brand-ink text-brand-ink font-title font-bold text-[17px]"
              >
                {es ? 'Conocer planes' : 'See the plans'}
              </a>
            </div>
          </ShopSection>
        </main>
      ) : (
        <HomePage
          lang={lang}
          text={homeText}
          tokens={copyTokens}
          onNavigate={goTo}
          onOpenFunnel={openFunnel}
          products={products}
          filters={shopFilters}
          resolveText={resolveText}
          boxBadge={getSettingText('boxBadge', '')}
          nudgeText={nudgeText}
          priceOf={shopPriceOf}
          quantityOf={quantityOf}
          onAdd={(product: any) => addToCart(product, 'grid')}
          onRemove={(product: any) => updateQuantity(product._id, -1)}
          onOpen={selectProduct}
          faq={faqContent.preguntas as FaqItem[]}
          testimonials={testimonialsContent as Testimonials}
        />
      )}
      </>
      )}

      <SiteFooter
        lang={lang}
        tagline={homeText('footerTagline')}
        links={footerLinks}
        instagramUrl={getSetting('instagramUrl', '')}
        email={getSetting('contactEmail', '')}
        onNavigate={goTo}
        raised={!isCartOpen && pricing.itemCount > 0}
      />

      {/* ── MODAL: Cart Mix Warning ── */}
      {showMixWarning && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-ondo-white shadow-2xl max-w-sm w-full p-8 relative text-center">
            <AlertTriangle className="w-12 h-12 text-ondo-orange mx-auto mb-4" />
            <h2 className="font-title font-bold text-xl uppercase text-ondo-black mb-3">
              {lang === 'es' ? 'No se puede mezclar' : 'Cannot mix types'}
            </h2>
            <p className="font-body text-gray-500 text-sm mb-6 leading-relaxed">
              {lang === 'es'
                ? 'No puedes combinar productos de suscripción con compras únicas en el mismo pedido. ¿Quieres vaciar el carrito y añadir este producto?'
                : 'You cannot combine subscription and single-purchase products in the same order. Would you like to clear the cart and add this product?'}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setCart([]);
                  if (mixPendingProduct) {
                    doAddToCart(mixPendingProduct.product, mixPendingProduct.location, mixPendingProduct.quantity);
                    setShowMixWarning(false);
                  }
                  setMixPendingProduct(null);
                }}
                className="flex-1 bg-ondo-orange text-white font-title font-bold uppercase tracking-wide py-3 text-xs"
              >
                {lang === 'es' ? 'Vaciar y añadir' : 'Clear & add'}
              </button>
              <button
                onClick={() => { setShowMixWarning(false); setMixPendingProduct(null); }}
                className="flex-1 border border-gray-200 text-gray-500 font-title font-bold uppercase tracking-wide py-3 text-xs hover:border-ondo-black transition-colors"
              >
                {lang === 'es' ? 'Cancelar' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 404: producto no encontrado ── */}
      {isProductRoute && !routeProduct && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-ondo-beige p-4">
          <div className="text-center max-w-md">
            <h2 className="font-title font-black text-[56px] uppercase text-ondo-green mb-4 leading-none">404</h2>
            <p className="font-body text-ondo-green/70 text-[15px] font-bold mb-8">
              {lang === 'es' ? 'No encontramos esa sopa. Puede que ya no esté disponible.' : 'We could not find that soup. It may no longer be available.'}
            </p>
            <button
              onClick={() => navigate(SHOP_ROUTE)}
              className="border-[3px] border-ondo-green text-ondo-green hover:bg-ondo-green hover:text-white font-title font-bold uppercase tracking-widest py-3 px-8 transition-colors text-[13px]"
            >
              {lang === 'es' ? 'VOLVER A LA TIENDA' : 'BACK TO SHOP'}
            </button>
          </div>
        </div>
      )}

      {/* WhatsApp flotante (móvil): no en la ficha, que tiene su propia barra; se oculta mientras sale el aviso "Agregada" */}
      {!routeProduct && !isCartOpen && !toastStamp && <WhatsAppFloat lang={lang} raised={pricing.itemCount > 0} />}

      {/* Pop-up de bienvenida (10% con código personal por correo): src/components/WelcomePopup.tsx */}
      <Suspense fallback={null}>
        <WelcomePopup
          lang={lang}
          blocked={isCartOpen || showPaymentSuccess || showMixWarning || isGiftActivationRoute || isPrivacyRoute || (isProductRoute && !routeProduct)}
          raised={pricing.itemCount > 0}
          hidePill={!!routeProduct || !!toastStamp}
          privacyHref={PRIVACY_ROUTE}
          shopHref={SHOP_ROUTE}
          onNavigate={goTo}
        />
      </Suspense>

      {/* ── PAYMENT SUCCESS POPUP ─────────────────────────────────── */}
      {showPaymentSuccess && paymentSuccessType === 'payment' && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <Suspense fallback={null}><OrderSuccess summary={orderSummary} lang={lang} onClose={() => setShowPaymentSuccess(false)} /></Suspense>
        </div>
      )}
      {showPaymentSuccess && paymentSuccessType === 'subscription' && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div
            className="bg-ondo-white shadow-2xl w-full max-w-md flex flex-col relative"
            onClick={e => e.stopPropagation()}
          >
            <button
              onClick={() => setShowPaymentSuccess(false)}
              className="absolute top-4 right-4 z-10 p-2 hover:opacity-60 transition-opacity"
            >
              <X className="w-5 h-5 text-ondo-green" />
            </button>

            <div className="bg-ondo-green p-8 flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-white/20 flex items-center justify-center mb-5">
                <CheckCircle className="w-9 h-9 text-white" />
              </div>
              <h2 className="font-title font-black text-[32px] uppercase leading-tight text-white tracking-tight mb-2">
                {lang === 'es' ? '¡Pago completado!' : 'Payment complete!'}
              </h2>
              <p className="font-body text-white/80 text-[14px] uppercase tracking-widest">
                {paymentSuccessType === 'subscription'
                  ? (lang === 'es' ? 'Suscripción activada' : 'Subscription activated')
                  : (lang === 'es' ? 'Pedido confirmado' : 'Order confirmed')}
              </p>
            </div>

            <div className="p-8 flex flex-col gap-5">
              <div className="flex gap-4 items-start">
                <Mail className="w-5 h-5 text-ondo-green shrink-0 mt-0.5" />
                <p className="font-body text-ondo-green text-[15px] leading-relaxed">
                  {lang === 'es'
                    ? 'Deberías haber recibido un correo de confirmación de Stripe con el resumen de tu pedido.'
                    : 'You should have received a confirmation email from Stripe with your order summary.'}
                </p>
              </div>

              <div className="border-t border-ondo-green/10 pt-5">
                <p className="font-body text-gray-500 text-[13px] leading-relaxed">
                  {lang === 'es'
                    ? '¿No has recibido el correo? Revisa tu carpeta de spam o contáctanos directamente:'
                    : "Didn't receive the email? Check your spam folder or contact us directly:"}
                </p>
                <a
                  href={`mailto:${getSetting('contactEmail', 'ondocdmx@gmail.com')}`}
                  className="inline-flex items-center gap-2 mt-3 font-title font-bold text-[13px] uppercase tracking-widest text-ondo-green hover:text-ondo-orange transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  {getSetting('contactEmail', 'ondocdmx@gmail.com')}
                </a>
              </div>

              <button
                onClick={() => setShowPaymentSuccess(false)}
                className="mt-2 border-[3px] border-ondo-green text-ondo-green hover:bg-ondo-green hover:text-white font-title font-bold uppercase tracking-widest py-3 px-8 transition-colors text-[13px] self-center"
              >
                {lang === 'es' ? 'Cerrar' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
