# ONDO — Especificación de eventos de tracking (dataLayer)

Implementación completa en `src/analytics.ts`. Todos los eventos se envían a
`window.dataLayer`, consumidos por el **GTM de la agencia** (container
`GTM-TBTXDQ72` — snippet ya insertado en `index.html`).

> Ruta de prueba end-to-end y valores esperados: `docs/VERIFICACION-TRACKING.md`.

## Configuración en GTM (agencia)

- Variable de tipo **Data Layer Variable** por cada campo usado (ej. `ecommerce.transaction_id`).
- Trigger **History Change** para `page_view` (es una SPA: los cambios de vista son `pushState`).
- En GA4, marcar `purchase` y `begin_checkout` como **conversiones**.

## Eventos ecommerce estándar

| Evento | Cuándo se dispara | Parámetros |
|---|---|---|
| `select_item` | Toque en una tarjeta de la tienda (abre la ficha) | `ecommerce.items[]` con `index` (posición; la caja es 0) e `item_list_name: "tienda"` (o `"completa_tu_caja"` desde el carrusel de la ficha) |
| `view_item` | Se abre la ficha de un producto (URL `/sopas/{slug}`, desde el grid o carga directa) | `ecommerce.items[]`, `value`, `currency` |
| `add_to_cart` | Se añade una unidad al carrito ("Agregar" o el + del contador) | ídem + `ecommerce.add_location`: `grid` (tienda), `product_page` (ficha), `completa_tu_caja` (carrusel de la ficha), `carrito` ("Agrega otra sopa" en el carrito) |
| `view_cart` | Se abre el panel del carrito (con items) | ídem |
| `add_shipping_info` | En el carrito ya hay franja elegida y código postal dentro de zona (una vez por combinación) | ídem + `shipping_tier` (id de la franja) |
| `begin_checkout` | Se inicia el pago en Stripe: carrito completo o plan de suscripción | ídem (+ `value` ya con descuento aplicado, sin envío) |
| `purchase` | Al volver del pago con éxito (`?payment=success` / `?subscription=success`). En el carrito, solo si Stripe dice que está pagado (un OXXO sin pagar no cuenta) | + `transaction_id`, `checkout_type`, `utm{}`. En el carrito, `value` sale de Stripe (productos − descuento, incluye códigos como ONDOFIRST, sin envío) |
| `welcome_popup_view` / `welcome_signup` | El pop-up de bienvenida aparece / alguien pide su código (`src/components/WelcomePopup.tsx`) | sin datos personales |

### Estructura de `items[]`

```json
{
  "item_id": "sopa-tlalpena",          // slug del producto (estable y único)
  "item_name": "Sopa tlalpeña",        // título en español
  "item_category": "Sopas",            // "Sopas" | "Soupcripciones"
  "price": 180,
  "quantity": 1
}
```

Los planes de suscripción se envían como item con `item_id` = Stripe Price ID,
`item_name` = `Soupcripción {frecuencia} · {n} sopas`, `item_category` = `Soupcripciones`.

## Eventos del funnel de suscripción

| Evento | Cuándo |
|---|---|
| `view_item_list` (`item_list_name: "soupscripciones"`) | Se abre el funnel (botones de suscripción o URL `/soupscripciones`) |
| `select_plan` (`plan_frequency`, `plan_soups`, `value`) | El usuario confirma su plan (pasa a elegir sopas) |
| `begin_checkout` | Inicia el pago del plan |
| `purchase` (`checkout_type: "subscription"`) | Alta de suscripción confirmada |

## Sopas agotadas ("Vuelve pronto")

| Evento | Cuándo | Parámetros |
|---|---|---|
| `back_in_stock_request` | Toque en "Avísame cuando vuelva" (abre WhatsApp con el mensaje ya escrito) en una sopa con `soldOut: true` | `item_id` (slug), `item_name` (nombre en español), `location`: `grid` (tarjeta de home o tienda) o `product_page` (ficha) |

No es un evento ecommerce: va plano en el dataLayer (sin `ecommerce`). Para que llegue a GA4, GTM necesita una
etiqueta "Evento de GA4" con nombre `back_in_stock_request`, activador "Evento personalizado" con ese mismo nombre,
y los tres parámetros como Data Layer Variables. En GA4, registrar `item_name` y `location` como dimensiones
personalizadas (ámbito evento) para ver el conteo por sopa. Cuenta toques, no mensajes enviados.

## Garantías técnicas

- **`purchase` no se duplica**: guard en `sessionStorage` por `transaction_id`
  (refrescar la página de confirmación no re-dispara), y la URL se limpia tras
  la primera lectura.
- **`transaction_id` único**: es el `session_id` de Stripe, añadido al
  `success_url` como `{CHECKOUT_SESSION_ID}` por las funciones
  `api/create-checkout-session.ts` y `api/create-cart-checkout.ts`.
- **Items del `purchase`**: se reconstruyen desde un snapshot guardado en
  `sessionStorage` al iniciar el checkout (caduca a las 2 h). Sin snapshot
  válido no se dispara (evita compras sin datos).
- **UTMs**: se capturan al aterrizar (`utm_source|medium|campaign|content|term`)
  y persisten en `sessionStorage` — sobreviven a la navegación y al redirect de
  Stripe (mismo origen, misma pestaña). Se adjuntan al `purchase` en `ecommerce.utm`.

## Notas / decisiones abiertas

- **Envío** excluido del `value` (GA4 = productos con descuento). Si se quiere
  revenue exacto incluyendo envío, hay que sumar `shippingPrice` — decidir.
- Moneda fija **MXN**.
- Sin GTM activo, los eventos solo quedan en `dataLayer` (inspeccionables en
  consola; en dev se loguean con `[dataLayer]`).
