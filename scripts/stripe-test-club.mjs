#!/usr/bin/env node
// Crea en Stripe MODO TEST los Products de la soupscripción nueva, el regalo y el envío, y escribe
// sus IDs en settings.json → clubStripeProducts (subscriptionTest, giftTest, shippingTest).
//
//   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-test-club.mjs
//
// Se puede correr las veces que haga falta: busca cada uno por metadata.ondo_id y solo crea los que
// faltan. Se niega a correr con una clave live (los Products live los crea Omar en el Dashboard).
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Stripe from 'stripe';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'src/content/settings.json');

const key = process.env.STRIPE_SECRET_KEY || '';
if (!/^(sk|rk)_test_/.test(key)) {
  console.error('Usa una clave de MODO TEST (sk_test_…). Este script nunca toca el catálogo live.');
  process.exit(1);
}
const stripe = new Stripe(key, { apiVersion: '2024-06-20' });

const WANTED = [
  { field: 'subscriptionTest', ondoId: 'club_subscription', name: 'Soupscripción', description: 'Sopas congeladas cada mes o cada quincena.' },
  { field: 'giftTest', ondoId: 'club_gift', name: 'Regalo Ondo', description: 'Meses de sopa de regalo, pago único.' },
  { field: 'shippingTest', ondoId: 'club_shipping', name: 'Envío', description: 'Envío a domicilio.' },
];

const existing = new Map();
for await (const p of stripe.products.list({ limit: 100 })) {
  if (p.metadata?.ondo_id) existing.set(p.metadata.ondo_id, p.id);
}

let text = await readFile(FILE, 'utf8');
for (const w of WANTED) {
  let id = existing.get(w.ondoId);
  if (!id) {
    id = (await stripe.products.create({ name: w.name, description: w.description, metadata: { ondo_id: w.ondoId } })).id;
    console.log(`Creado ${w.name}: ${id}`);
  } else console.log(`Ya existía ${w.name}: ${id}`);
  // Cambio puntual de texto: el resto de settings.json queda igual.
  text = text.replace(new RegExp(`("${w.field}": )"[^"]*"`), `$1"${id}"`);
}
await writeFile(FILE, text);
console.log('Listo: settings.json → clubStripeProducts');
