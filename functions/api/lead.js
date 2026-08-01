// POST /api/lead — принимает заявки от трёх lead-форм (Standort / Investor / B2B)
// и сохраняет их в D1, таблица "leads". Требует привязку D1 с именем "DB".

const TYPES = ['site', 'investor', 'b2b'];

const FIELDS_BY_TYPE = {
  site: ['address', 'siteType', 'power', 'water', 'area'],
  investor: ['investment', 'format', 'geography'],
  b2b: ['location', 'headcount', 'duration', 'officeNeed'],
};

export async function onRequestPost(context) {
  const { request, env } = context;

  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const type = String(data.type || '').trim();
  if (!TYPES.includes(type)) {
    return json({ error: 'invalid_type' }, 400);
  }

  const required = ['name', 'email'];
  for (const field of required) {
    if (!data[field] || typeof data[field] !== 'string' || !data[field].trim()) {
      return json({ error: `missing_${field}` }, 400);
    }
  }

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email);
  if (!emailOk) return json({ error: 'invalid_email' }, 400);

  if (!env.DB) {
    return json({ error: 'db_not_configured' }, 500);
  }

  const allowedFields = FIELDS_BY_TYPE[type];
  const details = {};
  for (const f of allowedFields) {
    if (data[f] != null) details[f] = String(data[f]).slice(0, 300);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  try {
    await env.DB.prepare(
      `INSERT INTO leads
        (id, type, name, email, phone, details, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        type,
        data.name.trim().slice(0, 200),
        data.email.trim().slice(0, 200),
        (data.phone || '').trim().slice(0, 60),
        JSON.stringify(details),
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
