// GET /api/bookings — список заявок на бронирование (для внутреннего использования).
// Защищено токеном: заголовок Authorization: Bearer <ADMIN_TOKEN>.
// ADMIN_TOKEN задаётся как переменная окружения/секрет проекта Cloudflare Pages.

export async function onRequestGet(context) {
  const { request, env } = context;

  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';

  if (!env.ADMIN_TOKEN || token !== env.ADMIN_TOKEN) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  if (!env.DB) {
    return new Response(JSON.stringify({ error: 'db_not_configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  const { results } = await env.DB.prepare(
    'SELECT * FROM bookings ORDER BY created_at DESC LIMIT 200'
  ).all();

  return new Response(JSON.stringify({ bookings: results }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
