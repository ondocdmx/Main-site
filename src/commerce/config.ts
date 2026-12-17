// Reglas de negocio del carrito, leídas de los JSON de src/content/ (no hay otro archivo de config).
// Importes en centavos MXN. Lo usan la web (App.tsx) y el servidor (api/create-cart-checkout.ts).
import settings from '../content/settings.json' with { type: 'json' };
import deliveryZones from '../content/deliveryZones.json' with { type: 'json' };
import products from '../content/products.json' with { type: 'json' };

export interface DeliverySlot {
  id: string;
  start: string;
  end: string;
  label: string;
}

export interface CommerceConfig {
  shippingFee: number;
  freeShippingMinAmount: number; // subtotal antes de descuentos
  freeShippingBoxPlusSoup: boolean; // una caja + al menos 1 sopa individual = envío gratis, aunque no llegue al mínimo
  cheapestSoupPrice: number; // sopa individual más barata a la venta (para "agrega 1 sopa más")
  freeSoupEvery: number; // "Lleva 11, paga 10": cada cuántas sopas individuales una va gratis (0 = apagado)
  welcomeCode: string;
  welcomePercent: number;
  allowedPostalCodes: string[];
  deliveryDays: string[];
  deliveryClosedDates: string[]; // días de reparto sin entregas ('AAAA-MM-DD')
  deliveryExtraDates: string[]; // días de entrega fuera de deliveryDays
  cartDeliveryChoices: number; // cuántas fechas ofrece el carrito
  // Aviso temporal arriba de la barra de anuncio (vacaciones, cambios de reparto), hasta showUntil sin incluir.
  deliveryNotice: { showUntil: string; es: string; en: string } | null;
  deliverySlots: DeliverySlot[];
  // Corte: `daysBefore` días antes de cada día de entrega, a la hora `time` (hora de `timeZone`).
  orderCutoff: { daysBefore: number; time: string; timeZone: string };
  whatsappNumber: string;
  cartPaymentMethods: string[];
  // OXXO: encenderlo solo con OXXO activo en Stripe y el webhook funcionando (docs/checkout.md).
  oxxoEnabled: boolean;
  oxxoExpiresAfterDays: number;
  reviewEmail: string;
}

export const toCents = (pesos: number): number => Math.round(pesos * 100);

export const COMMERCE: CommerceConfig = {
  shippingFee: toCents(settings.shippingPrice),
  freeShippingMinAmount: toCents(settings.freeShippingMinAmount),
  freeShippingBoxPlusSoup: (settings as any).freeShippingBoxPlusSoup === true,
  cheapestSoupPrice: Math.min(...products
    .filter(p => !(p as any).isBox && !p.soldOut && !p.onlySubscriptions)
    .map(p => toCents(p.price))),
  // "Lleva 11, paga 10" (cartFreeSoupEvery). Vacío/0 = apagado. El cupón de Stripe (en pesos)
  // lo crea el servidor (api/_lib/catalog.ts).
  freeSoupEvery: Number(settings.cartFreeSoupEvery) || 0,
  welcomeCode: settings.welcomeCode,
  welcomePercent: settings.welcomePercent,
  allowedPostalCodes: deliveryZones.allowedPostalCodes,
  deliveryDays: settings.deliveryDays,
  deliveryClosedDates: (settings as any).deliveryClosedDates || [],
  deliveryExtraDates: (settings as any).deliveryExtraDates || [],
  cartDeliveryChoices: Number((settings as any).cartDeliveryChoices) || 1,
  deliveryNotice: (settings as any).deliveryNotice || null,
  deliverySlots: settings.deliverySlots,
  orderCutoff: settings.orderCutoff,
  whatsappNumber: settings.whatsappNumber,
  cartPaymentMethods: settings.cartPaymentMethods,
  oxxoEnabled: settings.oxxoEnabled,
  oxxoExpiresAfterDays: settings.oxxoExpiresAfterDays,
  reviewEmail: settings.reviewEmail,
};
