// GET  /api/prices — публичный список цен на номера (используется сайтом для расчёта стоимости).
// PUT  /api/prices — обновление цен. Защищено токеном: Authorization: Bearer <ADMIN_TOKEN>.
// Модель: 2 класса модулей (standard/premium) x 3 типа номеров (single/double/family) = 6 строк.

export async function onRequestGet(context) {
  const { env } = context;

  if (!env.DB) {
    return json({ error: 'db_not_configured' }, 500);
  }

  const { results } = await env.DB.prepare(
    'SELECT id, module_class, room_type, price_eur, updated_at FROM room_prices ORDER BY module_class, room_type'
  ).all();

  return json({ prices: results }, 200, true);
}

export async function onRequestPut(context) {
  const { request, env } = context;

  const auth = request.headers.get('Authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!env.ADMIN_TOKEN || token !== env.ADMIN_TOKEN) {
    return json({ error: 'unauthorized' }, 401);
  }

  if (!env.DB) {
    return json({ error: 'db_not_configured' }, 500);
  }

  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const prices = Array.isArray(data.prices) ? data.prices : [];
  if (!prices.length) {
    return json({ error: 'no_prices' }, 400);
  }

  const validIds = new Set([
    'standard_single', 'standard_double', 'standard_family',
    'premium_single', 'premium_double', 'premium_family',
  ]);

  const updatedAt = new Date().toISOString();
  const statements = [];

  for (const p of prices) {
    if (!validIds.has(p.id)) continue;
    const priceEur = Number(p.price_eur);
    if (!Number.isFinite(priceEur) || priceEur < 0 || priceEur > 100000) {
      return json({ error: 'invalid_price', id: p.id }, 400);
    }
    statements.push(
      env.DB.prepare(
        'UPDATE room_prices SET price_eur = ?, updated_at = ? WHERE id = ?'
      ).bind(Math.round(priceEur), updatedAt, p.id)
    );
  }

  if (!statements.length) {
    return json({ error: 'no_valid_prices' }, 400);
  }

  try {
    await env.DB.batch(statements);
  } catch (err) {
    return json({ error: 'db_error', message: String(err) }, 500);
  }

  const { results } = await env.DB.prepare(
    'SELECT id, module_class, room_type, price_eur, updated_at FROM room_prices ORDER BY module_class, room_type'
  ).all();

  return json({ ok: true, prices: results }, 200);
}

function json(obj, status = 200, cacheable = false) {
  const headers = { 'Content-Type': 'application/json' };
  if (cacheable) {
    // Короткое кэширование на CDN — цены меняются редко, но не мгновенно устаревают.
    headers['Cache-Control'] = 'public, max-age=60';
  } else {
    headers['Cache-Control'] = 'no-store';
  }
  return new Response(JSON.stringify(obj), { status, headers });
}
