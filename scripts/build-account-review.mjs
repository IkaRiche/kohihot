// Deliberately separate, static review artifact. No deploy or API/admin copy.
import {readFileSync,writeFileSync,mkdirSync,lstatSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname,join,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {approvedAccountEntry} from './account-entry.mjs';

export const sourceOrigin="https://kohihot.com";
export const marketingPages=Object.freeze({
  "index.html": "de",
  "en/index.html": "en",
  "pl/index.html": "pl",
  "ru/index.html": "ru"
});
export const otherPages=Object.freeze([
  "datenschutz/index.html",
  "impressum/index.html",
  "en/datenschutz/index.html",
  "en/impressum/index.html",
  "pl/datenschutz/index.html",
  "pl/impressum/index.html",
  "ru/datenschutz/index.html",
  "ru/impressum/index.html"
]);
export const publicAssets=Object.freeze([
  "base.css",
  "style.css",
  "downloads/smart-stop-b2b-de.pdf",
  "downloads/smart-stop-b2b-en.pdf",
  "downloads/smart-stop-investor-de.pdf",
  "downloads/smart-stop-investor-en.pdf",
  "downloads/smart-stop-standortpartner-de.pdf",
  "downloads/smart-stop-standortpartner-en.pdf",
  "images/floorplan-double.svg",
  "images/floorplan-family.svg",
  "images/floorplan-single.svg",
  "images/hero-day.jpg",
  "images/hero-night.jpg",
  "images/interior-room.jpg",
  "images/module-day.jpg",
  "images/room-double.jpg",
  "images/room-family.jpg",
  "images/room-single.jpg",
  "llms.txt",
  "sitemap.xml"
]);
export const labels=Object.freeze({
  "de": "KOHI ID – Zum bestehenden Konto",
  "en": "KOHI ID – Sign in to your existing account",
  "pl": "KOHI ID – Zaloguj się do istniejącego konta",
  "ru": "KOHI ID – Войти в существующий аккаунт"
});
const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const escapeAttr=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function readPublic(name){
 // Explicit allowlist, and reject symlinks in every source path component.
 let path=root;
 for(const part of name.split('/')){
  path=join(path,part);
  if(lstatSync(path).isSymbolicLink())throw Error('public source symlink: '+name);
 }
 if(!lstatSync(path).isFile())throw Error('public source is not a regular file: '+name);
 return readFileSync(path);
}
function inject(bytes,locale,href){
 const html=bytes.toString('utf8');
 if(!Buffer.from(html,'utf8').equals(bytes)||!html.includes('<html lang="'+locale+'"')||html.includes('data-kohi-account-entry'))throw Error('unexpected HTML or locale');
 const footers=[...html.matchAll(/<footer class="site-footer">[\s\S]*?<\/footer>/g)];
 if(footers.length!==1)throw Error('expected exactly one existing site footer');
 const footer=footers[0][0];
 const link='<a data-kohi-account-entry href="'+escapeAttr(href)+'" rel="noreferrer" referrerpolicy="no-referrer">'+labels[locale]+'</a>';

 const anchor=/<p class="related-offers">[^\n]*<\/p>/g;
 if([...footer.matchAll(anchor)].length!==1)throw Error('expected exactly one existing related-offers footer paragraph');
 const updated=footer.replace(anchor,match=>match.slice(0,-4)+'<br>'+link+'</p>');
 return Buffer.from(html.slice(0,footers[0].index)+updated+html.slice(footers[0].index+footer.length),'utf8');
}
export function buildAccountReview({outputDir,env=process.env,today}={}){
 if(env.KOHI_RELEASE==='production')throw Error('account review build cannot run as production');
 if(typeof outputDir!=='string'||!outputDir)throw Error('explicit new review output directory required');
 const requested=resolve(outputDir),parent=realpathSync(dirname(requested)),out=join(parent,requested.split(sep).at(-1));
 const rel=relative(root,out);
 if(!rel||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel))||existsSync(out))throw Error('review output must be a new directory outside the site repository');
 const href=approvedAccountEntry(sourceOrigin,env,today);
 const files=new Map();
 for(const name of [...Object.keys(marketingPages),...otherPages,...publicAssets]){
  const bytes=readPublic(name);
  files.set(name,href&&Object.hasOwn(marketingPages,name)?inject(bytes,marketingPages[name],href):bytes);
 }
 // Review output has no runtime bindings, functions, admin, private review
 // input, source tooling or deployment config. Keep canonical HTML untouched.
 files.set('robots.txt',Buffer.from('User-agent: *\nDisallow: /\n'));
 files.set('_headers',Buffer.from('/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n'));
 // Validation and source reads complete before touching the destination.
 mkdirSync(out);
 for(const [name,bytes] of files){const dest=join(out,name);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,bytes,{flag:'wx'});}
 return {outputDir:out,enabled:href!==null,marketingPages:Object.keys(marketingPages).length,fileCount:files.size};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==3)throw Error('Usage: node scripts/build-account-review.mjs /path/to/new-review-dir');
 console.log(JSON.stringify(buildAccountReview({outputDir:process.argv[2]})));
}
