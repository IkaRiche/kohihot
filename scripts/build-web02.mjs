import {readFileSync,writeFileSync,mkdirSync,lstatSync,existsSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {marketingPages,otherPages,publicAssets} from './build-account-review.mjs';
const mode=process.argv[2], out=process.argv[3];
if(!['review','production'].includes(mode)||!/^dist-web02(?:-[a-z0-9-]+)?$/.test(out||'')||existsSync(out))throw Error('Explicit new dist-web02 directory required');
if(mode==='production'&&process.env.KOHIHOT_RELEASE!=='approved')throw Error('Production approval required');
const msgs={de:'Testversion – keine Datenübermittlung, keine Buchung.',en:'Review only – no data transmission or booking.',pl:'Wersja testowa – bez przesyłania danych i rezerwacji.',ru:'Тестовая версия — данные не отправляются, бронирование не создаётся.'};
const files=[...Object.keys(marketingPages),...otherPages,...publicAssets.filter(n=>!n.startsWith('downloads/')),'404.html','robots.txt'];
// Booking and price administration are disabled until a hotel opens.
for(const n of files){
 let p='.';for(const seg of n.split('/')){p=join(p,seg);if(lstatSync(p).isSymbolicLink())throw Error('Symlink '+n);}
 let data=readFileSync(n);
 if(mode==='review'&&n.endsWith('.html')){
  let s=data.toString('utf8');
  s=s.replace(/<meta name="robots"[^>]*>/,'<meta name="robots" content="noindex,nofollow,noarchive">');
  if(marketingPages[n]){
    s=s.replace('<div class="lead-panel" data-reveal>','<div class="lead-panel" data-reveal><p role="status" class="web02-disclosure">'+msgs[marketingPages[n]]+'</p>');
    s=s.replace('<main id="main">','<main id="main"><p role="status" style="position:relative;max-width:none;padding:.6rem 1rem;margin:0;text-align:center;background:#ffedc9;color:#242424">'+msgs[marketingPages[n]]+'</p>');
    // No real or simulated success, no outgoing API requests even in absence of Functions.
    s=s.replaceAll("fetch('/api/","reviewFetch('/api/");
    s=s.replace(/<script>(\s*\/\/)/,'<script>\nconst reviewFetch = () => Promise.reject(new Error("review: API disabled"));\n$1');
    // All interactive form handlers remain testable without the real backend.
    if(!s.includes('const reviewFetch ='))s=s.replace(/<script>(?![^<]*type=)/,'<script>\nconst reviewFetch = () => Promise.reject(new Error("review: API disabled"));\n');
    s=s.replace(/action="\/api\/(lead|book)"/g,'action="#contact"');
  }
  data=Buffer.from(s);
 }
 if(mode==='review'&&n==='robots.txt')data=Buffer.from('User-agent: *\nDisallow: /\n');
 const dest=join(out,n);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,data,{flag:'wx'});
}
writeFileSync(join(out,'_headers'),mode==='review'?'/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Content-Security-Policy: default-src \'self\'; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; font-src \'self\'; connect-src \'none\'; form-action \'none\'; frame-ancestors \'none\'; base-uri \'none\'\n':'/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/admin/*\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n');
console.log('PASS '+mode+' allowlist: '+files.length+' source assets');
