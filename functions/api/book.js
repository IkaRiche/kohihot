// POST /api/book — принимает заявку на бронирование и сохраняет её в D1.
// Требует привязку базы данных D1 с именем binding "DB" (см. wrangler.toml).

export async function onRequestPost(context) {
  const { request, env } = context;

  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const required = ['checkin', 'checkout', 'name', 'email'];
  for (const field of required) {
    if (!data[field] || typeof data[field] !== 'string' || !data[field].trim()) {
      return json({ error: `missing_${field}` }, 400);
    }
  }

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email);
  if (!emailOk) return json({ error: 'invalid_email' }, 400);

  const checkinDate = new Date(data.checkin);
  const checkoutDate = new Date(data.checkout);
  if (
    Number.isNaN(checkinDate.getTime()) ||
    Number.isNaN(checkoutDate.getTime()) ||
    checkoutDate <= checkinDate
  ) {
    return json({ error: 'invalid_dates' }, 400);
  }

  if (!env.DB) {
    return json({ error: 'db_not_configured' }, 500);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  try {
    await env.DB.prepare(
      `INSERT INTO bookings
        (id, checkin, checkout, nights, guests, room_type, estimated_total, name, email, phone, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        data.checkin,
        data.checkout,
        Number(data.nights) || 0,
        String(data.guests || '1').slice(0, 10),
        String(data.roomType || 'standard').slice(0, 40),
        Number(data.estimatedTotal) || 0,
        data.name.trim().slice(0, 200),
        data.email.trim().slice(0, 200),
        (data.phone || '').trim().slice(0, 60),
        'new',
        createdAt
      )
      .run();
  } catch (err) {
    return json({ error: 'db_error', message: String(err) }, 500);
  }

  return json({ ok: true, id }, 201);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
