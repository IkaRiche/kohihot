export async function onRequest() {
  return new Response(JSON.stringify({error:'not_available'}), {
    status:404,
    headers:{'Content-Type':'application/json','Cache-Control':'no-store'}
  });
}
