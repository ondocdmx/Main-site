import { describe, expect, it } from 'vitest';
import { cartNudge, priceCart, type CartItem, type PricedProduct } from './priceCart.js';
import { COMMERCE } from './config.js';

const veg: PricedProduct = { _id: 'veg', price: 125 };
const meat: PricedProduct = { _id: 'meat', price: 150 };
const box: PricedProduct = { _id: 'box', price: 600, isBox: true };
const soups = (n: number, product = veg): CartItem => ({ product, quantity: n });
const boxes = (n = 1): CartItem => ({ product: box, quantity: n });

describe('config (settings.json)', () => {
  it('tiene las reglas acordadas', () => {
    expect(COMMERCE.shippingFee).toBe(5000);
    expect(COMMERCE.freeShippingMinAmount).toBe(72500);
    expect(COMMERCE.cheapestSoupPrice).toBe(12500);
    expect(COMMERCE.freeSoupEvery).toBe(11);
    expect(COMMERCE.welcomeCode).toBe('ONDOFIRST');
    expect(COMMERCE.welcomePercent).toBe(10);
  });
});

describe('priceCart: envío gratis desde $725 (antes de descuentos)', () => {
  it('carrito vacío: todo en cero, sin envío', () => {
    expect(priceCart([])).toMatchObject({
      soupCount: 0, subtotal: 0, discountType: null, discountAmount: 0, shipping: 0, total: 0,
      freeShippingReason: null, amountToFreeShipping: 72500, freeSoups: 0, soupsToFreeSoup: 11,
    });
  });

  it('1 sopa: paga envío', () => {
    expect(priceCart([soups(1)])).toMatchObject({ subtotal: 12500, shipping: 5000, total: 17500, amountToFreeShipping: 60000, soupsToFreeSoup: 10 });
  });

  it('5 vegetarianas ($625): paga envío, faltan $100', () => {
    expect(priceCart([soups(5)])).toMatchObject({ subtotal: 62500, shipping: 5000, total: 67500, amountToFreeShipping: 10000 });
  });

  it('6 vegetarianas ($750): envío gratis', () => {
    expect(priceCart([soups(6)])).toMatchObject({ subtotal: 75000, shipping: 0, total: 75000, freeShippingReason: 'minAmount', amountToFreeShipping: 0 });
  });

  it('7 sopas: envío gratis', () => {
    expect(priceCart([soups(7)])).toMatchObject({ subtotal: 87500, discountType: null, shipping: 0, total: 87500, soupsToFreeSoup: 4 });
  });

  it('carne: 4 ($600) paga envío, 5 ($750) no', () => {
    expect(priceCart([soups(4, meat)])).toMatchObject({ shipping: 5000, amountToFreeShipping: 12500 });
    expect(priceCart([soups(5, meat)])).toMatchObject({ subtotal: 75000, shipping: 0 });
  });

  it('justo en el límite: 4 de carne + 1 vegetariana = $725 → gratis; 3 + 2 = $700 → paga', () => {
    expect(priceCart([soups(4, meat), soups(1)])).toMatchObject({ subtotal: 72500, shipping: 0, freeShippingReason: 'minAmount' });
    expect(priceCart([soups(3, meat), soups(2)])).toMatchObject({ subtotal: 70000, shipping: 5000, amountToFreeShipping: 2500 });
  });

  it('10 sopas: envío gratis, aún sin sopa de regalo', () => {
    expect(priceCart([soups(5), soups(5, meat)])).toMatchObject({ subtotal: 137500, discountType: null, discountAmount: 0, shipping: 0, total: 137500, soupsToFreeSoup: 1 });
  });

  it('11 vegetarianas: lleva 11, paga 10', () => {
    expect(priceCart([soups(11)])).toMatchObject({
      subtotal: 137500, discountType: 'freeSoup', discountPercent: 0, freeSoups: 1, discountAmount: 12500, shipping: 0, total: 125000, soupsToFreeSoup: 11,
    });
  });

  it('11 mixtas: la de regalo es la más barata, aunque vaya después en el carrito', () => {
    const r = priceCart([soups(10, meat), soups(1)]);
    expect(r).toMatchObject({ subtotal: 162500, freeSoups: 1, discountAmount: 12500, total: 150000 });
    expect(r.lines.find(l => l.productId === 'meat')).toMatchObject({ lineDiscount: 0 });
    expect(r.lines.find(l => l.productId === 'veg')).toMatchObject({ lineDiscount: 12500, lineTotal: 0 });
  });

  it('11 de carne: regala una de $150', () => {
    expect(priceCart([soups(11, meat)])).toMatchObject({ freeSoups: 1, discountAmount: 15000, total: 150000 });
  });

  it('21 sopas: 1 de regalo; 22: 2 de regalo (las 2 más baratas)', () => {
    expect(priceCart([soups(21)])).toMatchObject({ freeSoups: 1, discountAmount: 12500, soupsToFreeSoup: 1 });
    const r = priceCart([soups(20, meat), soups(1)]);
    expect(r).toMatchObject({ freeSoups: 1 });
    const r2 = priceCart([soups(21, meat), soups(1)]);
    expect(r2).toMatchObject({ freeSoups: 2, discountAmount: 27500 }); // 1 vegetariana + 1 de carne
  });

  it('caja sola ($600): paga envío, faltan $125', () => {
    expect(priceCart([boxes()])).toMatchObject({ soupCount: 0, itemCount: 1, subtotal: 60000, shipping: 5000, total: 65000, freeShippingReason: null, amountToFreeShipping: 12500 });
  });

  it('caja + 1 vegetariana ($725): envío gratis', () => {
    expect(priceCart([boxes(), soups(1)])).toMatchObject({ subtotal: 72500, shipping: 0, total: 72500 });
  });

  it('caja + 2 sopas: envío gratis', () => {
    expect(priceCart([boxes(), soups(2)])).toMatchObject({ itemCount: 3, subtotal: 85000, shipping: 0, total: 85000 });
  });

  it('caja + 9 sopas: 10 artículos, aún sin regalo', () => {
    expect(priceCart([boxes(), soups(9)])).toMatchObject({ itemCount: 10, discountType: null, discountAmount: 0, soupsToFreeSoup: 1 });
  });

  it('caja + 10 sopas: la caja cuenta como 1 → 11 artículos; la de regalo es una sopa, nunca la caja', () => {
    const r = priceCart([boxes(), soups(10)]);
    expect(r.discountType).toBe('freeSoup');
    expect(r.lines.find(l => l.productId === 'box')).toMatchObject({ lineDiscount: 0, lineTotal: 60000 });
    expect(r).toMatchObject({ subtotal: 185000, freeSoups: 1, discountAmount: 12500, shipping: 0, total: 172500 });
  });

  it('solo cajas: nunca hay regalo, aunque sean 11', () => {
    expect(priceCart([boxes(11)])).toMatchObject({ freeSoups: 0, discountType: null, discountAmount: 0 });
    expect(priceCart([boxes(11), soups(1)])).toMatchObject({ freeSoups: 1, discountAmount: 12500 });
  });
});

