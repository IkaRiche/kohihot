import {readBoundedJson} from '../../lib/read-json.mjs';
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

  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({error:'invalid_origin'},403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return json({error:'invalid_content_type'},415);
  const parsed=await readBoundedJson(request);
  if(parsed.status)return json({error:parsed.error},parsed.status);
  const data=parsed.data;

  if (!data || typeof data !== 'object' || Array.isArray(data)) return json({error:'invalid_payload'},400);
  const type = typeof data.type==='string' ? data.type : '';
  if (!TYPES.includes(type)) {
    return json({ error: 'invalid_type' }, 400);
  }

  const required = ['name', 'email'];
  for (const field of required) {
    if (!data[field] || typeof data[field] !== 'string' || !data[field].trim()) {
      return json({ error: `missing_${field}` }, 400);
    }
  }

  if (data.name.trim().length > 200 || data.email.trim().length > 200 || (data.phone != null && (typeof data.phone !== 'string' || data.phone.trim().length > 60))) return json({error:'invalid_contact'},400);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email);
  if (!emailOk) return json({ error: 'invalid_email' }, 400);

  const allowedFields = FIELDS_BY_TYPE[type];
  const enums={
    siteType:['tankstelle','autohof','parkplatz','logistik','sonstiges'],
    power:['ja','teilweise','nein'],water:['ja','teilweise','nein'],
    investment:['1-module','cluster','site-network','unklar'],
    format:['standard','premium','beides'],
    duration:['lt-6','6-12','12-36','36-plus'],
    officeNeed:['nur-wohnen','buero-living','nur-buero']
  };
  const details = {};
  for (const f of allowedFields) {
    if(data[f]==null)continue;
    if(typeof data[f]!=='string'||data[f].length>300)return json({error:'invalid_detail',field:f},400);
    const value=data[f].trim();
    if(enums[f]&&!enums[f].includes(value))return json({error:'invalid_detail',field:f},400);
    if(f==='headcount'&&value&&(!/^\d+$/.test(value)||Number(value)<1||Number(value)>100000))return json({error:'invalid_detail',field:f},400);
    details[f]=value;
  }
  if (!env.DB) return json({error:'db_not_configured'},503);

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
    return json({ error: 'db_error' }, 500);
  }

  return json({ ok: true, id }, 201);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
