// Cloudflare Pages advanced mode worker.
// Serves the static shop. Orders are written to D1 first and answered at once;
// a push to the Apps Script sheet (the dashboard's mirror) follows in the
// background, and anything that does not make it is retried by the sweep.

const TRACK_BASE = 'https://el-ghazaly-admin.pages.dev';

// Every secret arrives from the environment (Cloudflare Pages secrets in
// production, .dev.vars locally). Nothing sensitive lives in this file.
//   UPSTREAM          Apps Script web app that mirrors orders into the sheet
//   ORDER_TOKEN       shared token the checkout form must present
//   SYNC_KEY          operator key: sweep, reports, deletes, moderation
//   REVIEW_KEY        moderation-only key
//   VAPID_PUBLIC      web-push public key (served to the browser)
//   VAPID_PRIVATE     web-push private key (JWK, as JSON)
//   ADMIN_PUSH_TOKEN  the dashboard's own push endpoint token
let UPSTREAM = '', TOKEN = '', SYNC_KEY = '', REVIEW_KEY = '', VAPID_PUBLIC = '', VAPID_PRIVATE = null;
function bindSecrets(env) {
  UPSTREAM = env.UPSTREAM || UPSTREAM;
  TOKEN = env.ORDER_TOKEN || TOKEN;
  SYNC_KEY = env.SYNC_KEY || SYNC_KEY;
  REVIEW_KEY = env.REVIEW_KEY || REVIEW_KEY;
  VAPID_PUBLIC = env.VAPID_PUBLIC || VAPID_PUBLIC;
  if (env.VAPID_PRIVATE) {
    try { VAPID_PRIVATE = typeof env.VAPID_PRIVATE === 'string' ? JSON.parse(env.VAPID_PRIVATE) : env.VAPID_PRIVATE; }
    catch (e) { /* leave whatever was there */ }
  }
}

// one place for every call to the dashboard: a hard timeout and no thrown errors
async function ask(target, init) {
  try {
    const res = await Promise.race([
      fetch(target, init),
      new Promise((r) => setTimeout(() => r(null), 7000))
    ]);
    if (!res) return { status: 0, payload: null };
    let payload = null;
    try { payload = await res.json(); } catch (e) { payload = null; }
    return { status: res.status, payload: res.ok ? payload : null };
  } catch (e) {
    return { status: 0, payload: null };
  }
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}


// --------------------------------------------------------------- web push
// VAPID identity for this site. The public key goes to the page, the private
// key signs the JWT that the push service checks. Rotating these invalidates
// every stored subscription, so they are fixed constants.
const VAPID_SUBJECT = 'https://el-ghazaly.pages.dev';

const b64u = {
  enc(buf) {
    const b = new Uint8Array(buf); let s = '';
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(str) {
    let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
};

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

async function vapidHeader(endpoint) {
  const aud = new URL(endpoint).origin;
  const enc = new TextEncoder();
  const head = b64u.enc(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u.enc(enc.encode(JSON.stringify({
    aud, exp: Math.floor(Date.now() / 1000) + 6 * 3600, sub: VAPID_SUBJECT
  })));
  const unsigned = head + '.' + body;
  const key = await crypto.subtle.importKey('jwk', VAPID_PRIVATE,
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned));
  return 'vapid t=' + unsigned + '.' + b64u.enc(sig) + ', k=' + VAPID_PUBLIC;
}

// RFC 8291 aes128gcm, single record
async function encryptPayload(text, p256dh, auth) {
  const enc = new TextEncoder();
  const uaPub = b64u.dec(p256dh);
  const authSecret = b64u.dec(auth);
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, pair.privateKey, 256));
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const info = new Uint8Array([...enc.encode('WebPush: info\u0000'), ...uaPub, ...asPub]);
  const ikm = await hkdf(authSecret, shared, info, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\u0000'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\u0000'), 12);
  const plain = new Uint8Array([...enc.encode(text), 2]);
  const ck = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, ck, plain));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  const out = new Uint8Array(16 + 4 + 1 + asPub.length + ct.length);
  out.set(salt, 0); out.set(rs, 16); out[20] = asPub.length; out.set(asPub, 21); out.set(ct, 21 + asPub.length);
  return out;
}

async function sendPush(env, sub, payload) {
  try {
    const body = await encryptPayload(JSON.stringify(payload), sub.p256dh, sub.auth);
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        'TTL': '86400',
        'Authorization': await vapidHeader(sub.endpoint)
      },
      body
    });
    const ok = res.status >= 200 && res.status < 300;
    try {
      if (ok) await env.DB.prepare('UPDATE push_subs SET last_ok_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), sub.id).run();
      else if (res.status === 404 || res.status === 410) await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(sub.id).run();
      else await env.DB.prepare('UPDATE push_subs SET last_error = ? WHERE id = ?').bind('HTTP ' + res.status, sub.id).run();
    } catch (e) { /* bookkeeping only */ }
    return ok ? 201 : res.status;
  } catch (e) {
    return 0;
  }
}

async function pushToOrder(env, orderId, payload) {
  try {
    const rows = await env.DB.prepare("SELECT * FROM push_subs WHERE role = 'customer' AND order_id = ?")
      .bind(orderId).all();
    for (const s of (rows.results || [])) await sendPush(env, s, payload);
  } catch (e) { /* an alert must never break an order */ }
}

