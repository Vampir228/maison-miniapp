# MAISON — French Hot Dogs · Telegram Mini App (облако, 24/7)

- `docs/` — страница приложения, публикуется на **GitHub Pages**: https://vampir228.github.io/maison-miniapp/
- `worker/` — бот и API на **Cloudflare Workers** (база заказов — Cloudflare D1): https://maison-bot.maison-bot.workers.dev

ПК для работы не нужен. Токен бота и ID админов хранятся в секретах Cloudflare, в репозитории их нет.

## Изменить меню или цены
1. Поправьте `worker/src/menu.js`.
2. В папке `worker`: `npx wrangler deploy`.

## Изменить внешний вид
Правьте `docs/index.html`, затем `git commit` и `git push` — GitHub Pages обновится за минуту.

## Оплата переводом на карту
Клиент выбирает «💳 На карту», видит номер карты и сумму, переводит деньги и **обязательно прикрепляет чек** —
без чека кнопка «Заказать» не сработает. Админу приходит заказ и чек с кнопками «✅ Деньги пришли — принять» /
«❌ Денег нет» / «🚫 Отклонить». Если нажать «Денег нет», клиент может прислать новый чек в приложении или фото в чат бота.
Номер карты хранится в секретах Cloudflare (в репозитории его нет). Сменить карту (в папке `worker`):
`npx wrangler secret put CARD_NUMBER` и `npx wrangler secret put CARD_HOLDER`.
Удалить `CARD_NUMBER` (`npx wrangler secret delete CARD_NUMBER`) — оплата картой пропадёт из приложения.

## Статистика продаж
Админам в боте доступна команда **/stats**: сколько продано каждого хот-дога и топпингов, выручка, средний чек,
наличные / карта, доставка / самовывоз — за сегодня, вчера, 7 дней, 30 дней или всё время.
В выручку попадают только принятые и выполненные заказы (без стоимости доставки).

## Сменить токен бота
1. `npx wrangler secret put BOT_TOKEN` (в папке `worker`), вставьте новый токен.
2. Повторите настройку webhook:
   `curl -X POST https://maison-bot.maison-bot.workers.dev/setup -H "X-Setup-Secret: <WEBHOOK_SECRET>"`
   (секрет лежит в `worker/.webhook_secret` на ПК, в репозиторий он не попадает).

## Заказы и логи
- Заказы: Cloudflare → Storage & Databases → D1 → `maison` → таблица `orders`.
- Логи: Cloudflare → Workers → `maison-bot` → Logs.

Poster POS в облачной версии пока не подключён.
