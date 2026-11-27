// MAISON — French Hot Dogs. Бот + API для Mini App на Cloudflare Workers (работает 24/7, ПК не нужен).
//
//  POST /tg-webhook   — обновления от Telegram (защищено секретом WEBHOOK_SECRET)
//  POST /setup        — один раз после деплоя: webhook, команды, кнопка «Меню» (тот же секрет в заголовке)
//  GET  /api/menu     — меню для приложения
//  POST /api/order    — новый заказ (проверяется подпись Telegram initData)
//  GET  /api/orders   — заказы текущего клиента
//  POST /api/receipt?id=N — чек об оплате переводом (тело — файл картинки или PDF)
//
// Секреты (wrangler secret put): BOT_TOKEN, WEBHOOK_SECRET, ADMIN_IDS,
//   CARD_NUMBER и CARD_HOLDER — карта для оплаты переводом (не заданы — оплата картой скрыта).
// Переменные (wrangler.toml): WEBAPP_URL — адрес страницы на GitHub Pages.

import { HOTDOGS, TOPPINGS, PHONE, INSTAGRAM } from "./menu.js";
import { t, normLang, STATUS_ADMIN } from "./texts.js";

const INIT_DATA_TTL = 24 * 3600;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/tg-webhook" && request.method === "POST") return await webhook(request, env, ctx);
      if (url.pathname === "/setup" && request.method === "POST") return await setup(request, env);
      if (url.pathname.startsWith("/api/")) {
        if (request.method === "OPTIONS") return cors(env, new Response(null, { status: 204 }));
        return cors(env, await api(url.pathname, request, env, ctx, url));
      }
      if (url.pathname === "/") return new Response("MAISON bot is running 🌭");
      return new Response("Not found", { status: 404 });
    } catch (e) {
      console.error(e.stack || e);
      return cors(env, json({ error: "Server error" }, 500));
    }
  },
};

// ---------- помощники ----------
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

function cors(env, res) {
  const origin = new URL(env.WEBAPP_URL).origin;
  const r = new Response(res.body, res);
  r.headers.set("Access-Control-Allow-Origin", origin);
  r.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  r.headers.set("Access-Control-Allow-Headers", "Content-Type, X-Init-Data, X-Lang");
  r.headers.set("Access-Control-Max-Age", "86400");
  r.headers.set("Vary", "Origin");
  return r;
}

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (n, lang = "ru") => n.toLocaleString("ru-RU").replace(/[  ]/g, " ").replace(/,/g, " ") + " " + t(lang, "sum");
const unitPrice = (item, top) => HOTDOGS[item].price + top.reduce((s, k) => s + TOPPINGS[k].price, 0);
const cartTotal = items => items.reduce((s, e) => s + unitPrice(e.item, e.top) * e.qty, 0);
const topName = (k, lang) => TOPPINGS[k][lang === "uz" ? "name_uz" : "name"];
const adminIds = env => (String(env.ADMIN_IDS || "").match(/-?\d+/g) || []).map(Number);
const appUrl = (env, lang) => `${env.WEBAPP_URL.replace(/\/$/, "")}/?lang=${normLang(lang)}`;

function nowTashkent() {
  return new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
}

/** Запрос к Telegram с файлом (multipart). */
async function tgForm(env, method, fields, fileField, file, filename) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, typeof v === "object" ? JSON.stringify(v) : String(v));
  fd.append(fileField, file, filename);
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: "POST", body: fd });
  const data = await r.json();
  if (!data.ok) console.warn(`${method} failed: ${data.description}`);
  return data;
}

const cardInfo = env => env.CARD_NUMBER ? { number: String(env.CARD_NUMBER).trim(), holder: String(env.CARD_HOLDER || "").trim() } : null;
const payInfo = (env, o) => {
  const c = cardInfo(env);
  return c ? t(o.lang, "pay_info", { total: fmt(o.total, o.lang), number: esc(c.number), holder: esc(c.holder) }) : "";
};

async function tg(env, method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json();
  if (!data.ok) console.warn(`${method} failed: ${data.description}`);
  return data;
}

