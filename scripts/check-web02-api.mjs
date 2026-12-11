import assert from 'node:assert/strict';
const load=async file=>import(new URL('../'+file,import.meta.url));
const lead=(await load('functions/api/lead.js')).onRequestPost;
const saved=[];
function env(rate=83){return {DB:{prepare(sql){return {bind(...args){return {first:async()=>rate===null?null:{price_eur:rate},run:async()=>{saved.push({sql,args});return {success:true}}}}}}}}}
const date=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
const valid={name:'Synthetic QA',email:'qa@example.invalid',checkin:date(2),checkout:date(4),roomType:'standard_double',guests:'2',nights:2,estimatedTotal:166};
let count=0;
async function check(fn,data,expected,e=env(),headers={'Content-Type':'application/json'},raw=false){
 const before=saved.length;
 const r=await fn({request:new Request('https://example.invalid/api/test',{method:'POST',headers,body:raw?data:JSON.stringify(data)}),env:e});
 assert.equal(r.status,expected,JSON.stringify({data,body:await r.clone().text()}));
 assert.equal(saved.length-before,expected===201?1:0);
 assert.equal(r.headers.get('Cache-Control'),'no-store');count++;
}
for(const type of ['site','investor','b2b'])await check(lead,{type,name:'Synthetic QA',email:'qa@example.invalid',phone:'',address:'test'},201);
for(const d of [null,[],{type:'invalid'},{type:'site',name:'',email:'qa@example.invalid'},{type:'b2b',name:'QA',email:'invalid'},{type:'site',name:'QA',email:'qa@example.invalid',phone:[] }])await check(lead,d,400);
await check(lead,{type:'site',name:'QA',email:'qa@example.invalid'},403,env(),{'Content-Type':'application/json','Origin':'https://external.invalid'});
await check(lead,'x'.repeat(13000),413,env(),{'Content-Type':'application/json'},true);
for(const d of [
 {type:['site'],name:'QA',email:'qa@example.invalid'},
 {type:{toString:null},name:'QA',email:'qa@example.invalid'},
 {type:'site',name:'QA',email:'qa@example.invalid',address:{toString:null}},
 {type:'site',name:'QA',email:'qa@example.invalid',siteType:'other'},
 {type:'b2b',name:'QA',email:'qa@example.invalid',headcount:'-1'},
 {type:'investor',name:'QA',email:'qa@example.invalid',format:['standard']}
]) await check(lead,d,400);
await check(lead,'ü'.repeat(6500),413,env(),{'Content-Type':'application/json'},true);
await check(lead,'{}',413,env(),{'Content-Type':'application/json','Content-Length':'999999'},true);
await check(lead,{type:'site',name:'QA',email:'qa@example.invalid',siteType:'autohof',water:'ja',power:'teilweise',area:'300 m²'},201);
await check(lead,{type:'b2b',name:'QA',email:'qa@example.invalid',headcount:'8',officeNeed:'buero-living',duration:'6-12'},201);
for(const endpoint of ['book','bookings','prices','admin-session']){
 const handler=(await load('functions/api/'+endpoint+'.js')).onRequest;
 for(const method of ['GET','POST','PUT','DELETE']){
  const r=await handler({request:new Request('https://example.invalid/api/'+endpoint,{method}),env:{get DB(){throw Error('disabled endpoint accessed DB')}}});
  assert.equal(r.status,404);assert.equal(r.headers.get('Cache-Control'),'no-store');count++;
 }
}
console.log('PASS '+count+' lead and disabled booking API scenarios');
