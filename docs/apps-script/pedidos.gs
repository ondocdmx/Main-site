/**
 * ONDO · Hoja "Pedidos" (Apps Script). Recibe los pedidos del webhook de Stripe (api/stripe-webhook.ts).
 *
 * Instalación (una vez), ver docs/checkout.md §4:
 * 1. En la hoja de Google donde quieres los pedidos: Extensiones → Apps Script, pega este archivo.
 * 2. Configuración del proyecto → Propiedades del script → añade TOKEN con una clave larga al azar
 *    (la misma va en Vercel como ORDERS_WEBHOOK_TOKEN).
 * 3. Implementar → Nueva implementación → Aplicación web: ejecutar como "Yo", acceso "Cualquier persona".
 *    Copia la URL y ponla en Vercel como ORDERS_WEBHOOK_URL.
 *
 * Una fila por pedido (session_id de Stripe). Si el mismo pedido llega otra vez (reintento de Stripe
 * o cambio de estado de OXXO), se actualiza su fila: nunca se duplica. El correo de revisión se
 * manda una sola vez por pedido.
 *
 * Versión 2 (dic 2026): además recibe lotes ("batch") de la soupscripción nueva y los regalos:
 * - "upsert": crea o actualiza filas por clave en las pestañas Pedidos (una fila por entrega),
 *   Regalos, Soupscripciones y Clientes. Solo escribe las columnas que llegan; si falta una
 *   columna, la añade al final del encabezado.
 * - "email": manda un correo (la tarjeta del regalo, avisos a Ondo) una sola vez por `onceKey`;
 *   quedan anotados en la pestaña "Correos".
 * Al actualizar el script: Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva → Implementar
 * (la URL no cambia).
 */

var SHEET_NAME = 'Pedidos';
var HEADERS = [
  'session_id', 'Estado', 'Pago', 'Actualizado', 'Fecha de entrega', 'Franja', 'Nombre', 'Correo', 'Teléfono',
  'Dirección', 'CP Stripe', 'CP carrito', 'Sopas', 'Subtotal', 'Descuento', 'Tipo de descuento', 'Envío', 'Total',
  'Revisar', 'Correo de revisión enviado', 'Tipo', 'Notas',
];
var EMAIL_COL = 20; // 'Correo de revisión enviado' (columna T)

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000); // dos avisos del mismo pedido a la vez no crean dos filas
  try {
    var data = JSON.parse(e.postData.contents);
    var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token || data.token !== token) return json({ ok: false, error: 'token' });
    if (data.action === 'batch') return json(runBatch(data.ops || []));

    var o = data.order;
    var sheet = getSheet();
    var row = findRow(sheet, o.session_id);
    var alreadyEmailed = row > 0 && sheet.getRange(row, EMAIL_COL).getValue() !== '';

    var reasons = (o.review_reasons || []).join(' · ');
    var values = [
      o.session_id, o.status, o.payment_method, o.updated_at, o.delivery_date, o.delivery_slot, o.name, o.email,
      o.phone, o.address, o.stripe_postal, o.cart_postal, o.items, o.subtotal, o.discount, o.discount_type,
      o.shipping, o.total, reasons, alreadyEmailed ? sheet.getRange(row, EMAIL_COL).getValue() : '',
    ];

    if (reasons && !alreadyEmailed && data.reviewEmail) {
      MailApp.sendEmail(data.reviewEmail, 'Revisar pedido Ondo: ' + (o.name || o.email),
        'Este pedido necesita revisión antes de entregarlo:\n\n' + reasons +
        '\n\nCliente: ' + o.name + ' · ' + o.email + ' · ' + o.phone +
        '\nDirección (Stripe): ' + o.address + ' · CP ' + o.stripe_postal +
        '\nCP del carrito: ' + o.cart_postal +
        '\nEntrega: ' + o.delivery_date + ' · ' + o.delivery_slot +
        '\nSopas: ' + o.items + '\nTotal: $' + o.total +
        '\n\nPedido en Stripe: ' + o.session_id);
      values[EMAIL_COL - 1] = new Date().toISOString();
    }

    if (row > 0) sheet.getRange(row, 1, 1, values.length).setValues([values]);
    else sheet.appendRow(values);
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function getSheet() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  return sheet;
}

