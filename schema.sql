-- Схема D1 для заявок на бронирование KOHIHOT / SMART-STOP 24/7
-- Применить: wrangler d1 execute kohihot-bookings --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  checkin TEXT NOT NULL,
  checkout TEXT NOT NULL,
  nights INTEGER NOT NULL,
  guests TEXT NOT NULL,
  room_type TEXT NOT NULL,
  estimated_total INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings (created_at);

-- Цены на номера: 2 класса модулей (standard/premium) x 3 типа номеров (single/double/family)
CREATE TABLE IF NOT EXISTS room_prices (
  id TEXT PRIMARY KEY,              -- '{module_class}_{room_type}', напр. 'standard_single'
  module_class TEXT NOT NULL,       -- 'standard' | 'premium'
  room_type TEXT NOT NULL,          -- 'single' | 'double' | 'family'
  price_eur INTEGER NOT NULL,       -- цена за ночь, EUR
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO room_prices (id, module_class, room_type, price_eur, updated_at) VALUES
  ('standard_single', 'standard', 'single', 65, '2026-08-01T00:00:00Z'),
  ('standard_double', 'standard', 'double', 80, '2026-08-01T00:00:00Z'),
  ('standard_family', 'standard', 'family', 95, '2026-08-01T00:00:00Z'),
  ('premium_single',  'premium',  'single', 85, '2026-08-01T00:00:00Z'),
  ('premium_double',  'premium',  'double', 105, '2026-08-01T00:00:00Z'),
  ('premium_family',  'premium',  'family', 125, '2026-08-01T00:00:00Z');

-- Заявки из lead-форм (Standortpartner / Investor / B2B)
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,          -- 'site' | 'investor' | 'b2b'
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  details TEXT NOT NULL,       -- JSON-строка с полями, специфичными для типа заявки
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads (created_at);
CREATE INDEX IF NOT EXISTS idx_leads_type ON leads (type);
