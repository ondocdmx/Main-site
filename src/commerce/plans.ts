// Soupscripción y regalos: precios por plan, leídos de settings.json (subscriptionPlans, giftOptions).
// Puro (sin red ni estado): lo usan las páginas /soupscripciones y /regala, y lo usará el servidor
// cuando se conecte el pago. Todo en centavos MXN, como priceCart().
import settings from '../content/settings.json' with { type: 'json' };
import { toCents } from './config.js';

export type Frequency = 'mensual' | 'quincenal';

export interface SubscriptionPlan {
  id: string;
  frequency: Frequency;
  soups: number; // sopas por entrega
  pricePerSoup: number; // pesos, igual para cualquier sopa
  shippingPerDelivery: number; // pesos; 0 = envío gratis
}

export interface PlanPricing {
  plan: SubscriptionPlan;
  deliveriesPerCycle: number; // entregas en cada cobro de 4 semanas
  soupsPerCycle: number;
  perSoup: number; // centavos
  shippingPerDelivery: number; // centavos
  perDelivery: number; // sopas + envío de una entrega
  perCycle: number; // lo que se cobra cada 4 semanas
}

export const PLANS: SubscriptionPlan[] = (settings as any).subscriptionPlans;
export const CYCLE_WEEKS: number = (settings as any).subscriptionCycleWeeks;

// Mensual = 1 entrega cada 4 semanas; quincenal = 1 cada 2 semanas (2 por cobro).
export const deliveriesPerCycle = (frequency: Frequency) => (frequency === 'quincenal' ? 2 : 1);

export function findPlan(frequency: Frequency, soups: number, plans: SubscriptionPlan[] = PLANS): SubscriptionPlan | undefined {
  return plans.find(p => p.frequency === frequency && p.soups === soups);
}

export function pricePlan(plan: SubscriptionPlan): PlanPricing {
  const deliveries = deliveriesPerCycle(plan.frequency);
  const perSoup = toCents(plan.pricePerSoup);
  const shipping = toCents(plan.shippingPerDelivery);
  const perDelivery = perSoup * plan.soups + shipping;
  return {
    plan,
    deliveriesPerCycle: deliveries,
    soupsPerCycle: plan.soups * deliveries,
    perSoup,
    shippingPerDelivery: shipping,
    perDelivery,
    perCycle: perDelivery * deliveries,
  };
}

// Precio por sopa más bajo de todos los planes ("Desde $110 por sopa").
export function minPerSoup(plans: SubscriptionPlan[] = PLANS): number {
  return plans.length ? Math.min(...plans.map(p => toCents(p.pricePerSoup))) : 0;
}

// Menos sopas por entrega que reciben envío gratis ("Envío gratis desde 6 sopas por entrega").
export function minSoupsFreeShipping(plans: SubscriptionPlan[] = PLANS): number {
  const free = plans.filter(p => p.shippingPerDelivery === 0).map(p => p.soups);
  return free.length ? Math.min(...free) : 0;
}

// Aviso del plan con envío: cuánto más cuesta por entrega subir al siguiente tamaño con envío gratis.
// Ej. mensual 4 ($530) → mensual 6 ($708): $178 más por entrega, 2 sopas más y envío gratis.
export function upgradeNudge(plan: SubscriptionPlan, plans: SubscriptionPlan[] = PLANS):
  { to: SubscriptionPlan; extraPerDelivery: number; extraSoups: number } | null {
  if (plan.shippingPerDelivery === 0) return null;
  const to = plans
    .filter(p => p.frequency === plan.frequency && p.soups > plan.soups && p.shippingPerDelivery === 0)
    .sort((a, b) => a.soups - b.soups)[0];
  if (!to) return null;
  return {
    to,
    extraPerDelivery: pricePlan(to).perDelivery - pricePlan(plan).perDelivery,
    extraSoups: to.soups - plan.soups,
  };
}

// ── Regalos ─────────────────────────────────────────────────────────
// Pago único con envío incluido. Precio = cobro de 4 semanas del plan equivalente × meses.

export interface GiftOptions {
  soups: number[];
  months: number[];
  firstDeliveryChoices: number;
  activationDays: number; // el regalo se activa dentro de estos días desde la compra (api/gift.ts)
  messageMaxLength: number;
}

export const GIFT_OPTIONS: GiftOptions = (settings as any).giftOptions;

export interface GiftPricing {
  plan: SubscriptionPlan;
  months: number;
  deliveries: number;
  totalSoups: number;
  total: number; // centavos, pago único
}

export function priceGift(frequency: Frequency, soups: number, months: number, plans: SubscriptionPlan[] = PLANS): GiftPricing {
  const plan = findPlan(frequency, soups, plans);
  if (!plan) throw new Error(`No hay plan ${frequency} de ${soups} sopas`);
  if (!Number.isInteger(months) || months < 1) throw new Error(`Duración inválida: ${months}`);
  const priced = pricePlan(plan);
  const deliveries = priced.deliveriesPerCycle * months;
  return { plan, months, deliveries, totalSoups: plan.soups * deliveries, total: priced.perCycle * months };
}

// Regalo más barato ("Regala sopa desde $530").
export function minGiftTotal(options: GiftOptions = GIFT_OPTIONS, plans: SubscriptionPlan[] = PLANS): number {
  const totals: number[] = [];
  for (const frequency of ['mensual', 'quincenal'] as const) {
    for (const soups of options.soups) {
      if (findPlan(frequency, soups, plans)) totals.push(priceGift(frequency, soups, Math.min(...options.months), plans).total);
    }
  }
  return totals.length ? Math.min(...totals) : 0;
}

// Fechas de las entregas del regalo a partir de la primera (AAAA-MM-DD): cada 2 o 4 semanas.
export function giftDeliveryDates(firstIso: string, frequency: Frequency, deliveries: number): string[] {
  const stepDays = frequency === 'quincenal' ? 14 : CYCLE_WEEKS * 7;
  const start = new Date(`${firstIso}T00:00:00Z`).getTime();
  return Array.from({ length: deliveries }, (_, i) => new Date(start + i * stepDays * 86_400_000).toISOString().slice(0, 10));
}