function safeEqual(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

// ---------- язык клиента ----------
async function getLang(env, user) {
  const row = await env.DB.prepare("SELECT lang FROM users WHERE user_id = ?").bind(user.id).first();
  if (row) return normLang(row.lang);
  return (user.language_code || "").startsWith("uz") ? "uz" : "ru";
}

async function setLang(env, userId, lang) {
  await env.DB.prepare("INSERT INTO users (user_id, lang) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET lang = excluded.lang")
    .bind(userId, normLang(lang)).run();
}

// ---------- текст заказа ----------
function lineText(e, lang) {
  const extra = e.top.length ? " + " + e.top.map(k => topName(k, lang).toLowerCase()).join(", ") : "";
  const price = unitPrice(e.item, e.top);
  return `<b>${HOTDOGS[e.item].name}</b>${extra}\n    ${e.qty} × ${fmt(price, lang)} = <b>${fmt(price * e.qty, lang)}</b>`;
}

function orderText(o, forAdmin = false) {
  const lang = forAdmin ? "ru" : normLang(o.lang);
  const p = [forAdmin ? `🧾 <b>Заказ №${o.id}</b> · Mini App` : `🧾 <b>${t(lang, "order", { id: o.id })}</b>`, ""];
  p.push(`👤 ${esc(o.name)}`, `📱 ${esc(o.phone)}`);
  if (forAdmin) {
    const uname = o.username ? `@${o.username}` : "профиль";
    const langName = o.lang === "uz" ? "🇺🇿 узбекский" : "🇷🇺 русский";
    p.push(`🔗 <a href="tg://user?id=${o.user_id}">${esc(uname)}</a> · ${langName}`);
  }
  if (o.delivery) {
    p.push(`🚗 ${t(lang, "delivery")}: ${esc(o.address || t(lang, "geo"))}`);
    if (forAdmin && o.location) {
      const [lat, lon] = o.location;
      p.push(`🗺 <a href="https://maps.google.com/?q=${lat},${lon}">Открыть на карте</a>`);
    }
  } else p.push(`🏃 ${t(lang, "pickup")}`);
  p.push(`💳 ${t(lang, "payment")}: ${t(lang, o.payment_key)}`);
  if (o.comment) p.push(`💬 ${esc(o.comment)}`);
  p.push("", o.items.map(e => "• " + lineText(e, lang)).join("\n"), "", `💰 <b>${t(lang, "total")}: ${fmt(o.total, lang)}</b>`);
  if (o.delivery) p.push(`<i>${t(lang, "delivery_note")}</i>`);
  p.push("", `${t(lang, "status")}: <b>${forAdmin ? STATUS_ADMIN[o.status] : t(lang, "st_" + o.status)}</b>`);
  return p.join("\n");
}

function adminKb(o) {
  const reject = { text: "🚫 Отклонить заказ", callback_data: `adm:rejected:${o.id}` };
  if (o.status === "pay_wait") return { inline_keyboard: [
    [{ text: "✅ Деньги пришли — принять", callback_data: `adm:paid:${o.id}` }], [reject]] };
  if (o.status === "pay_check") return { inline_keyboard: [
    [{ text: "✅ Деньги пришли — принять", callback_data: `adm:paid:${o.id}` }],
    [{ text: "❌ Денег нет", callback_data: `adm:nopay:${o.id}` }], [reject]] };
  if (o.status === "new") return { inline_keyboard: [[
    { text: "✅ Принять", callback_data: `adm:accepted:${o.id}` },
    { text: "🚫 Отклонить", callback_data: `adm:rejected:${o.id}` },
  ]] };
  if (o.status === "accepted") return { inline_keyboard: [[{ text: "🏁 Готов / передан курьеру", callback_data: `adm:done:${o.id}` }]] };
  return { inline_keyboard: [] };
}

async function loadOrder(env, id) {
  const row = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
  return row ? { ...JSON.parse(row.data), id: row.id, user_id: row.user_id, status: row.status, created: row.created } : null;
}

// ---------- Telegram webhook ----------
async function webhook(request, env, ctx) {
  if (!safeEqual(request.headers.get("X-Telegram-Bot-Api-Secret-Token"), env.WEBHOOK_SECRET)) {
    return new Response("forbidden", { status: 403 });
  }
  const update = await request.json();
  ctx.waitUntil(handleUpdate(env, update).catch(e => console.error("update failed", e.stack || e)));
  return new Response("ok");
}

function startView(env, user, lang) {
  return {
    caption: t(lang, "welcome", { name: esc(user.first_name || t(lang, "friend")) }),
    reply_markup: { inline_keyboard: [
      [{ text: t(lang, "open"), web_app: { url: appUrl(env, lang) } }],
      [
        { text: (lang === "ru" ? "✅ " : "") + "🇷🇺 Русский", callback_data: "lang:ru" },
        { text: (lang === "uz" ? "✅ " : "") + "🇺🇿 O'zbekcha", callback_data: "lang:uz" },
      ],
    ] },
  };
}

async function handleUpdate(env, update) {
  if (update.message) {
    const msg = update.message, user = msg.from, chat_id = msg.chat.id;
    if (!user || msg.chat.type !== "private") return;
    const text = (msg.text || "").trim();
    const cmd = text.startsWith("/") ? text.split(/[\s@]/)[0].toLowerCase() : null;
    if (cmd === "/start" || cmd === "/lang") {
      const lang = await getLang(env, user);
      return tg(env, "sendPhoto", { chat_id, photo: `${env.WEBAPP_URL.replace(/\/$/, "")}/img/welcome.jpg`,
        parse_mode: "HTML", ...startView(env, user, lang) });
    }
    if (cmd === "/myid") {
      return tg(env, "sendMessage", { chat_id, parse_mode: "HTML", text: `Ваш Telegram ID: <code>${user.id}</code>` });
    }
    if (cmd === "/contacts") {
      const lang = await getLang(env, user);
      return tg(env, "sendMessage", { chat_id, parse_mode: "HTML", disable_web_page_preview: true,
        text: `📞 <b>MAISON — French Hot Dogs</b>\n\n${t(lang, "phone")}: ${PHONE}\n` +
              `Instagram: <a href="https://instagram.com/${INSTAGRAM}">@${INSTAGRAM}</a>` });
    }
    if (msg.contact || msg.web_app_data) return; // контакт из «Взять из Telegram» в приложении
    const lang = await getLang(env, user);
    if (msg.photo || msg.document) {
      const row = await env.DB.prepare("SELECT id FROM orders WHERE user_id = ? AND status IN ('pay_wait','pay_check') ORDER BY id DESC LIMIT 1")
        .bind(user.id).first();
      if (row) return receiptFromChat(env, row.id, msg);
    }
    return tg(env, "sendMessage", { chat_id, text: t(lang, "fallback"),
      reply_markup: { inline_keyboard: [[{ text: t(lang, "open"), web_app: { url: appUrl(env, lang) } }]] } });
  }

  if (update.callback_query) {
    const cb = update.callback_query, data = cb.data || "", user = cb.from;
    if (data.startsWith("lang:")) {
      const lang = normLang(data.slice(5));
      await setLang(env, user.id, lang);
      await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: t(lang, "lang_set") });
      const v = startView(env, user, lang);
      if (cb.message) await tg(env, "editMessageCaption", { chat_id: cb.message.chat.id, message_id: cb.message.message_id,
        parse_mode: "HTML", caption: v.caption, reply_markup: v.reply_markup });
      return tg(env, "setChatMenuButton", { chat_id: user.id,
        menu_button: { type: "web_app", text: t(lang, "menu_btn"), web_app: { url: appUrl(env, lang) } } });
    }
    if (data.startsWith("adm:")) return adminAction(env, cb);
    return tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
  }
}

