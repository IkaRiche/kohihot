export async function onRequestGet({request,env}) {
  const valid=typeof env.ADMIN_TOKEN==='string' && env.ADMIN_TOKEN.length>0 && request.headers.get('Authorization')==='Bearer '+env.ADMIN_TOKEN;
  return new Response(JSON.stringify(valid?{ok:true}:{error:'unauthorized'}),{status:valid?200:401,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
}