// ── Versión 2: lotes de la soupscripción nueva y de los regalos ──

function runBatch(ops) {
  var done = [];
  for (var i = 0; i < ops.length; i++) {
    var op = ops[i];
    if (op.type === 'upsert') done.push(upsert(op.sheet, op.headers || [], op.rows || []));
    else if (op.type === 'email') done.push(sendOnce(op));
    else throw new Error('Operación desconocida: ' + op.type);
  }
  return { ok: true, done: done };
}

// Pestaña con sus encabezados; los que falten se añaden al final (nunca se mueven columnas).
function sheetWithHeaders(name, headers) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(name) || book.insertSheet(name);
  if (sheet.getLastRow() === 0) sheet.appendRow(headers.length ? headers : ['Clave']);
  var current = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (current.indexOf(headers[i]) < 0) {
      current.push(headers[i]);
      sheet.getRange(1, current.length).setValue(headers[i]);
    }
  }
  return { sheet: sheet, header: current };
}

// rows: [{ key, fields: { Encabezado: valor }, fieldsIfNew: { … } }]. La clave va en la columna A.
// fieldsIfNew solo se escribe al crear la fila (ej. "Primera vez" en Clientes).
function upsert(name, headers, rows) {
  var t = sheetWithHeaders(name, headers);
  var sheet = t.sheet, header = t.header;
  for (var r = 0; r < rows.length; r++) {
    var item = rows[r];
    var all = Object.keys(item.fields || {}).concat(Object.keys(item.fieldsIfNew || {})).concat(Object.keys(item.fieldsAdd || {}));
    for (var h = 0; h < all.length; h++) {
      if (header.indexOf(all[h]) < 0) { header.push(all[h]); sheet.getRange(1, header.length).setValue(all[h]); }
    }
    var row = findRow(sheet, item.key);
    var isNew = row < 0;
    if (isNew) {
      row = sheet.getLastRow() + 1;
      sheet.getRange(row, 1).setValue(item.key);
    }
    writeFields(sheet, header, row, item.fields || {});
    if (isNew) writeFields(sheet, header, row, item.fieldsIfNew || {});
    addFields(sheet, header, row, item.fieldsAdd || {});
  }
  return name + ':' + rows.length;
}

// fieldsAdd: suma al número que ya hay en la celda (ej. "Veces" en Códigos postales). v2.1, dic 2026.
function addFields(sheet, header, row, fields) {
  var keys = Object.keys(fields);
  for (var k = 0; k < keys.length; k++) {
    var cell = sheet.getRange(row, header.indexOf(keys[k]) + 1);
    cell.setValue((Number(cell.getValue()) || 0) + Number(fields[keys[k]] || 0));
  }
}

function writeFields(sheet, header, row, fields) {
  var keys = Object.keys(fields);
  for (var k = 0; k < keys.length; k++) {
    var v = fields[keys[k]];
    sheet.getRange(row, header.indexOf(keys[k]) + 1).setValue(v === null || v === undefined ? '' : v);
  }
}

// Correo una sola vez por onceKey. inlineImages: { nombre: base64 PNG } → <img src="cid:nombre">.
function sendOnce(op) {
  var log = sheetWithHeaders('Correos', ['Clave', 'Para', 'Asunto', 'Enviado']).sheet;
  if (op.onceKey && findRow(log, op.onceKey) > 0) return 'email:ya-enviado';
  var images = {};
  var names = Object.keys(op.inlineImages || {});
  for (var i = 0; i < names.length; i++) {
    images[names[i]] = Utilities.newBlob(Utilities.base64Decode(op.inlineImages[names[i]]), 'image/png', names[i] + '.png');
  }
  MailApp.sendEmail({
    to: op.to,
    subject: op.subject,
    body: op.text || '',
    htmlBody: op.html || undefined,
    inlineImages: names.length ? images : undefined,
    name: op.fromName || 'Ondo',
    replyTo: op.replyTo || undefined,
  });
  log.appendRow([op.onceKey || '', op.to, op.subject, new Date().toISOString()]);
  return 'email:enviado';
}

function findRow(sheet, sessionId) {
  var last = sheet.getLastRow();
  if (last < 2) return -1;
  var ids = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (ids[i][0] === sessionId) return i + 2;
  return -1;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