const ADMIN_ACTIONS = {
  accepted: { to: "accepted", from: ["new"] },
  rejected: { to: "rejected", from: ["new", "pay_wait", "pay_check"] },
  done: { to: "done", from: ["accepted"] },
  paid: { to: "accepted", from: ["pay_wait", "pay_check"], answer: "💰 Оплата подтверждена, заказ принят" },
  nopay: { to: "pay_wait", from: ["pay_check"], answer: "Клиенту написали, что денег нет" },
};

async function adminAction(env, cb) {
  const answer = (text, alert = false) => tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text, show_alert: alert });
  if (!adminIds(env).includes(cb.from.id)) return answer("Нет доступа", true);
  const [, action, idStr] = cb.data.split(":");
  const act = Object.hasOwn(ADMIN_ACTIONS, action) ? ADMIN_ACTIONS[action] : null;
  if (!act) return answer("Неизвестное действие", true);
  const status = act.to, allowedFrom = act.from;
  // атомарно: статус меняется, только если заказ ещё в нужном состоянии (два админа не нажмут одновременно)
  const res = await env.DB.prepare(
    `UPDATE orders SET status = ? WHERE id = ? AND status IN (${allowedFrom.map(() => "?").join(",")})`
  ).bind(status, Number(idStr), ...allowedFrom).run();
  const o = await loadOrder(env, Number(idStr));
  if (!o) return answer("Заказ не найден", true);
  if (!res.meta.changes) return answer(`Уже: ${STATUS_ADMIN[o.status]}`, true);
  await answer(act.answer || STATUS_ADMIN[status]);

  const who = esc(cb.from.first_name || "админ");
  const text = orderText(o, true) + `\n<i>— ${who}</i>`;
  for (const [chat_id, message_id] of o.admin_msgs || []) {
    await tg(env, "editMessageText", { chat_id, message_id, text, parse_mode: "HTML", reply_markup: adminKb(o) });
  }
  await updateReceiptMsgs(env, o, `\n<i>— ${who}</i>`);
  const lang = normLang(o.lang);
  const notice = status === "done"
    ? t(lang, o.delivery ? "done_delivery" : "done_pickup", { id: o.id })
    : t(lang, ["paid", "nopay"].includes(action) ? action : status, { id: o.id, phone: PHONE });
  await tg(env, "sendMessage", { chat_id: o.user_id, text: notice });
}

