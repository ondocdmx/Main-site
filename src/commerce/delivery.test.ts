import { describe, expect, it } from 'vitest';
import { COMMERCE } from './config.js';
import { activeDeliveryNotice, deliveryLabel, deliveryOnOrAfter, deliveryWeekdays, findSlot, formatDeliveryDate, isDeliveryDay, isPostalInZone, isValidPostal, nextDeliveryDate, normalizePostal, upcomingDeliveryDates } from './delivery.js';

// Ciudad de México es UTC-6 todo el año (sin horario de verano desde 2022).
const mx = (iso: string) => new Date(`${iso}-06:00`);

// Calendario solo de lunes, sin excepciones, para probar el corte.
const MONDAYS = { ...COMMERCE, deliveryDays: ['monday'], deliveryClosedDates: [], deliveryExtraDates: [] };

describe('nextDeliveryDate (corte domingo 23:59, hora CDMX)', () => {
  it('miércoles → el lunes siguiente', () => {
    expect(nextDeliveryDate(mx('2026-10-28T10:00'), MONDAYS)).toBe('2026-11-02');
  });
  it('domingo 23:59 aún entra para el lunes', () => {
    expect(nextDeliveryDate(mx('2026-11-01T23:59'), MONDAYS)).toBe('2026-11-02');
  });
  it('lunes 00:00 → el lunes de la semana siguiente', () => {
    expect(nextDeliveryDate(mx('2026-11-02T00:00'), MONDAYS)).toBe('2026-11-09');
  });
  it('usa la hora de CDMX, no la del servidor: domingo 23:30 CDMX = lunes 05:30 UTC', () => {
    expect(nextDeliveryDate(new Date('2026-11-02T05:30:00Z'), MONDAYS)).toBe('2026-11-02');
  });
  it('con un segundo día de reparto (jueves, corte miércoles 23:59)', () => {
    const config = { ...MONDAYS, deliveryDays: ['monday', 'thursday'] };
    expect(nextDeliveryDate(mx('2026-10-28T10:00'), config)).toBe('2026-10-29');
    expect(nextDeliveryDate(mx('2026-10-29T00:00'), config)).toBe('2026-11-02');
  });
});

describe('calendario de fin de año 2026 (settings.json)', () => {
  it('sin entregas del 18 al 28 de dic; martes 29 (corte lunes 28, 23:59); luego lunes, miércoles y viernes desde el 4 de enero', () => {
    expect(nextDeliveryDate(mx('2026-12-17T10:00'))).toBe('2026-12-29');
    expect(nextDeliveryDate(mx('2026-12-28T23:59'))).toBe('2026-12-29');
    expect(nextDeliveryDate(mx('2026-12-29T00:00'))).toBe('2027-01-04');
    expect(upcomingDeliveryDates(5, mx('2026-12-17T10:00'))).toEqual(['2026-12-29', '2027-01-04', '2027-01-06', '2027-01-08', '2027-01-11']);
    expect(isDeliveryDay('2026-12-30')).toBe(false);
    expect(isDeliveryDay('2027-01-01')).toBe(false);
    expect(isDeliveryDay('2027-01-05')).toBe(false);
  });
  it('corte un día antes, 23:59: miércoles con corte el martes', () => {
    expect(nextDeliveryDate(mx('2027-01-05T23:59'))).toBe('2027-01-06');
    expect(nextDeliveryDate(mx('2027-01-06T00:00'))).toBe('2027-01-08');
  });
  it('siguiente día de entrega para calendarios (sin corte)', () => {
    expect(deliveryOnOrAfter('2027-01-12')).toBe('2027-01-13');
    expect(deliveryOnOrAfter('2026-12-24')).toBe('2026-12-29');
  });
  it('aviso de fin de año hasta el 3 de enero (hora CDMX)', () => {
    expect(activeDeliveryNotice('es', mx('2027-01-03T23:00'))).toMatch(/^Pausa de fin de año/);
    expect(activeDeliveryNotice('es', mx('2027-01-04T00:30'))).toBe('');
  });
});

describe('formato y franjas', () => {
  it('fecha en español e inglés', () => {
    expect(formatDeliveryDate('2026-11-02')).toBe('lunes 2 de noviembre');
    expect(formatDeliveryDate('2026-11-02', 'en')).toBe('Monday, November 2');
    expect(formatDeliveryDate('2026-11-02', 'es', true)).toBe('lunes 2 de nov');
  });

  it('días de reparto en texto', () => {
    expect(deliveryWeekdays()).toBe('lunes, miércoles y viernes');
    expect(deliveryWeekdays('es', { ...COMMERCE, deliveryDays: ['monday', 'thursday'] })).toBe('lunes y jueves');
    expect(deliveryWeekdays('en', { ...COMMERCE, deliveryDays: ['monday', 'thursday'] })).toBe('Monday and Thursday');
  });
  it('texto de la opción de envío en Stripe', () => {
    expect(deliveryLabel('2026-11-02', findSlot('slot_10_14')!)).toBe('Entrega lunes 2 de noviembre, 10–14 h');
  });
  it('franja desconocida', () => {
    expect(findSlot('slot_x')).toBeUndefined();
  });
});

describe('código postal', () => {
  it('solo dígitos, máximo 5', () => {
    expect(normalizePostal('06 7a00-1')).toBe('06700');
    expect(isValidPostal('0670')).toBe(false);
    expect(isValidPostal('06700')).toBe(true);
  });
  it('zona de reparto', () => {
    expect(isPostalInZone('06700')).toBe(true);
    expect(isPostalInZone('01000')).toBe(false);
    expect(isPostalInZone('0670')).toBe(false);
  });
});
