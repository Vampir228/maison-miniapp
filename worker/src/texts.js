// Тексты бота для клиента. Админам всё приходит на русском.

export const TX = {
  ru: {
    welcome: "Bonjour, {name}! 👋\n\n" +
      "Добро пожаловать в <b>MAISON</b> — французские хот-доги 🇫🇷🌭\n" +
      "<i>Good food, good mood!</i>\n\n" +
      "Нажмите «🌭 Открыть меню» — выберите хот-доги, топпинги и оформите заказ прямо в приложении.\n\n" +
      "🌐 Tilni tanlang / Выберите язык 👇",
    friend: "друг",
    open: "🌭 Открыть меню",
    menu_btn: "Меню",
    lang_set: "Язык: русский 🇷🇺",
    fallback: "Меню и заказ — в приложении 👇",
    phone: "Телефон",
    sum: "сум",
    order: "Ваш заказ №{id}",
    delivery: "Доставка",
    geo: "📍 по геолокации",
    pickup: "Самовывоз",
    payment: "Оплата",
    cash: "Наличными",
    card: "Перевод на карту",
    total: "Итого",
    delivery_note: "Стоимость доставки уточнит оператор",
    status: "Статус",
    thanks: "🎉 Спасибо! Мы скоро свяжемся с вами.",
    accepted: "✅ Ваш заказ №{id} принят и уже готовится! 🌭",
    rejected: "😔 К сожалению, заказ №{id} отклонён. Позвоните нам: {phone}",
    done_delivery: "🛵 Заказ №{id} передан курьеру — скоро будет у вас!",
    done_pickup: "🏁 Заказ №{id} готов — можете забирать! Приятного аппетита 🌭",
    st_new: "🆕 Новый", st_accepted: "✅ Принят, готовится",
    st_done: "🏁 Готов / передан", st_rejected: "🚫 Отклонён",
    st_pay_wait: "💳 Ждёт оплату", st_pay_check: "🧾 Чек на проверке",
    pay_info: "💳 <b>Оплата переводом на карту</b>\nПереведите <b>{total}</b> на карту:\n\n<code>{number}</code>\n{holder}\n\n" +
      "После перевода пришлите сюда, в чат, <b>фото или скриншот чека</b> 📎 (или прикрепите его в приложении).",
    receipt_ok: "🧾 Чек к заказу №{id} получен! Менеджер проверит поступление денег и подтвердит заказ.",
    paid: "✅ Оплата по заказу №{id} получена! Заказ принят и уже готовится 🌭",
    nopay: "❌ Оплата по заказу №{id} пока не поступила. Проверьте перевод и пришлите чек ещё раз — или позвоните нам: {phone}",
    e_order: "Заказ не найден",
    e_not_wait: "Этот заказ уже не ждёт оплату",
    e_file: "Пришлите фото или PDF до 10 МБ",
    e_receipt: "Прикрепите чек об оплате",
    e_auth: "Откройте приложение через Telegram",
    e_stale: "Сессия устарела — откройте приложение заново",
    e_empty: "Корзина пуста",
    e_item: "В корзине неизвестная позиция — обновите меню",
    e_name: "Укажите имя",
    e_phone: "Проверьте номер телефона. Пример: +998 97 708 10 80",
    e_address: "Укажите адрес или отправьте геолокацию",
    e_bad: "Неверные данные",
  },
  uz: {
    welcome: "Bonjour, {name}! 👋\n\n" +
      "<b>MAISON</b>ga xush kelibsiz — fransuzcha hot-doglar 🇫🇷🌭\n" +
      "<i>Good food, good mood!</i>\n\n" +
      "«🌭 Menyuni ochish» tugmasini bosing — hot-dog va toppinglarni tanlang, " +
      "buyurtmani ilovaning o'zida rasmiylashtiring.\n\n" +
      "🌐 Tilni tanlang / Выберите язык 👇",
    friend: "do'stim",
    open: "🌭 Menyuni ochish",
    menu_btn: "Menyu",
    lang_set: "Til: o'zbekcha 🇺🇿",
    fallback: "Menyu va buyurtma — ilovada 👇",
    phone: "Telefon",
    sum: "so'm",
    order: "Buyurtmangiz №{id}",
    delivery: "Yetkazib berish",
    geo: "📍 geolokatsiya bo'yicha",
    pickup: "Olib ketish",
    payment: "To'lov",
    cash: "Naqd pul",
    card: "Kartaga o'tkazma",
    total: "Jami",
    delivery_note: "Yetkazib berish narxini operator aniqlashtiradi",
    status: "Holat",
    thanks: "🎉 Rahmat! Tez orada siz bilan bog'lanamiz.",
    accepted: "✅ №{id} buyurtmangiz qabul qilindi va tayyorlanmoqda! 🌭",
    rejected: "😔 Afsuski, №{id} buyurtma rad etildi. Bizga qo'ng'iroq qiling: {phone}",
    done_delivery: "🛵 №{id} buyurtma kuryerga topshirildi — tez orada yetib boradi!",
    done_pickup: "🏁 №{id} buyurtma tayyor — olib ketishingiz mumkin! Yoqimli ishtaha 🌭",
    st_new: "🆕 Yangi", st_accepted: "✅ Qabul qilindi, tayyorlanmoqda",
    st_done: "🏁 Tayyor / topshirildi", st_rejected: "🚫 Rad etildi",
    st_pay_wait: "💳 To'lov kutilmoqda", st_pay_check: "🧾 Chek tekshirilmoqda",
    pay_info: "💳 <b>Kartaga o'tkazma orqali to'lov</b>\n<b>{total}</b> miqdorini kartaga o'tkazing:\n\n<code>{number}</code>\n{holder}\n\n" +
      "O'tkazmadan so'ng shu chatga <b>chekning rasmi yoki skrinshotini</b> yuboring 📎 (yoki ilovada biriktiring).",
    receipt_ok: "🧾 №{id} buyurtma cheki qabul qilindi! Menejer pul tushganini tekshirib, buyurtmani tasdiqlaydi.",
    paid: "✅ №{id} buyurtma uchun to'lov qabul qilindi! Buyurtma tayyorlanmoqda 🌭",
    nopay: "❌ №{id} buyurtma uchun to'lov hali tushmadi. O'tkazmani tekshiring va chekni qayta yuboring — yoki bizga qo'ng'iroq qiling: {phone}",
    e_order: "Buyurtma topilmadi",
    e_not_wait: "Bu buyurtma endi to'lov kutmayapti",
    e_file: "10 MB gacha rasm yoki PDF yuboring",
    e_receipt: "To'lov chekini biriktiring",
    e_auth: "Ilovani Telegram orqali oching",
    e_stale: "Sessiya eskirgan — ilovani qayta oching",
    e_empty: "Savat bo'sh",
    e_item: "Savatda noma'lum mahsulot — menyuni yangilang",
    e_name: "Ismingizni kiriting",
    e_phone: "Telefon raqamini tekshiring. Namuna: +998 97 708 10 80",
    e_address: "Manzilni kiriting yoki geolokatsiyani yuboring",
    e_bad: "Noto'g'ri ma'lumot",
  },
};

export const STATUS_ADMIN = {
  new: "🆕 Новый",
  accepted: "✅ Принят, готовится",
  done: "🏁 Готов / передан",
  rejected: "🚫 Отклонён",
  pay_wait: "💳 Ждёт оплату — чек ещё не прислали",
  pay_check: "🧾 Чек прислан — проверьте поступление денег",
};

export const normLang = l => (l === "uz" ? "uz" : "ru");

export function t(lang, key, vars = {}) {
  const s = TX[normLang(lang)][key] ?? TX.ru[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ""));
}
