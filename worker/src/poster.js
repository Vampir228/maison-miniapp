// Poster POS: заказы из бота приходят на кассу как онлайн-заказы.
// Документация: https://dev.joinposter.com/docs/v3/web/incomingOrders/createIncomingOrder
//
// Секреты (wrangler secret put): POSTER_TOKEN — «Личная интеграция» из админки Poster (Доступ → Интеграции);
// POSTER_SPOT_ID — номер заведения, необязательно (по умолчанию первое заведение аккаунта).
// Без POSTER_TOKEN интеграция выключена, бот работает как раньше.
//
// Хот-доги и топпинги ищутся в меню Poster по названию (как в menu.js). Топпинг ищется сначала среди
// модификаторов тех. карты хот-дога, потом как отдельный товар. Что не нашлось — уходит в комментарий заказа,
// чтобы кассир добавил вручную. Сопоставление меню кэшируется в D1 на 6 часов (/poster обновляет сразу).

import { HOTDOGS, TOPPINGS } from "./menu.js";

const API = "https://joinposter.com/api/";
const MAP_TTL_MS = 6 * 3600 * 1000;
// Упаковка, которая бесплатно добавляется к каждому заказу на кассе (название товара в Poster)
const PACKAGING = ["kraft paket", "крафт пакет"];

export const posterEnabled = env => !!String(env.POSTER_TOKEN || "").trim();

const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[\s\-]+/g, " ").trim();
const topNames = tp => [tp.name, tp.name_uz, ...(tp.poster || [])].map(norm);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasWord = (hay, word) => new RegExp(`(^|[^\\p{L}\\p{N}])${escRe(word)}($|[^\\p{L}\\p{N}])`, "u").test(hay);