describe('priceCart: caja + 1 sopa = envío gratis (freeShippingBoxPlusSoup)', () => {
  const vegBox: PricedProduct = { _id: 'vegbox', price: 550, isBox: true };
  it('está encendida en settings.json', () => {
    expect(COMMERCE.freeShippingBoxPlusSoup).toBe(true);
  });
  it('caja veggie sola ($550): paga envío y falta 1 sopa, no $175', () => {
    const p = priceCart([{ product: vegBox, quantity: 1 }]);
    expect(p).toMatchObject({ shipping: 5000, freeShippingReason: null, amountToFreeShipping: 12500 });
    expect(cartNudge(p)).toEqual({ type: 'freeShipping', count: 1 });
  });
  it('caja veggie + 1 vegetariana ($675): envío gratis aunque no llegue a $725', () => {
    expect(priceCart([{ product: vegBox, quantity: 1 }, soups(1)])).toMatchObject({
      subtotal: 67500, shipping: 0, freeShippingReason: 'boxPlusSoup', amountToFreeShipping: 0,
    });
  });
  it('dos cajas sin sopa: gratis por monto, no por la regla', () => {
    expect(priceCart([{ product: vegBox, quantity: 2 }])).toMatchObject({ shipping: 0, freeShippingReason: 'minAmount' });
  });
  it('con la regla apagada, la caja veggie + 1 sopa paga envío', () => {
    const off = { ...COMMERCE, freeShippingBoxPlusSoup: false };
    expect(priceCart([{ product: vegBox, quantity: 1 }, soups(1)], {}, off)).toMatchObject({ shipping: 5000, amountToFreeShipping: 5000 });
  });
});

