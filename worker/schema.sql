-- База D1 для бота MAISON. Применяется командой из README.
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created TEXT NOT NULL,
  data TEXT NOT NULL            -- JSON: имя, телефон, адрес, позиции, сумма, язык, сообщения админам
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);

CREATE TABLE IF NOT EXISTS users (
  user_id INTEGER PRIMARY KEY,
  lang TEXT NOT NULL            -- 'ru' | 'uz'
);
