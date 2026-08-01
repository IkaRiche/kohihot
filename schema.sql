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