// ---------- чеки об оплате ----------
const receiptCaption = o =>
  `🧾 <b>Чек к заказу №${o.id}</b>\nСумма заказа: <b>${fmt(o.total)}</b>\n👤 ${esc(o.name)} · ${esc(o.phone)}\n` +
  `Статус: <b>${STATUS_ADMIN[o.status]}</b>`;

async function updateReceiptMsgs(env, o, suffix = "") {
  for (const [chat_id, message_id] of o.receipt_msgs || []) {
    await tg(env, "editMessageCaption", { chat_id, message_id, caption: receiptCaption(o) + suffix, parse_mode: "HTML",
      reply_markup: adminKb(o) });
  }
}

/** Ставит заказу «чек на проверке», рассылает чек админам (send(aid, caption, kb) → ответ Telegram), сообщает клиенту. */
async function deliverReceipt(env, id, send) {
  const res = await env.DB.prepare("UPDATE orders SET status = 'pay_check' WHERE id = ? AND status IN ('pay_wait','pay_check')")
    .bind(id).run();
  if (!res.meta.changes) return false;
  const o = await loadOrder(env, id);
  // со старых чеков по этому заказу убираем кнопки — админ жмёт на свежем
  for (const [chat_id, message_id] of o.receipt_msgs || []) {
    await tg(env, "editMessageReplyMarkup", { chat_id, message_id, reply_markup: { inline_keyboard: [] } });
  }
  const msgs = [];
  for (const aid of adminIds(env)) {
    const m = await send(aid, receiptCaption(o), adminKb(o));
    if (m.ok) msgs.push([aid, m.result.message_id]);
  }
  for (const [chat_id, message_id] of o.admin_msgs || []) {
    await tg(env, "editMessageText", { chat_id, message_id, text: orderText(o, true), parse_mode: "HTML",
      disable_web_page_preview: true, reply_markup: adminKb(o) });
  }
  const { id: _id, user_id, status, created, ...data } = o;
  data.receipt_msgs = msgs;
  await env.DB.prepare("UPDATE orders SET data = ? WHERE id = ?").bind(JSON.stringify(data), id).run();
  await tg(env, "sendMessage", { chat_id: user_id, text: t(o.lang, "receipt_ok", { id }) });
  return true;
}

function receiptFromChat(env, id, msg) {
  return deliverReceipt(env, id, (aid, caption, reply_markup) => tg(env, "copyMessage", {
    chat_id: aid, from_chat_id: msg.chat.id, message_id: msg.message_id, caption, parse_mode: "HTML", reply_markup }));
}

