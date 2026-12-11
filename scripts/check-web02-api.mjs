import assert from 'node:assert/strict';
const load=async file=>import(new URL('../'+file,import.meta.url));
const book=(await load('functions/api/book.js')).onRequestPost,lead=(await load('functions/api/lead.js')).onRequestPost;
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
await check(book,valid,201);assert.equal(saved[0].args[6],166);assert.equal(saved[0].args[3],2);
for(const [change,status] of [[{estimatedTotal:1},409],[{nights:3},409],[{guests:3},400],[{roomType:'invalid'},400],[{checkin:'2027-02-30'},400],[{checkout:date(1)},400],[{checkin:'2000-01-01'},400],[{phone:{}},400],[{email:'bad'},400],[{name:''},400],[{checkout:date(400)},400]])await check(book,{...valid,...change},status);
await check(book,valid,503,env(null));await check(book,valid,503,{});await check(book,valid,403,env(),{'Content-Type':'application/json','Origin':'https://external.invalid'});await check(book,valid,415,env(),{'Content-Type':'text/plain'});await check(book,'{',400,env(),{'Content-Type':'application/json'},true);await check(book,null,400);
for(const type of ['site','investor','b2b'])await check(lead,{type,name:'Synthetic QA',email:'qa@example.invalid',phone:'',address:'test'},201);
for(const d of [null,[],{type:'invalid'},{type:'site',name:'',email:'qa@example.invalid'},{type:'b2b',name:'QA',email:'invalid'},{type:'site',name:'QA',email:'qa@example.invalid',phone:[] }])await check(lead,d,400);
await check(lead,{type:'site',name:'QA',email:'qa@example.invalid'},403,env(),{'Content-Type':'application/json','Origin':'https://external.invalid'});
await check(lead,'x'.repeat(13000),413,env(),{'Content-Type':'application/json'},true);
console.log('PASS '+count+' API validation scenarios with mock D1, no production requests');
const session=(await load('functions/api/admin-session.js')).onRequestGet;
const priceApi=await load('functions/api/prices.js');
const fakeToken='synthetic-test-only';
for(const [auth,status] of [['',401],[fakeToken,401],['Bearer wrong',401],['Bearer '+fakeToken,200]]){
 const r=await session({request:new Request('https://example.invalid/api/admin-session',{headers:{Authorization:auth}}),env:{ADMIN_TOKEN:fakeToken}});
 assert.equal(r.status,status);assert.equal(r.headers.get('Cache-Control'),'no-store');count++;
}
let updates=0;
const rateDB={prepare(sql){return {bind(...args){return {sql,args}},all:async()=>({results:[{id:'standard_double',price_eur:83}]})}},batch:async statements=>{updates+=statements.length}};
const pricing=async(data,status,auth='Bearer '+fakeToken)=>{
 const old=updates;const r=await priceApi.onRequestPut({request:new Request('https://example.invalid/api/prices',{method:'PUT',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(data)}),env:{DB:rateDB,ADMIN_TOKEN:fakeToken}});
 assert.equal(r.status,status,await r.clone().text());assert.equal(updates-old,status===200?1:0);count++;
};
await pricing({prices:[{id:'standard_double',price_eur:83}]},200);
await pricing({prices:[{id:'standard_double',price_eur:83}]},401,'Bearer wrong');
for(const data of [null,{prices:[null]},{prices:[{id:'bad',price_eur:83}]},{prices:[{id:'standard_double',price_eur:83.1}]},{prices:[{id:'standard_double',price_eur:'83'}]},{prices:[{id:'standard_double',price_eur:83},{id:'standard_double',price_eur:84}]}])await pricing(data,400);
const rateResponse=await priceApi.onRequestGet({env:{DB:rateDB}});assert.equal(rateResponse.headers.get('Cache-Control'),'no-store');count++;
for(const d of [
 {type:['site'],name:'QA',email:'qa@example.invalid'},
 {type:{toString:null},name:'QA',email:'qa@example.invalid'},
 {type:'site',name:'QA',email:'qa@example.invalid',address:{toString:null}},
 {type:'site',name:'QA',email:'qa@example.invalid',siteType:'other'},
 {type:'b2b',name:'QA',email:'qa@example.invalid',headcount:'-1'},
 {type:'investor',name:'QA',email:'qa@example.invalid',format:['standard']}
]) await check(lead,d,400);
await check(book,'ü'.repeat(6500),413,env(),{'Content-Type':'application/json'},true);
await check(lead,'{}',413,env(),{'Content-Type':'application/json','Content-Length':'999999'},true);
await check(lead,{type:'site',name:'QA',email:'qa@example.invalid',siteType:'autohof',water:'ja',power:'teilweise',area:'300 m²'},201);
await check(lead,{type:'b2b',name:'QA',email:'qa@example.invalid',headcount:'8',officeNeed:'buero-living',duration:'6-12'},201);
console.log('PASS '+count+' total booking, lead, admin-session and price API mock scenarios');
