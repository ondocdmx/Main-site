import { describe, expect, it } from 'vitest';
import { addMonthsIso, findPlan, giftDeliveryDates, minGiftTotal, minPerSoup, minSoupsFreeShipping, priceGift, pricePlan, upgradeNudge } from './plans.js';
import { upcomingDeliveryDates } from './delivery.js';
import { COMMERCE } from './config.js';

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

  it('quincenal 6 × 3 meses: 2 entregas por mes (la segunda 2 semanas después), en días de entrega', () => {
    // 4 feb y 4 mar son jueves: pasan al viernes; 18 feb y 18 mar también.
    expect(giftDeliveryDates('2027-01-04', 'quincenal', 6)).toEqual([
      '2027-01-04', '2027-01-18', '2027-02-05', '2027-02-19', '2027-03-05', '2027-03-19',
    ]);
    expect(giftDeliveryDates('2027-01-04', 'mensual', 3)).toEqual(['2027-01-04', '2027-02-05', '2027-03-05']);
  });

  it('desde el martes 29 de dic (día extra): la siguiente pasa al miércoles', () => {
    expect(giftDeliveryDates('2026-12-29', 'quincenal', 2)).toEqual(['2026-12-29', '2027-01-13']);
  });

  it('mismo día del mes; el 31 pasa al último día del mes', () => {
    expect(addMonthsIso('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsIso('2027-12-15', 1)).toBe('2028-01-15');
  });

  it('primera entrega: los próximos días de entrega desde el corte (calendario solo de lunes)', () => {
    const mondays = { ...COMMERCE, deliveryDays: ['monday'], deliveryClosedDates: [], deliveryExtraDates: [] };
    expect(upcomingDeliveryDates(5, mx('2026-12-10T12:00'), mondays)).toEqual([
      '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11',
    ]);
    // Pasado el corte del domingo, el primer lunes ya es el de la semana siguiente.
    expect(upcomingDeliveryDates(2, mx('2026-12-14T00:30'), mondays)).toEqual(['2026-12-21', '2026-12-28']);
  });
});