async function apiReceipt(request, env, url) {
  const lang = normLang(request.headers.get("X-Lang"));
  const user = await authUser(env, request.headers.get("X-Init-Data"), lang);
  const id = Number(url.searchParams.get("id"));
  const row = await env.DB.prepare("SELECT user_id, status FROM orders WHERE id = ?").bind(id || 0).first();
  if (!row || row.user_id !== user.id) throw new ApiError(t(lang, "e_order"), 404);
  if (!["pay_wait", "pay_check"].includes(row.status)) throw new ApiError(t(lang, "e_not_wait"), 409);
  const type = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  const isPhoto = ["image/jpeg", "image/png", "image/webp"].includes(type);
  if (!isPhoto && !type.startsWith("image/") && type !== "application/pdf") throw new ApiError(t(lang, "e_file"));
  const buf = await request.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > 10 * 1024 * 1024) throw new ApiError(t(lang, "e_file"));
  const file = new Blob([buf], { type });
  const ext = type === "application/pdf" ? "pdf" : (type.split("/")[1] || "jpg").replace(/[^a-z0-9]/g, "");
  const ok = await deliverReceipt(env, id, (aid, caption, reply_markup) => isPhoto
    ? tgForm(env, "sendPhoto", { chat_id: aid, caption, parse_mode: "HTML", reply_markup }, "photo", file, `receipt_${id}.${ext}`)
    : tgForm(env, "sendDocument", { chat_id: aid, caption, parse_mode: "HTML", reply_markup }, "document", file, `receipt_${id}.${ext}`));
  if (!ok) throw new ApiError(t(lang, "e_not_wait"), 409);
  return json({ ok: true, status: "pay_check" });
}

// ---------- API для Mini App ----------
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? new TextEncoder().encode(key) : key,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("");

/** Проверяет подпись initData (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app). */
async function authUser(env, initData, lang) {
  const fail = key => { throw new ApiError(t(lang, key), 401); };
  const params = new URLSearchParams(initData || "");
  const hash = params.get("hash");
  if (!hash) fail("e_auth");
  params.delete("hash");
  const check = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = await hmac("WebAppData", env.BOT_TOKEN);
  if (!safeEqual(hex(await hmac(secret, check)), hash)) fail("e_auth");
  const authDate = Number(params.get("auth_date") || 0);
  if (Date.now() / 1000 - authDate > INIT_DATA_TTL) fail("e_stale");
  let user;
  try { user = JSON.parse(params.get("user") || "null"); } catch { user = null; }
  if (!user || !user.id) fail("e_auth");
  return user;
}

class ApiError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

async function api(path, request, env, ctx, url) {
  try {
    if (path === "/api/menu" && request.method === "GET") return apiMenu(env);
    if (path === "/api/receipt" && request.method === "POST") return await apiReceipt(request, env, url);
    if (path === "/api/order" && request.method === "POST") return await apiOrder(request, env, ctx);
    if (path === "/api/orders" && request.method === "GET") return await apiOrders(request, env);
    return json({ error: "Not found" }, 404);
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    throw e;
  }
}

function apiMenu(env) {
  return json({
    hotdogs: Object.entries(HOTDOGS).map(([key, v]) => ({ key, ...v, img: `img/${key}.jpg` })),
    toppings: Object.entries(TOPPINGS).map(([key, v]) => ({ key, ...v })),
    phone: PHONE,
    instagram: INSTAGRAM,
    card: cardInfo(env),
  });
}

function cleanItems(raw, lang) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 30) throw new ApiError(t(lang, "e_empty"));
  const items = [];
  for (const e of raw) {
    if (!e || typeof e !== "object" || !Object.hasOwn(HOTDOGS, e.item)) throw new ApiError(t(lang, "e_item"));
    const top = [...new Set((Array.isArray(e.top) ? e.top : []).filter(k => Object.hasOwn(TOPPINGS, k)))].sort();
    let qty = parseInt(e.qty, 10);
    qty = Number.isFinite(qty) ? Math.max(1, Math.min(50, qty)) : 1;
    const same = items.find(x => x.item === e.item && x.top.join() === top.join());
    if (same) same.qty = Math.min(50, same.qty + qty);
    else items.push({ item: e.item, qty, top });
  }
  return items;
}

function cleanPhone(raw, lang) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) throw new ApiError(t(lang, "e_phone"));
  return digits.length > 9 ? "+" + digits : "+998" + digits;
}