async function pushToAdmins(env, payload) {
  try {
    const rows = await env.DB.prepare("SELECT * FROM push_subs WHERE role = 'admin'").all();
    for (const s of (rows.results || [])) await sendPush(env, s, payload);
  } catch (e) { /* ignore */ }
}

// the admin dashboard owns its own push subscriptions; the store only tells it
// that an order exists. A failure here must never touch the order.
async function notifyDashboard(env, o) {
  try {
    if (!env.ADMIN_PUSH_TOKEN) return;
    await fetch('https://el-ghazaly-admin.pages.dev/api/push/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: env.ADMIN_PUSH_TOKEN,
        code: o.code,
        total: o.total,
        name: o.name
      })
    });
  } catch (e) { /* silent by contract */ }
}

const STATUS_TEXT = {
  received: 'تم تسجيل أوردرك',
  preparing: 'بنجهّز أوردرك',
  out_for_delivery: 'أوردرك خرج للتوصيل',
  delivered: 'أوردرك اتسلّم',
  cancelled: 'أوردرك اتلغى',
  returned: 'أوردرك اترجع'
};


const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    name TEXT, phone TEXT, phone2 TEXT,
    governorate TEXT, city TEXT, zone TEXT, street TEXT, building TEXT, floor TEXT, apartment TEXT, landmark TEXT,
    slot TEXT, notes TEXT, items_text TEXT, item_count REAL,
    subtotal REAL, discount REAL, delivery REAL, total REAL,
    coupon_code TEXT, coupon_discount REAL, payment TEXT, lang TEXT,
    status TEXT NOT NULL DEFAULT 'received',
    status_at TEXT, status_checked_at TEXT, synced_at TEXT, payload TEXT
  )`,
  'ALTER TABLE orders ADD COLUMN syncing_at TEXT',
  `CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    order_id TEXT NOT NULL,
    phone TEXT NOT NULL,
    rating INTEGER NOT NULL,
    body TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    reply TEXT,
    replied_at TEXT,
    created_at TEXT NOT NULL,
    moderated_at TEXT,
    UNIQUE(product_id, order_id)
  )`,
  `CREATE TABLE IF NOT EXISTS welcome_leads (
    email TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    percent REAL NOT NULL DEFAULT 10,
    used_at TEXT,
    emailed_at TEXT,
    email_status TEXT,
    sheet_synced_at TEXT,
    source TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_orders_unsynced ON orders(synced_at)',
  'CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, status_checked_at)',
  `CREATE TABLE IF NOT EXISTS push_subs (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    order_id TEXT,
    endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    ua TEXT,
    created_at TEXT NOT NULL,
    last_ok_at TEXT,
    last_error TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS idx_push_order ON push_subs(order_id)',
  'CREATE INDEX IF NOT EXISTS idx_push_role ON push_subs(role)',
  'ALTER TABLE orders ADD COLUMN is_test INTEGER DEFAULT 0',
  'ALTER TABLE reviews ADD COLUMN name TEXT'
];
let schemaReady = null;
function ensureSchema(env) {
  if (!schemaReady) {
    schemaReady = (async () => {
      for (const q of SCHEMA) { try { await env.DB.prepare(q).run(); } catch (e) {} }
      return true;
    })();
  }
  return schemaReady;
}

// Arabic normalisation for comparing governorate and city names
function arNorm(v) {
  return String(v == null ? '' : v)
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622]/g, '\u0627')
    .replace(/\u0649/g, '\u064A').replace(/\u0626/g, '\u064A').replace(/\u0624/g, '\u0648')
    .replace(/\u0647(?=\s|$)/g, '\u0629')
    .replace(/[^\u0600-\u06FF0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

let GEO = null;
async function geoMap(env, base) {
  if (GEO) return GEO;
  try {
    const res = await env.ASSETS.fetch(new URL('/data/geo.json', base));
    const j = await res.json();
    GEO = (j && j.governorates) || {};
  } catch (e) {
    GEO = {};
  }
  return GEO;
}

// true when the city is not one of the governorate's own cities; unknown
// governorates are left alone so older clients keep working
function cityMismatch(geo, govName, cityName) {
  const g = arNorm(govName), c = arNorm(cityName);
  if (!g || !c) return false;
  for (const k in geo) {
    if (arNorm(geo[k].ar) === g) {
      return !(geo[k].cities || []).some((x) => arNorm(x) === c);
    }
  }
  return false;
}

const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const num = (v) => { const n = Number(v); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };

function newOrderId() {
  const t = Date.now().toString(36).toUpperCase().slice(-6);
  const r = Math.random().toString(36).toUpperCase().slice(2, 5);
  return 'GZ-' + t + r;
}

// validate exactly like the sheet script does, so the store sees the same errors
function validate(b) {
  const name = str(b.name, 80), phone = str(b.phone, 20), phone2 = str(b.phone2, 20);
  const governorate = str(b.governorate, 60), city = str(b.city_name || b.city, 60);
  const area = str(b.zone || b.area, 60), street = str(b.street, 60);
  const itemsText = str(b.itemsText, 2000), address = str(b.address, 400);
  if (b.website) return { error: 'forbidden' };
  if (name.length < 3) return { error: 'name' };
  if (!/^(01[0125]\d{8}|\+?201[0125]\d{8})$/.test(phone.replace(/[^\d+]/g, ''))) return { error: 'phone' };
  if (phone2 && !/^(01[0125]\d{8}|\+?201[0125]\d{8})$/.test(phone2.replace(/[^\d+]/g, ''))) return { error: 'phone2' };
  if (!governorate && !city) return { error: 'city' };
  if (address.length < 8 && street.length < 3) return { error: 'address' };
  if (!itemsText) return { error: 'items' };
  const subtotal = num(b.subtotal), discount = num(b.discount), delivery = num(b.delivery), total = num(b.total);
  if (total !== subtotal - discount + delivery) return { error: 'totals' };
  return {
    row: {
      name, phone, phone2, governorate, city, area, street,
      building: str(b.building, 60), floor: str(b.floor, 60), apartment: str(b.apartment, 60),
      landmark: str(b.landmark, 60), slot: str(b.delivery_time, 60), notes: str(b.notes, 400),
      itemsText, itemCount: num(b.item_count), subtotal, discount, delivery, total,
      couponCode: str(b.coupon_code, 40), couponDiscount: num(b.coupon_discount),
      payment: str(b.payment, 40) || 'cash_on_delivery', lang: b.lang === 'en' ? 'en' : 'ar',
      orderId: str(b.order_id, 20)
    }
  };
}

// the payload the sheet script expects, rebuilt from the stored row
function sheetPayload(o) {
  return {
    token: TOKEN,
    name: o.name, phone: o.phone, phone2: o.phone2,
    governorate: o.governorate, city_name: o.city, zone: o.area, street: o.street,
    building: o.building, floor: o.floor, apartment: o.apartment, landmark: o.landmark,
    address: [o.street, o.building, o.area, o.city, o.governorate].filter(Boolean).join('، '),
    delivery_time: o.slot, notes: o.notes,
    itemsText: o.items_text, item_count: o.item_count,
    subtotal: o.subtotal, discount: o.discount, delivery: o.delivery, total: o.total,
    coupon_code: o.coupon_code, coupon_discount: o.coupon_discount,
    payment: o.payment, lang: o.lang, website: '', order_id: o.id
  };
}

const WELCOME_PERCENT = 10;
const WELCOME_DAYS = 14;
// the email leg is one switch: off until a sender is agreed
const WELCOME_EMAIL_ENABLED = false;

function newWelcomeCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'WLC';
  for (let i = 0; i < 6; i++) out += a[Math.floor(Math.random() * a.length)];
  return out;
}

function validEmail(v) {
  const e = String(v || '').trim().toLowerCase();
  if (e.length < 6 || e.length > 120) return null;
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e)) return null;
  return e;
}

async function welcomeByEmail(env, email) {
  return await env.DB.prepare('SELECT * FROM welcome_leads WHERE email = ?').bind(email).first();
}

async function pushToSheet(env, o) {
  try {
    // claim: only one writer may push a given order to the sheet
    const claim = await env.DB.prepare(
      'UPDATE orders SET syncing_at = ? WHERE id = ? AND synced_at IS NULL AND (syncing_at IS NULL OR syncing_at < ?)'
    ).bind(new Date().toISOString(), o.id, new Date(Date.now() - 120000).toISOString()).run();
    if (!(claim.meta && claim.meta.changes)) return false;
    const res = await fetch(UPSTREAM, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(sheetPayload(o)),
      redirect: 'follow'
    });
    const text = await res.text();
    let out = null;
    try { out = JSON.parse(text); } catch (e) { out = null; }
    if (out && out.ok) {
      await env.DB.prepare('UPDATE orders SET synced_at = ?, syncing_at = NULL WHERE id = ?').bind(new Date().toISOString(), o.id).run();
      return true;
    }
    await env.DB.prepare('UPDATE orders SET syncing_at = NULL WHERE id = ?').bind(o.id).run();
    return false;
  } catch (e) {
    try { await env.DB.prepare('UPDATE orders SET syncing_at = NULL WHERE id = ?').bind(o.id).run(); } catch (e2) {}
    return false;
  }
}

// push what is still unsynced, then pull statuses the dashboard owns
async function sweep(env, limits) {
  const batch = (limits && limits.batch) || 20;
  const out = { pushed: 0, failed: 0, statuses: 0, checked: 0 };
  const pending = await env.DB.prepare(
    'SELECT * FROM orders WHERE synced_at IS NULL AND (is_test IS NULL OR is_test = 0) ORDER BY created_at LIMIT ?'
  ).bind(batch).all();
  for (const o of (pending.results || [])) {
    const ok = await pushToSheet(env, o);
    if (ok) out.pushed++; else out.failed++;
  }
  const open = await env.DB.prepare(
    "SELECT id, phone, status FROM orders WHERE status NOT IN ('delivered','cancelled','returned') " +
    "AND (is_test IS NULL OR is_test = 0) " +
    "AND (status_checked_at IS NULL OR status_checked_at < ?) ORDER BY status_checked_at IS NULL DESC, status_checked_at LIMIT ?"
  ).bind(new Date(Date.now() - 10 * 60 * 1000).toISOString(), (limits && limits.statuses) || 10).all();
  for (const o of (open.results || [])) {
    out.checked++;
    const r = await ask(TRACK_BASE + '/api/track?code=' + encodeURIComponent(o.id) + '&phone=' + encodeURIComponent(o.phone), { method: 'GET' });
    const t = r.payload && r.payload.ok && r.payload.order;
    if (t && t.status) {
      const changed = t.status !== o.status;
      await env.DB.prepare('UPDATE orders SET status = ?, status_at = ?, status_checked_at = ? WHERE id = ?')
        .bind(String(t.status), t.status_at || null, new Date().toISOString(), o.id).run();
      if (changed) {
        out.statuses++;
        const st = String(t.status);
        await pushToOrder(env, o.id, {
          title: STATUS_TEXT[st] || 'تحديث على أوردرك',
          body: 'أوردر ' + o.id + ' — افتحي صفحة التتبع للتفاصيل',
          url: '/track?code=' + encodeURIComponent(o.id),
          tag: 'gz-' + o.id
        });
      }
    } else {
      await env.DB.prepare('UPDATE orders SET status_checked_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), o.id).run();
    }
  }
  return out;
}

export default {
  async fetch(request, env, ctx) {
    bindSecrets(env);
    const url = new URL(request.url);

    if (url.pathname === '/api/track') {
      if (request.method !== 'GET') return json({ ok: false, error: 'method' }, 405);
      const code = (url.searchParams.get('code') || '').trim().toUpperCase();
      const phone = (url.searchParams.get('phone') || '').replace(/[^0-9]/g, '');
      if (!/^GZ-[A-Z0-9]{4,}$/.test(code) || !/^01[0-9]{9}$/.test(phone)) {
        return json({ ok: false, error: 'bad_request' }, 400);
      }
      // the dashboard owns order status; this store only asks
      const out = await ask(TRACK_BASE + '/api/track?code=' + encodeURIComponent(code) + '&phone=' + encodeURIComponent(phone), { method: 'GET' });
      return json(out.payload || { ok: false, error: 'unavailable', status: out.status }, 200);
    }

    if (url.pathname === '/api/coupon' || url.pathname === '/api/coupon/redeem') {
      if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
      let body;
      try {
        body = await request.text();
      } catch (e) {
        return json({ ok: false, error: 'bad_body' }, 400);
      }
      if (!body || body.length > 4000) return json({ ok: false, error: 'bad_body' }, 400);
      const isCheck = url.pathname === '/api/coupon';
      const path = isCheck ? '/api/coupon/check' : '/api/coupon/redeem';
      // the dashboard answers with a body even on 404 ("unknown"), so read it whatever the status
      let dash = null;
      let dashStatus = 0;
      try {
        const res = await Promise.race([
          fetch(TRACK_BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }),
          new Promise((r) => setTimeout(() => r(null), 7000))
        ]);
        if (res) {
          dashStatus = res.status;
          try { dash = await res.json(); } catch (e) { dash = null; }
        }
      } catch (e) { dash = null; }
      // the dashboard is the authority; its answer wins whenever it has one
      if (dash && dash.ok) return json(dash, 200);

      if (isCheck) {
        let req = null;
        try { req = JSON.parse(body); } catch (e) { req = null; }
        const code = String((req && req.code) || '').trim().toUpperCase();
        const subtotal = Number((req && req.subtotal) || 0);
        if (code) {
          try {
            await ensureSchema(env);
            const row = await env.DB.prepare('SELECT * FROM welcome_leads WHERE code = ?').bind(code).first();
            if (row) {
              if (row.used_at) return json({ ok: false, error: 'used_up' }, 200);
              if (new Date(row.expires_at).getTime() < Date.now()) return json({ ok: false, error: 'expired' }, 200);
              const discount = Math.max(0, Math.round(subtotal * (Number(row.percent) || WELCOME_PERCENT) / 100));
              return json({ ok: true, code: row.code, discount: discount, percent: row.percent, expires_at: row.expires_at }, 200);
            }
          } catch (e) { /* fall through to the dashboard's answer */ }
        }
      }
      // the dashboard's own rejection (unknown, min, expired...) passes through unchanged
      if (dash && dash.error && dashStatus !== 404) return json(dash, 200);
      if (dash && dash.error === 'unknown') return json(dash, 200);
      return json(dash || { ok: false, error: 'unavailable', status: dashStatus }, 200);
    }

    // sweep endpoint: pushes unsynced orders to the sheet and pulls statuses
    if (url.pathname === '/api/sync') {
      if (url.searchParams.get('key') !== SYNC_KEY) return json({ ok: false, error: 'forbidden' }, 403);
      await ensureSchema(env);
      if (url.searchParams.get('report') === '1') {
        const counts = await env.DB.prepare(
          'SELECT COUNT(*) AS total, SUM(CASE WHEN synced_at IS NULL THEN 1 ELSE 0 END) AS unsynced, ' +
          'SUM(CASE WHEN status = \'received\' THEN 1 ELSE 0 END) AS received FROM orders ' +
          'WHERE (is_test IS NULL OR is_test = 0)'
        ).all();
        const rows = await env.DB.prepare(
          'SELECT id, created_at, total, status, synced_at FROM orders WHERE (is_test IS NULL OR is_test = 0) ORDER BY created_at DESC LIMIT 60'
        ).all();
        return json({ ok: true, counts: (counts.results || [])[0], orders: rows.results || [] });
      }
      if (url.searchParams.get('order') === 'delete') {
        await ensureSchema(env);
        const id = String(url.searchParams.get('id') || '').toUpperCase();
        if (!id) return json({ ok: false, error: 'args' }, 400);
        const a = await env.DB.prepare('DELETE FROM reviews WHERE order_id = ?').bind(id).run();
        const b = await env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(id).run();
        return json({
          ok: true,
          reviews_deleted: a.meta && a.meta.changes ? a.meta.changes : 0,
          orders_deleted: b.meta && b.meta.changes ? b.meta.changes : 0
        });
      }
      if (url.searchParams.get('order') === 'status') {
        await ensureSchema(env);
        const id = String(url.searchParams.get('id') || '').toUpperCase();
        const st = String(url.searchParams.get('set') || '');
        if (!id || !st) return json({ ok: false, error: 'args' }, 400);
        const res = await env.DB.prepare('UPDATE orders SET status = ?, status_at = ? WHERE id = ?')
          .bind(st, new Date().toISOString(), id).run();
        return json({ ok: true, changed: res.meta && res.meta.changes ? res.meta.changes : 0 });
      }
      if (url.searchParams.get('reviews') === 'purge') {
        await ensureSchema(env);
        const marker = String(url.searchParams.get('marker') || '');
        if (marker.length < 8) return json({ ok: false, error: 'marker' }, 400);
        const res = await env.DB.prepare('DELETE FROM reviews WHERE order_id LIKE ?').bind('%' + marker + '%').run();
        return json({ ok: true, deleted: res.meta && res.meta.changes ? res.meta.changes : 0 });
      }
      if (url.searchParams.get('leads') === 'report') {
        await ensureSchema(env);
        const rows = await env.DB.prepare(
          'SELECT email, code, created_at, expires_at, used_at, emailed_at, email_status, sheet_synced_at FROM welcome_leads ORDER BY created_at DESC LIMIT 100'
        ).all();
        const counts = await env.DB.prepare(
          'SELECT COUNT(*) AS total, SUM(CASE WHEN used_at IS NOT NULL THEN 1 ELSE 0 END) AS used, ' +
          'SUM(CASE WHEN sheet_synced_at IS NULL THEN 1 ELSE 0 END) AS unsheeted FROM welcome_leads'
        ).all();
        return json({ ok: true, counts: (counts.results || [])[0], leads: rows.results || [] });
      }
      if (url.searchParams.get('leads') === 'purge') {
        await ensureSchema(env);
        const email = String(url.searchParams.get('email') || '').trim().toLowerCase();
        if (!email) return json({ ok: false, error: 'email' }, 400);
        const res = await env.DB.prepare('DELETE FROM welcome_leads WHERE email = ?').bind(email).run();
        return json({ ok: true, deleted: res.meta && res.meta.changes ? res.meta.changes : 0 });
      }
      if (url.searchParams.get('purge') === '1') {
        const marker = url.searchParams.get('marker') || '';
        if (marker.length < 8) return json({ ok: false, error: 'marker' }, 400);
        const res = await env.DB.prepare('DELETE FROM orders WHERE notes LIKE ?').bind('%' + marker + '%').run();
        return json({ ok: true, deleted: res.meta && res.meta.changes ? res.meta.changes : 0 });
      }
      if (url.searchParams.get('init') === '1') {
        let rows = [];
        try { rows = await request.json(); } catch (e) { rows = []; }
        if (!Array.isArray(rows)) return json({ ok: false, error: 'bad_body' }, 400);
        const now = new Date().toISOString();
        let added = 0;
        for (const r of rows) {
          const res = await env.DB.prepare(
            'INSERT OR IGNORE INTO orders (id, created_at, name, phone, phone2, governorate, city, zone, street, ' +
            'building, floor, apartment, landmark, slot, notes, items_text, item_count, subtotal, discount, delivery, ' +
            'total, coupon_code, coupon_discount, payment, lang, status, status_at, synced_at, payload) ' +
            'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
          ).bind(
            r.id, r.created_at, r.name, r.phone, r.phone2 || '', r.governorate || '', r.city || '', r.zone || '',
            r.street || '', r.building || '', r.floor || '', r.apartment || '', r.landmark || '', r.slot || '',
            r.notes || '', r.items_text || '', num(r.item_count), num(r.subtotal), num(r.discount), num(r.delivery),
            num(r.total), '', 0, 'cash_on_delivery', 'ar', r.status || 'received', r.status_at || null, now,
            JSON.stringify({ migrated: true })
          ).run();
          added += res.meta && res.meta.changes ? res.meta.changes : 0;
        }
        return json({ ok: true, added: added });
      }
      const out = await sweep(env, { batch: 10, statuses: 5 });
      return json({ ok: true, sync: out });
    }

    // welcome discount: one code per email address, 10%, 14 days
    if (url.pathname === '/api/welcome') {
      if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
      let body;
      try { body = await request.text(); } catch (e) { return json({ ok: false, error: 'bad_body' }, 400); }
      if (!body || body.length > 2000) return json({ ok: false, error: 'bad_body' }, 400);
      let parsed;
      try { parsed = JSON.parse(body); } catch (e) { return json({ ok: false, error: 'bad_json' }); }
      const email = validEmail(parsed && parsed.email);
      if (!email) return json({ ok: false, error: 'email' });

      await ensureSchema(env);
      try {
        const seen = await welcomeByEmail(env, email);
        if (seen) {
          return json({
            ok: true, code: seen.code, percent: seen.percent, expires_at: seen.expires_at,
            used: !!seen.used_at, repeat: true
          });
        }
        let code = newWelcomeCode();
        for (let i = 0; i < 5; i++) {
          const clash = await env.DB.prepare('SELECT code FROM welcome_leads WHERE code = ?').bind(code).first();
          if (!clash) break;
          code = newWelcomeCode();
        }
        const now = new Date();
        const exp = new Date(now.getTime() + WELCOME_DAYS * 24 * 3600 * 1000);
        await env.DB.prepare(
          'INSERT INTO welcome_leads (email, code, created_at, expires_at, percent, email_status, source) VALUES (?,?,?,?,?,?,?)'
        ).bind(
          email, code, now.toISOString(), exp.toISOString(), WELCOME_PERCENT,
          WELCOME_EMAIL_ENABLED ? 'pending' : 'off',
          str((parsed && parsed.source) || 'site', 40)
        ).run();
        return json({ ok: true, code: code, percent: WELCOME_PERCENT, expires_at: exp.toISOString() });
      } catch (e) {
        return json({ ok: false, error: 'store' }, 502);
      }
    }

    // ---------- product reviews ----------
    if (url.pathname === '/api/review') {
      if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
      let body;
      try { body = await request.text(); } catch (e) { return json({ ok: false, error: 'bad_body' }, 400); }
      if (!body || body.length > 4000) return json({ ok: false, error: 'bad_body' }, 400);
      let b;
      try { b = JSON.parse(body); } catch (e) { return json({ ok: false, error: 'bad_json' }); }
      const productId = str(b.product_id, 80);
      const name = str(b.name, 40);
      const rating = Math.round(Number(b.rating));
      const text = str(b.body, 800);
      if (!productId) return json({ ok: false, error: 'product' });
      if (name.length < 2) return json({ ok: false, error: 'name' });
      if (!(rating >= 1 && rating <= 5)) return json({ ok: false, error: 'rating' });

      await ensureSchema(env);
      const id = 'RV-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).toUpperCase().slice(2, 5);
      try {
        // the same words under the same name within half an hour is a double tap,
        // not a second opinion
        const dup = await env.DB.prepare(
          "SELECT id FROM reviews WHERE product_id = ? AND name = ? AND COALESCE(body, '') = ? AND created_at > ?"
        ).bind(productId, name, text, new Date(Date.now() - 30 * 60 * 1000).toISOString()).first();
        if (dup) return json({ ok: false, error: 'duplicate' });
        // a review no longer carries an order: keep the row's reference unique so the
        // moderation queue and the one-review-per-order rule keep working
        const ref = 'WEB-' + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).toUpperCase().slice(2, 5);
        await env.DB.prepare(
          'INSERT INTO reviews (id, product_id, order_id, phone, rating, body, name, status, created_at) ' +
          'VALUES (?,?,?,?,?,?,?,?,?)'
        ).bind(id, productId, ref, '', rating, text, name, 'pending', new Date().toISOString()).run();
      } catch (e) {
        return json({ ok: false, error: 'store' }, 502);
      }
      return json({ ok: true, id: id, status: 'pending' });
    }

    if (url.pathname === '/api/reviews') {
      await ensureSchema(env);
      const k = url.searchParams.get('key');
      const admin = k === SYNC_KEY || k === REVIEW_KEY;
      if (k && !admin) return json({ ok: false, error: 'forbidden' }, 403);
      const product = str(url.searchParams.get('product'), 80);
      if (admin) {
        const st = url.searchParams.get('status');
        const q = st
          ? env.DB.prepare('SELECT * FROM reviews WHERE status = ? ORDER BY created_at DESC LIMIT 100').bind(st)
          : env.DB.prepare('SELECT * FROM reviews ORDER BY created_at DESC LIMIT 100');
        const rows = await q.all();
        return json({ ok: true, reviews: rows.results || [] });
      }
      if (!product) return json({ ok: false, error: 'product' }, 400);
      const rows = await env.DB.prepare(
        "SELECT id, rating, body, name, reply, replied_at, created_at FROM reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC LIMIT 50"
      ).bind(product).all();
      const list = rows.results || [];
      const avg = list.length ? list.reduce((a, r) => a + Number(r.rating), 0) / list.length : 0;
      return json({ ok: true, count: list.length, average: Math.round(avg * 10) / 10, reviews: list });
    }

    if (url.pathname === '/api/reviews/moderate') {
      if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
      const mk = url.searchParams.get('key');
      if (mk !== SYNC_KEY && mk !== REVIEW_KEY) return json({ ok: false, error: 'forbidden' }, 403);
      let b;
      try { b = JSON.parse(await request.text()); } catch (e) { return json({ ok: false, error: 'bad_json' }); }
      const id = str(b.id, 40);
      const action = str(b.action, 20);
      if (!id) return json({ ok: false, error: 'id' });
      await ensureSchema(env);
      const now = new Date().toISOString();
      try {
        if (action === 'delete') {
          await env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run();
          return json({ ok: true, deleted: id });
        }
        if (action === 'approve' || action === 'hide' || action === 'pending') {
          await env.DB.prepare('UPDATE reviews SET status = ?, moderated_at = ? WHERE id = ?')
            .bind(action === 'approve' ? 'approved' : action === 'hide' ? 'hidden' : 'pending', now, id).run();
        }
        if (typeof b.reply === 'string') {
          const r = str(b.reply, 600);
          await env.DB.prepare('UPDATE reviews SET reply = ?, replied_at = ? WHERE id = ?')
            .bind(r || null, r ? now : null, id).run();
        }
      } catch (e) {
        return json({ ok: false, error: 'store' }, 502);
      }
      return json({ ok: true });
    }

    if (url.pathname === '/api/order') {
      if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
      let body;
      try {
        body = await request.text();
      } catch (e) {
        return json({ ok: false, error: 'bad_body' }, 400);
      }
      if (!body || body.length > 20000) return json({ ok: false, error: 'bad_body' }, 400);

      let parsed;
      try { parsed = JSON.parse(body); } catch (e) { return json({ ok: false, error: 'bad_json' }); }
      if (!parsed || parsed.token !== TOKEN) return json({ ok: false, error: 'forbidden' });

      const v = validate(parsed);
      if (v.error) return json({ ok: false, error: v.error });

      const geo = await geoMap(env, url);
      if (cityMismatch(geo, parsed.governorate, parsed.city_name)) {
        return json({ ok: false, error: 'city_gov' });
      }
      const r = v.row;
      const id = r.orderId || newOrderId();
      const now = new Date().toISOString();
      // a test order exercises the push path without ever reaching the sheet
      const isTest = parsed.test === SYNC_KEY;

      try {
        await ensureSchema(env);
        const seen = await env.DB.prepare('SELECT id FROM orders WHERE id = ?').bind(id).first();
        if (!seen) {
          await env.DB.prepare(
            'INSERT INTO orders (id, created_at, name, phone, phone2, governorate, city, zone, street, building, floor, ' +
            'apartment, landmark, slot, notes, items_text, item_count, subtotal, discount, delivery, total, coupon_code, ' +
            'coupon_discount, payment, lang, status, status_at, payload) ' +
            'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
          ).bind(
            id, now, r.name, r.phone, r.phone2, r.governorate, r.city, r.area, r.street, r.building, r.floor,
            r.apartment, r.landmark, r.slot, r.notes, r.itemsText, r.itemCount, r.subtotal, r.discount, r.delivery,
            r.total, r.couponCode, r.couponDiscount, r.payment, r.lang, 'received', now, body
          ).run();
        }
      } catch (e) {
        return json({ ok: false, error: 'store' }, 502);
      }

      if (isTest) {
        try { await env.DB.prepare('UPDATE orders SET is_test = 1 WHERE id = ?').bind(id).run(); } catch (e) {}
      }

      // the sheet mirror follows in the background; a miss is retried by the sweep
      const usedCode = String(parsed.coupon_code || '').trim().toUpperCase();
      if (usedCode) {
        try {
          await env.DB.prepare('UPDATE welcome_leads SET used_at = ? WHERE code = ? AND used_at IS NULL')
            .bind(new Date().toISOString(), usedCode).run();
        } catch (e) { /* a dashboard coupon is not in this table */ }
      }

      const stored = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
      if (stored && !stored.synced_at && !isTest) ctx.waitUntil(pushToSheet(env, stored));
      // the shop owner hears about every new order on the devices he enabled
      if (!isTest) ctx.waitUntil(notifyDashboard(env, { code: id, total: r.total, name: r.name }));
      ctx.waitUntil(pushToAdmins(env, {
        title: 'أوردر جديد — ' + id,
        body: (r.itemCount || 1) + ' قطعة · ' + Math.round(r.total) + ' ج.م · ' + (r.city || r.governorate || ''),
        url: '/api/order?id=' + encodeURIComponent(id),
        tag: 'adm-' + id,
        require: true
      }));
      return json({ ok: true, order_id: id });
    }

    // ------------------------------------------------------------ push routes
    if (url.pathname === '/api/push/key') {
      return json({ ok: true, key: VAPID_PUBLIC });
    }

    if (url.pathname === '/api/push/subscribe') {
      if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
      let b = null;
      try { b = await request.json(); } catch (e) { b = null; }
      const s = b && b.subscription;
      if (!s || !s.endpoint || !s.keys || !s.keys.p256dh || !s.keys.auth) {
        return json({ ok: false, error: 'bad_sub' }, 400);
      }
      const role = b.role === 'admin' ? 'admin' : 'customer';
      let orderId = null;
      if (role === 'customer') {
        orderId = str(b.order_id, 24).toUpperCase();
        const phone = String(b.phone || '').replace(/[^0-9]/g, '');
        if (!orderId || phone.length < 10) return json({ ok: false, error: 'args' }, 400);
        await ensureSchema(env);
        const row = await env.DB.prepare('SELECT id, phone FROM orders WHERE id = ?').bind(orderId).first();
        if (!row) return json({ ok: false, error: 'order' }, 404);
        if (String(row.phone || '').replace(/[^0-9]/g, '').slice(-9) !== phone.slice(-9)) {
          return json({ ok: false, error: 'phone' }, 403);
        }
      } else {
        await ensureSchema(env);
      }
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s.endpoint)));
      const hid = b64u.enc(digest).slice(0, 32);
      const id = (orderId || 'admin') + ':' + hid;
      try {
        await env.DB.prepare(
          'INSERT INTO push_subs (id, role, order_id, endpoint, p256dh, auth, ua, created_at) ' +
          'VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET p256dh = excluded.p256dh, ' +
          'auth = excluded.auth, ua = excluded.ua'
        ).bind(id, role, orderId, String(s.endpoint), String(s.keys.p256dh), String(s.keys.auth),
          str(request.headers.get('user-agent'), 120), new Date().toISOString()).run();
      } catch (e) {
        return json({ ok: false, error: 'store' }, 502);
      }
      if (role === 'customer') {
        ctx.waitUntil(pushToOrder(env, orderId, {
          title: 'استلمنا أوردرك ' + orderId,
          body: 'هنبلّغك هنا أول ما يبدأ التجهيز وأول ما يخرج للتوصيل.',
          url: '/track?code=' + encodeURIComponent(orderId),
          tag: 'gz-' + orderId
        }));
      }
      return json({ ok: true, id: id });
    }

    if (url.pathname === '/api/push/unsubscribe') {
      if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
      let b = null;
      try { b = await request.json(); } catch (e) { b = null; }
      const endpoint = b && b.endpoint ? String(b.endpoint) : '';
      if (!endpoint) return json({ ok: false, error: 'args' }, 400);
      await ensureSchema(env);
      const del = await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run();
      return json({ ok: true, removed: del.meta && del.meta.changes ? del.meta.changes : 0 });
    }

    if (url.pathname === '/api/push/test') {
      if (url.searchParams.get('key') !== SYNC_KEY) return json({ ok: false, error: 'forbidden' }, 403);
      await ensureSchema(env);
      const orderId = String(url.searchParams.get('order') || '').toUpperCase();
      const role = url.searchParams.get('role') === 'admin' ? 'admin' : 'customer';
      const payload = {
        title: url.searchParams.get('title') || (role === 'admin' ? 'تنبيه تجريبي — أوردر جديد' : 'تحديث على أوردرك'),
        body: url.searchParams.get('body') || (role === 'admin' ? 'ده تنبيه تجريبي من المتجر.' : 'ده تنبيه تجريبي من المتجر.'),
        url: role === 'admin' ? '/' : '/track',
        tag: 'test-' + Date.now()
      };
      let sent = 0, last = 0;
      if (role === 'customer' && orderId) {
        const rows = await env.DB.prepare("SELECT * FROM push_subs WHERE role = 'customer' AND order_id = ?").bind(orderId).all();
        for (const s of (rows.results || [])) { last = await sendPush(env, s, payload); sent++; }
      } else {
        const rows = await env.DB.prepare("SELECT * FROM push_subs WHERE role = 'admin'").all();
        for (const s of (rows.results || [])) { last = await sendPush(env, s, payload); sent++; }
      }
      return json({ ok: true, sent: sent, status: last });
    }

    if (url.pathname === '/api/push/dash-check') {
      if (url.searchParams.get('key') !== SYNC_KEY) return json({ ok: false, error: 'forbidden' }, 403);
      const out = { ok: true, has_token: !!env.ADMIN_PUSH_TOKEN,
        env: { upstream: !!env.UPSTREAM, order_token: !!env.ORDER_TOKEN, sync: !!env.SYNC_KEY,
               review: !!env.REVIEW_KEY, vapid_pub: !!env.VAPID_PUBLIC, vapid_priv: !!env.VAPID_PRIVATE } };
      if (url.searchParams.get('send') === '1' && env.ADMIN_PUSH_TOKEN) {
        try {
          const r = await fetch('https://el-ghazaly-admin.pages.dev/api/push/order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: env.ADMIN_PUSH_TOKEN, code: 'GZ-CHECK', total: 0, name: 'check' })
          });
          out.status = r.status;
          out.body = await r.text();
        } catch (e) { out.error = 'fetch'; }
      }
      return json(out);
    }

    if (url.pathname === '/api/push/purge') {
      if (url.searchParams.get('key') !== SYNC_KEY) return json({ ok: false, error: 'forbidden' }, 403);
      await ensureSchema(env);
      if (url.searchParams.get('admins') === '1') {
        // the shop's own alert list stays dormant: the dashboard is the live path
        const a = await env.DB.prepare("DELETE FROM push_subs WHERE role = 'admin'").run();
        return json({ ok: true, admins_removed: a.meta && a.meta.changes ? a.meta.changes : 0 });
      }
      const rows = await env.DB.prepare('SELECT id FROM orders WHERE is_test = 1').all();
      let n = 0;
      for (const r of (rows.results || [])) {
        await env.DB.prepare('DELETE FROM push_subs WHERE order_id = ?').bind(r.id).run();
        await env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(r.id).run();
        n++;
      }
      return json({ ok: true, removed: n });
    }

    return env.ASSETS.fetch(request);
  }
};
