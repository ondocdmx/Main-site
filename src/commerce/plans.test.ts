import { describe, expect, it } from 'vitest';
import { findPlan, giftDeliveryDates, minGiftTotal, minPerSoup, minSoupsFreeShipping, priceGift, pricePlan, upgradeNudge } from './plans.js';
import { upcomingDeliveryDates } from './delivery.js';

const mx = (iso: string) => new Date(`${iso}-06:00`);
const plan = (f: 'mensual' | 'quincenal', s: number) => findPlan(f, s)!;

describe('soupscripción: cobro cada 4 semanas (brief del 10 dic 2026)', () => {
  it.each([
    ['mensual', 4, 12000, 53000, 53000],
    ['mensual', 6, 11800, 70800, 70800],
    ['mensual', 8, 11500, 92000, 92000],
    ['quincenal', 4, 11500, 51000, 102000],
    ['quincenal', 6, 11200, 67200, 134400],
    ['quincenal', 8, 11000, 88000, 176000],
  ] as const)('%s %i: por sopa, por entrega y por cobro', (f, s, perSoup, perDelivery, perCycle) => {
    const p = pricePlan(plan(f, s));
    expect(p.perSoup).toBe(perSoup);
    expect(p.perDelivery).toBe(perDelivery);
    expect(p.perCycle).toBe(perCycle);
  });

  it('solo los planes de 4 sopas pagan envío', () => {
    expect(pricePlan(plan('mensual', 4)).shippingPerDelivery).toBe(5000);
    expect(pricePlan(plan('quincenal', 6)).shippingPerDelivery).toBe(0);
    expect(minSoupsFreeShipping()).toBe(6);
  });

  it('desde $110 por sopa', () => {
    expect(minPerSoup()).toBe(11000);
  });

  it('aviso de 4 a 6 sopas: $178 más por entrega (mensual), $162 (quincenal)', () => {
    expect(upgradeNudge(plan('mensual', 4))).toMatchObject({ extraPerDelivery: 17800, extraSoups: 2 });
    expect(upgradeNudge(plan('quincenal', 4))).toMatchObject({ extraPerDelivery: 16200, extraSoups: 2 });
    expect(upgradeNudge(plan('mensual', 6))).toBeNull();
  });
});

describe('regalos: los 12 precios del brief', () => {
  it.each([
    ['mensual', 4, [53000, 106000, 159000], [1, 2, 3]],
    ['mensual', 6, [70800, 141600, 212400], [1, 2, 3]],
    ['quincenal', 4, [102000, 204000, 306000], [2, 4, 6]],
    ['quincenal', 6, [134400, 268800, 403200], [2, 4, 6]],
  ] as const)('%s %i sopas', (f, s, totals, deliveries) => {
    [1, 2, 3].forEach((months, i) => {
      const g = priceGift(f, s, months);
      expect(g.total).toBe(totals[i]);
      expect(g.deliveries).toBe(deliveries[i]);
      expect(g.totalSoups).toBe(s * deliveries[i]);
    });
  });

  it('desde $530', () => {
    expect(minGiftTotal()).toBe(53000);
  });

  it('quincenal 6 × 3 meses: 6 entregas, 2 semanas entre cada una', () => {
    expect(giftDeliveryDates('2026-12-28', 'quincenal', 6)).toEqual([
      '2026-12-28', '2027-01-11', '2027-01-25', '2027-02-08', '2027-02-22', '2027-03-08',
    ]);
    expect(giftDeliveryDates('2026-12-28', 'mensual', 3)).toEqual(['2026-12-28', '2027-01-25', '2027-02-22']);
  });

  it('primera entrega: los próximos 5 lunes desde el corte', () => {
    expect(upcomingDeliveryDates(5, mx('2026-12-10T12:00'))).toEqual([
      '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11',
    ]);
    // Pasado el corte del domingo, el primer lunes ya es el de la semana siguiente.
    expect(upcomingDeliveryDates(2, mx('2026-12-14T00:30'))).toEqual(['2026-12-21', '2026-12-28']);
  });
});