async function apiOrder(request, env, ctx) {
  let body;
  try { body = await request.json(); } catch { throw new ApiError(t("ru", "e_bad")); }
  const lang = normLang(body.lang);
  const user = await authUser(env, body.initData, lang);

  const items = cleanItems(body.items, lang);
  const name = String(body.name || "").trim().slice(0, 64);
  if (!name) throw new ApiError(t(lang, "e_name"));
  const phone = cleanPhone(body.phone, lang);
  const delivery = !!body.delivery;
  const address = delivery ? (String(body.address || "").trim().slice(0, 300) || null) : null;
  let location = null;
  if (delivery && Array.isArray(body.location) && body.location.length === 2) {
    const [lat, lon] = body.location.map(Number);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) location = [+lat.toFixed(6), +lon.toFixed(6)];
  }
  if (delivery && !address && !location) throw new ApiError(t(lang, "e_address"));

  const o = {
    username: user.username || null,
    name, phone, delivery, address, location,
    payment_key: body.payment === "card" && cardInfo(env) ? "card" : "cash",
    comment: String(body.comment || "").trim().slice(0, 500) || null,
    items,
    total: cartTotal(items),
    lang,
    admin_msgs: [],
  };
  const created = nowTashkent();
  const status = o.payment_key === "card" ? "pay_wait" : "new";
  const row = await env.DB.prepare("INSERT INTO orders (user_id, status, created, data) VALUES (?, ?, ?, ?) RETURNING id")
    .bind(user.id, status, created, JSON.stringify(o)).first();
  Object.assign(o, { id: row.id, user_id: user.id, status, created });
  await setLang(env, user.id, lang);
  ctx.waitUntil(dispatchOrder(env, o).catch(e => console.error("dispatch failed", e.stack || e)));
  return json({ id: o.id, total: o.total, status });
}

async function dispatchOrder(env, o) {
  for (const aid of adminIds(env)) {
    const m = await tg(env, "sendMessage", { chat_id: aid, text: orderText(o, true), parse_mode: "HTML",
      disable_web_page_preview: true, reply_markup: adminKb(o) });
    if (m.ok) {
      o.admin_msgs.push([aid, m.result.message_id]);
      if (o.location) await tg(env, "sendLocation", { chat_id: aid, latitude: o.location[0], longitude: o.location[1],
        reply_parameters: { message_id: m.result.message_id } });
    }
  }
  if (!o.admin_msgs.length) console.warn(`Заказ №${o.id} никому не доставлен — проверьте ADMIN_IDS`);
  const { id, user_id, status, created, ...data } = o;
  await env.DB.prepare("UPDATE orders SET data = ? WHERE id = ?").bind(JSON.stringify(data), id).run();
  await tg(env, "sendMessage", { chat_id: user_id, parse_mode: "HTML", disable_web_page_preview: true,
    text: orderText(o) + "\n\n" + (o.status === "pay_wait" ? payInfo(env, o) : t(o.lang, "thanks")) });
}

async function apiOrders(request, env) {
  const lang = normLang(request.headers.get("X-Lang"));
  const user = await authUser(env, request.headers.get("X-Init-Data"), lang);
  const { results } = await env.DB.prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 10")
    .bind(user.id).all();
  return json({ orders: results.map(r => {
    const d = JSON.parse(r.data);
    return { id: r.id, created: r.created, status: r.status, total: d.total, delivery: d.delivery, payment: d.payment_key,
      items: d.items.map(e => ({ item: e.item, qty: e.qty, top: e.top })) };
  }) });
}

// ---------- первичная настройка ----------
async function setup(request, env) {
  if (!safeEqual(request.headers.get("X-Setup-Secret"), env.WEBHOOK_SECRET)) return new Response("forbidden", { status: 403 });
  const base = new URL(request.url).origin;
  const out = {};
  out.webhook = await tg(env, "setWebhook", { url: `${base}/tg-webhook`, secret_token: env.WEBHOOK_SECRET,
    allowed_updates: ["message", "callback_query"], drop_pending_updates: false });
  out.menu = await tg(env, "setChatMenuButton", { menu_button: { type: "web_app", text: "Меню", web_app: { url: env.WEBAPP_URL } } });
  out.cmd_ru = await tg(env, "setMyCommands", { commands: [
    { command: "start", description: "Открыть MAISON" },
    { command: "lang", description: "Язык / Til" },
    { command: "contacts", description: "Контакты" },
  ] });
  out.cmd_uz = await tg(env, "setMyCommands", { language_code: "uz", commands: [
    { command: "start", description: "MAISON'ni ochish" },
    { command: "lang", description: "Til / Язык" },
    { command: "contacts", description: "Kontaktlar" },
  ] });
  // у тех, кто выбирал язык, своя кнопка «Меню» — переводим её на новый адрес
  const { results } = await env.DB.prepare("SELECT user_id, lang FROM users").all();
  for (const u of results) {
    await tg(env, "setChatMenuButton", { chat_id: u.user_id,
      menu_button: { type: "web_app", text: t(u.lang, "menu_btn"), web_app: { url: appUrl(env, u.lang) } } });
  }
  out.users_updated = results.length;
  return json(out);
}
