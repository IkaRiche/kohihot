const TYPES = /^(standard|premium)_(single|double|family)$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
function date(v) {
  if (typeof v !== 'string' || !DATE.test(v)) return null;
  const ms = Date.parse(v + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === v ? ms : null;
}
function json(obj, status) {
  return new Response(JSON.stringify(obj), {status, headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
}
export async function onRequestPost({request, env}) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({error:'invalid_origin'},403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return json({error:'invalid_content_type'},415);
  let data;
  try {
    const raw = await request.text();
    if (raw.length > 12000) return json({error:'payload_too_large'},413);
    data = JSON.parse(raw);
  } catch { return json({error:'invalid_json'},400); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return json({error:'invalid_payload'},400);
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim() : '';
  const phone = data.phone == null ? '' : typeof data.phone === 'string' ? data.phone.trim() : null;
  if (!name || name.length > 200 || email.length > 200 || !EMAIL.test(email) || phone === null || phone.length > 60) return json({error:'invalid_contact'},400);
  const from = date(data.checkin), to = date(data.checkout);
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if (from === null || to === null || data.checkin < today || to <= from) return json({error:'invalid_dates'},400);
  const nights = (to-from)/86400000;
  if (nights > 365) return json({error:'invalid_duration'},400);
  if (typeof data.roomType !== 'string' || !TYPES.test(data.roomType)) return json({error:'invalid_room_type'},400);
  if (typeof data.guests !== 'number' && (typeof data.guests !== 'string' || !/^[1-3]$/.test(data.guests))) return json({error:'invalid_guests'},400);
  const guests = Number(data.guests), capacity = {single:1,double:2,family:3}[data.roomType.split('_')[1]];
  if (!Number.isInteger(guests) || guests < 1 || guests > capacity) return json({error:'invalid_guests'},400);
  if (!env.DB) return json({error:'db_not_configured'},503);
  try {
    const rate = await env.DB.prepare('SELECT price_eur FROM room_prices WHERE id = ?').bind(data.roomType).first();
    if (!rate || !Number.isInteger(rate.price_eur) || rate.price_eur <= 0 || rate.price_eur > 100000) return json({error:'rate_unavailable'},503);
    const total = nights * rate.price_eur;
    if (data.nights !== nights || data.estimatedTotal !== total) return json({error:'quote_changed'},409);
    const id = crypto.randomUUID();
    await env.DB.prepare(`INSERT INTO bookings
      (id, checkin, checkout, nights, guests, room_type, estimated_total, name, email, phone, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id,data.checkin,data.checkout,nights,String(guests),data.roomType,total,name,email,phone,'new',new Date().toISOString()).run();
    return json({ok:true,id},201);
  } catch { return json({error:'db_error'},500); }
}
