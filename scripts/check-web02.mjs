import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {marketingPages,otherPages} from './build-account-review.mjs';
const root=process.argv[2]||'.',read=n=>readFileSync(join(root,n),'utf8');
const review=root!=='.';
const sitemap=read('sitemap.xml');
assert.equal((sitemap.match(/<loc>/g)||[]).length,4);
for(const [file,lang] of Object.entries(marketingPages)){
 const s=read(file);const canonical='https://kohihot.com/'+(lang==='de'?'':lang+'/');
 assert(s.includes('rel="canonical" href="'+canonical+'"'));
 assert.equal((s.match(/<form\b/g)||[]).length,3);
 assert.equal((s.match(/<form\b[^>]*method="post"/g)||[]).length,3);
 assert.equal((s.match(/<button disabled type="submit"/g)||[]).length,3);
 assert(!/booking-form|lead-tab-booking|data-lead-tab="booking"|\/api\/(book|prices)|name="checkin"|name="checkout"/.test(s),file+' booking must not exist');
 assert(s.includes('web02-project-status'));
 assert(!/api\.fontshare\.com|80[–-]90\s*%|85[–-]90\s*%|30[–-]45\s*%|<b>€0<\/b>/.test(s),file+' unsupported claim or external font');

 const faq=JSON.parse([...s.matchAll(/<script type="application\/ld\+json">\s*(.*?)\s*<\/script>/gs)].map(x=>x[1]).find(x=>x.includes('"FAQPage"')));
 assert.equal(faq.mainEntity.length,8);
 for(const q of faq.mainEntity)assert(s.includes('<summary>'+q.name+'</summary>'));
 for(const match of s.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(match[1]);
 if(review){assert(s.includes('noindex,nofollow,noarchive'));assert(s.includes('const reviewFetch'));assert(!s.includes("fetch('/api/"));}
}
for(const file of otherPages)assert(read(file).includes('noindex'));
assert(existsSync(join(root,'404.html')));
if(review){
 for(const path of ['schema.sql','wrangler.toml','BOOKING-SETUP.md','functions','lib','package.json','admin','scripts','downloads','.git','.github'])assert(!existsSync(join(root,path)),path);
 assert(read('_headers').includes('X-Robots-Tag: noindex'));
 assert(read('_headers').includes("form-action 'none'")&&read('_headers').includes("connect-src 'none'"));
 assert(read('robots.txt').includes('Disallow: /'));
}
console.log('PASS WEB-02 static check '+root);