describe('priceCart: ONDOFIRST (10%)', () => {
  it('3 sopas: 10% a las sopas, el envío se cobra completo', () => {
    expect(priceCart([soups(3)], { welcomeCode: 'ONDOFIRST' })).toMatchObject({
      subtotal: 37500, discountType: 'welcome', discountPercent: 10, discountAmount: 3750, shipping: 5000, total: 38750,
    });
  });

  it('6 vegetarianas: el código no quita el envío gratis (se cuenta antes del descuento)', () => {
    expect(priceCart([soups(6)], { welcomeCode: 'ONDOFIRST' })).toMatchObject({ subtotal: 75000, discountAmount: 7500, shipping: 0, total: 67500 });
  });

  it('10 sopas: aún aplica el 10%', () => {
    expect(priceCart([soups(10)], { welcomeCode: 'ONDOFIRST' })).toMatchObject({ discountType: 'welcome', discountAmount: 12500, total: 112500 });
  });

  it('11 sopas: gana la sopa de regalo, no se suman', () => {
    expect(priceCart([soups(11)], { welcomeCode: 'ONDOFIRST' })).toMatchObject({ discountType: 'freeSoup', discountPercent: 0, discountAmount: 12500, total: 125000 });
  });

  it('caja sola: 10% a la caja, envío se cobra', () => {
    expect(priceCart([boxes()], { welcomeCode: 'ondofirst ' })).toMatchObject({ discountType: 'welcome', discountAmount: 6000, shipping: 5000, total: 59000 });
  });

  it('código desconocido: no hace nada', () => {
    expect(priceCart([soups(3)], { welcomeCode: 'OTRO' })).toMatchObject({ discountType: null, discountAmount: 0, total: 42500 });
  });

  it('rechaza cantidades inválidas', () => {
    expect(() => priceCart([soups(-1)])).toThrow();
    expect(() => priceCart([soups(1.5)])).toThrow();
  });
});

describe('cartNudge (aviso en la tienda: a 1 sopa del envío gratis)', () => {
  it('no avisa con el carrito vacío ni lejos del envío gratis', () => {
    expect(cartNudge(priceCart([]))).toBeNull();
    expect(cartNudge(priceCart([soups(4)]))).toBeNull(); // faltan $225
    expect(cartNudge(priceCart([soups(3, meat), soups(1)]))).toBeNull(); // faltan $150: una vegetariana no basta
  });
  it('avisa cuando cualquier sopa cierra la diferencia', () => {
    expect(cartNudge(priceCart([soups(5)]))).toEqual({ type: 'freeShipping', count: 1 }); // faltan $100
    expect(cartNudge(priceCart([soups(4, meat)]))).toEqual({ type: 'freeShipping', count: 1 }); // faltan $125
    expect(cartNudge(priceCart([boxes()]))).toEqual({ type: 'freeShipping', count: 1 }); // caja sola
  });
  it('con envío gratis: avisa de la sopa de regalo de 8 a 10 sopas', () => {
    expect(cartNudge(priceCart([soups(6)]))).toBeNull();
    expect(cartNudge(priceCart([soups(7)]))).toBeNull();
    expect(cartNudge(priceCart([soups(8)]))).toEqual({ type: 'freeSoup', count: 3 });
    expect(cartNudge(priceCart([soups(9)]))).toEqual({ type: 'freeSoup', count: 2 });
    expect(cartNudge(priceCart([soups(10)]))).toEqual({ type: 'freeSoup', count: 1 });
    expect(cartNudge(priceCart([soups(11)]))).toBeNull();
    expect(cartNudge(priceCart([soups(19)]))).toEqual({ type: 'freeSoup', count: 3 });
  });
  it('la caja cuenta como 1: caja + 8 sopas avisa de 2', () => {
    expect(cartNudge(priceCart([boxes(), soups(8)]))).toEqual({ type: 'freeSoup', count: 2 });
  });
});