async function call(env, method, { params = {}, body } = {}) {
  const q = new URLSearchParams({ token: String(env.POSTER_TOKEN).trim(), format: "json", ...params });
  const base = env.POSTER_API_BASE || API; // POSTER_API_BASE — только для локальной проверки с поддельным Poster
  const r = await fetch(`${base}${method}?${q}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  let data;
  try { data = await r.json(); } catch { throw new Error(`${method}: HTTP ${r.status}`); }
  if (data && data.error) throw new Error(`${method}: ${data.error.message || JSON.stringify(data.error)} (код ${data.error.code})`);
  if (!data || !("response" in data)) throw new Error(`${method}: неожиданный ответ`);
  return data.response;
}

// ---------- кэш сопоставления меню ----------
let kvReady = false;
async function kv(env) {
  if (!kvReady) {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated INTEGER NOT NULL)").run();
    kvReady = true;
  }
  return env.DB;
}

/** Загружает меню из Poster и сопоставляет с menu.js. */
export async function posterSync(env) {
  let spotId = Number(String(env.POSTER_SPOT_ID || "").trim()) || null;
  const spots = [];
  try {
    for (const s of await call(env, "access.getSpots")) spots.push({ id: Number(s.spot_id), name: s.spot_name || s.name || "" });
  } catch (e) { console.warn(e.message); }
  if (!spotId) spotId = spots[0]?.id || 1;

  const products = (await call(env, "menu.getProducts")).filter(p => String(p.hidden ?? "0") !== "1");
  const named = products.map(p => [norm(p.product_name), p]);
  const priceAt = p => {
    const s = (p.spots || []).find(x => Number(x.spot_id) === spotId) || (p.spots || [])[0];
    const v = s ? Number(s.price) : Number(typeof p.price === "object" ? Object.values(p.price || {})[0] : p.price);
    return Number.isFinite(v) ? Math.round(v / 100) : null; // цены Poster — в копейках (тийинах)
  };

  const dogs = {};
  for (const [key, h] of Object.entries(HOTDOGS)) {
    const n = norm(h.name);
    const aliases = [h.name, ...(h.poster || [])].map(norm);
    const exact = named.filter(([pn]) => aliases.includes(pn)).map(([, p]) => p);
    const part = named.filter(([pn]) => hasWord(pn, n)).map(([, p]) => p)
      .sort((a, b) => a.product_name.length - b.product_name.length);
    const p = exact[0] || part[0];
    if (!p) continue;
    const mods = {};
    for (const g of p.group_modifications || []) {
      if (String(g.is_deleted ?? "0") === "1") continue;
      for (const m of g.modifications || []) {
        const mn = norm(m.name);
        for (const [tk, tp] of Object.entries(TOPPINGS)) {
          if (!mods[tk] && topNames(tp).some(n => mn.includes(n))) mods[tk] = Number(m.dish_modification_id);
        }
      }
    }
    dogs[key] = { id: Number(p.product_id), name: p.product_name, price: priceAt(p), mods };
  }
  const toppings = {};
  for (const [tk, tp] of Object.entries(TOPPINGS)) {
    const p = named.find(([pn]) => topNames(tp).includes(pn));
    if (p) toppings[tk] = { id: Number(p[1].product_id), name: p[1].product_name, price: priceAt(p[1]) };
  }
  const pack = named.find(([pn]) => PACKAGING.includes(pn));
  const packaging = pack ? { id: Number(pack[1].product_id), name: pack[1].product_name } : null;
  const map = { spotId, spots, dogs, toppings, packaging, synced: Date.now() };
  await (await kv(env)).prepare("INSERT INTO kv (key, value, updated) VALUES ('poster_map', ?, ?) " +
    "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated = excluded.updated").bind(JSON.stringify(map), map.synced).run();
  return map;
}

async function posterMap(env) {
  const row = await (await kv(env)).prepare("SELECT value, updated FROM kv WHERE key = 'poster_map'").first();
  if (row && Date.now() - row.updated < MAP_TTL_MS) return JSON.parse(row.value);
  return posterSync(env);
}

/** Названия товаров и модификаторов в Poster — чтобы понять, как там называются топпинги. */
export async function posterNames(env) {
  const products = (await call(env, "menu.getProducts")).filter(p => String(p.hidden ?? "0") !== "1");
  return products.map(p => ({
    name: p.product_name,
    id: Number(p.product_id),
    category: p.category_name || "",
    price: (p.spots || []).map(x => Math.round(Number(x.price) / 100)),
    photo: p.photo_origin || p.photo || "",
    mods: (p.group_modifications || []).flatMap(g => (g.modifications || []).map(m => `${g.name || "группа"}: ${m.name}`)),
    variants: (p.modifications || []).map(m => m.modificator_name || m.name || ""),
  }));
}

/** Отчёт для админа: что из меню бота нашлось в Poster и совпадают ли цены. */
export function posterReport(map) {
  const fmt = n => (n == null ? "?" : n.toLocaleString("ru-RU").replace(/[  ]/g, " "));
  const L = [`🧾 <b>Poster</b> — заведение #${map.spotId}` +
    (map.spots.length > 1 ? ` (всего ${map.spots.length}: ${map.spots.map(s => `#${s.id} ${s.name}`).join(", ")})` : ""), "", "<b>Меню</b>"];
  for (const [key, h] of Object.entries(HOTDOGS)) {
    const d = map.dogs[key];
    if (!d) { L.push(`❌ ${h.name} — нет в меню Poster`); continue; }
    const price = d.price != null && d.price !== h.price ? ` ⚠️ цена в Poster ${fmt(d.price)}, в боте ${fmt(h.price)}` : "";
    L.push(`✅ ${h.name} → «${d.name}»${price}`);
  }
  L.push("", "<b>Топпинги</b>");
  for (const [tk, tp] of Object.entries(TOPPINGS)) {
    const asMod = Object.entries(map.dogs).filter(([, d]) => d.mods[tk]).map(([k]) => HOTDOGS[k].name);
    if (asMod.length) L.push(`✅ ${tp.name} — модификатор у ${asMod.join(", ")}`);
    else if (map.toppings[tk]) L.push(`✅ ${tp.name} — отдельный товар «${map.toppings[tk].name}»`);
    else L.push(`⚠️ ${tp.name} — не найден, будет в комментарии к заказу`);
  }
  L.push("", map.packaging ? `📦 К каждому заказу бесплатно: «${map.packaging.name}»` : "⚠️ Крафт-пакет не найден в Poster — к заказам не добавляется");
  L.push("", "<i>Совпадение ищется по названию. Переименуйте товар в Poster так же, как в боте, и нажмите /poster ещё раз.</i>");
  return L.join("\n");
}

function buildProducts(map, items) {
  const products = [], missing = [];
  for (const e of items) {
    const name = HOTDOGS[e.item]?.name || e.item;
    const d = map.dogs[e.item];
    if (!d) {
      missing.push(`${name}${e.top.length ? " + " + e.top.map(k => TOPPINGS[k]?.name || k).join(", ") : ""} ×${e.qty}`);
      continue;
    }
    const line = { product_id: d.id, count: e.qty };
    products.push(line);
    const mods = [];
    for (const k of e.top) {
      if (d.mods[k]) mods.push({ m: d.mods[k], a: 1 });
      else if (map.toppings[k]) products.push({ product_id: map.toppings[k].id, count: e.qty });
      else missing.push(`${TOPPINGS[k]?.name || k} к ${name} ×${e.qty}`);
    }
    // модификаторы тех. карты — JSON-строка, отсортированная по «m» (требование Poster)
    if (mods.length) line.modification = JSON.stringify(mods.sort((a, b) => a.m - b.m));
  }
  return { products, missing };
}

/** Создаёт онлайн-заказ на кассе. Возвращает { id } или бросает ошибку с понятным текстом. */
export async function posterCreateOrder(env, o, { paid = false } = {}) {
  const map = await posterMap(env);
  const { products, missing } = buildProducts(map, o.items);
  if (!products.length) throw new Error("ни одна позиция не найдена в меню Poster — проверьте /poster");
  if (map.packaging) products.push({ product_id: map.packaging.id, count: 1, price: 0 }); // крафт-пакет — бесплатно
  const comment = [`Telegram-бот, заказ №${o.id}`,
    paid ? "ОПЛАЧЕНО переводом на карту (проверено менеджером)" : "Оплата наличными"];
  if (o.comment) comment.push(`Комментарий: ${o.comment}`);
  if (missing.length) comment.push("ДОБАВИТЬ ВРУЧНУЮ: " + missing.join("; "));
  const body = {
    spot_id: map.spotId,
    phone: o.phone,
    first_name: o.name,
    service_mode: o.delivery ? 3 : 2,
    products,
    comment: comment.join(". "),
    skip_phone_validation: true,
  };
  if (o.delivery) {
    const addr = { address1: o.address || "" };
    if (o.location) {
      [addr.lat, addr.lng] = o.location;
      addr.comment = `https://maps.google.com/?q=${o.location[0]},${o.location[1]}`;
    }
    body.client_address = addr;
  }
  const resp = await call(env, "incomingOrders.createIncomingOrder", { body });
  return { id: Number(resp.incoming_order_id), missing: missing.length };
}
