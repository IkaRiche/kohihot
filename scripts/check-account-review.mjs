import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {buildAccountReview,sourceOrigin,marketingPages,otherPages,publicAssets,labels} from './build-account-review.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),temp=mkdtempSync(join(tmpdir(),'kohi-account-review-'));
const read=p=>readFileSync(p),sha=x=>createHash('sha256').update(x).digest('hex');
const original=new Map([...Object.keys(marketingPages),...otherPages,...publicAssets].map(p=>[p,read(join(root,p))]));
const helper=read(new URL('./account-entry.mjs',import.meta.url));
assert.equal(sha(helper),'f2793dca1b02d54ada82f392f3f22bcd84417665ac37acff903333738b4262a1');
const core=resolve(root,'../kohi-core/packages/catalog/account-entry.mjs');
if(existsSync(core))assert(helper.equals(read(core)));
const today='2026-12-07',review=join(temp,'private-review.json');
const fixture={schemaVersion:1,mode:'local_test',sourceOrigin,portalOrigin:'https://portal.example.invalid',reviewId:'synthetic-review-01',validFrom:'2026-12-01',validTo:'2026-12-31'};
const testEnv={KOHI_ACCOUNT_ENTRY_REVIEW_FILE:review,KOHI_ACCOUNT_ENTRY_ALLOW_TEST:'1'};
const output=n=>join(temp,n);
function allFiles(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?allFiles(join(dir,e.name)).map(p=>e.name+'/'+p):[e.name]).sort()}
try{
 const off=buildAccountReview({outputDir:output('off'),env:{},today});
 assert.equal(off.enabled,false);
 const expected=[...original.keys(),'robots.txt','_headers'].sort();
 assert.deepEqual(allFiles(off.outputDir),expected);
 for(const [p,b] of original)assert(read(join(off.outputDir,p)).equals(b),p+' disabled differs');
 writeFileSync(review,JSON.stringify(fixture));
 const on=buildAccountReview({outputDir:output('on'),env:testEnv,today});
 assert.equal(on.enabled,true);assert.deepEqual(allFiles(on.outputDir),expected);
 for(const [p,b] of original){
  const built=read(join(on.outputDir,p));
  if(!Object.hasOwn(marketingPages,p)){assert(built.equals(b),p+' untouched differs');continue}
  const link='<a data-kohi-account-entry href="https://portal.example.invalid/portal/" rel="noreferrer" referrerpolicy="no-referrer">'+labels[marketingPages[p]]+'</a>';
  const before=b.toString('utf8'),after=built.toString('utf8');
  assert.equal(after.split(link).length,2,p+' exact link multiplicity');
  assert(after.indexOf(link)>after.indexOf('<footer class="site-footer">')&&after.indexOf(link)<after.indexOf('</footer>'));
  const restored=after.replace('<br>'+link,'');
  assert.equal(restored,before,p+' changes outside account link');
  assert(!after.includes('synthetic-review-01'));
  assert(!after.includes('private-review.json'));
 }
 assert.equal(read(join(on.outputDir,'robots.txt')).toString(),'User-agent: *\nDisallow: /\n');
 assert.match(read(join(on.outputDir,'_headers')).toString(),/X-Robots-Tag: noindex/);
 for(const absent of ['admin','functions','wrangler.toml','.dev.vars','private-review.json','scripts','images/photos_link.html','images/photo_urls.txt'])assert(!existsSync(join(on.outputDir,absent)),absent);
 // Both reviewed mode and synthetic-only mode exercise the exact shared guard.
 writeFileSync(review,JSON.stringify({...fixture,mode:'reviewed_account_navigation'}));
 assert.equal(buildAccountReview({outputDir:output('reviewed'),env:{KOHI_ACCOUNT_ENTRY_REVIEW_FILE:review},today}).enabled,true);
 const cases=[{sourceOrigin:'https://wrong.example.invalid'},{portalOrigin:'http://portal.example.invalid'},{portalOrigin:'https://portal.example.invalid/path'},{portalOrigin:'https://portal.example.invalid?x=1'},{portalOrigin:'https://portal.example.invalid#x'},{portalOrigin:'https://user:pass@portal.example.invalid'},{portalOrigin:sourceOrigin},{validTo:'2026-12-06'},{validFrom:'2026-12-08'},{validFrom:'2026-02-30'},{reviewId:'<bad>'},{schemaVersion:2},{mode:'other'},{listingId:'not-approved'}];
 for(const [i,change] of cases.entries()){
  writeFileSync(review,JSON.stringify({...fixture,...change}));
  const dest=output('invalid-'+i);
  assert.throws(()=>buildAccountReview({outputDir:dest,env:testEnv,today}));assert(!existsSync(dest));
 }
 writeFileSync(review,JSON.stringify(fixture));
 assert.throws(()=>buildAccountReview({outputDir:output('test-no-flag'),env:{KOHI_ACCOUNT_ENTRY_REVIEW_FILE:review},today}));
 assert.throws(()=>buildAccountReview({outputDir:output('production'),env:{...testEnv,KOHI_RELEASE:'production'},today}));
 assert.throws(()=>buildAccountReview({outputDir:output('missing'),env:{...testEnv,KOHI_ACCOUNT_ENTRY_REVIEW_FILE:join(temp,'absent.json')},today}));
 assert.throws(()=>buildAccountReview({outputDir:output('on'),env:{},today}));
 assert.throws(()=>buildAccountReview({outputDir:join(root,'should-not-create-review'),env:{},today}));
 for(const [p,b] of original)assert(read(join(root,p)).equals(b),p+' source changed');
 console.log('PASS '+sourceOrigin+' actual static review builds, '+Object.keys(marketingPages).length+' localized account links, byte-exact canonical HTML/assets, no private config/admin/functions, invalid review gates');
}finally{rmSync(temp,{recursive:true,force:true})}
