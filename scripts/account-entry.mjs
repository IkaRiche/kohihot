// Build-time reviewed account navigation. This is not a listing handoff or
// a controller binding, and cannot create a project or a commercial request.
import {readFileSync} from 'node:fs';
const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function origin(v){try{const u=new URL(v);return typeof v==='string'&&u.protocol==='https:'&&u.origin===v&&u.username===''&&u.password===''&&u.pathname==='/'&&!u.search&&!u.hash}catch{return false}}
export function approvedAccountEntry(sourceOrigin,env=process.env,today=new Date().toISOString().slice(0,10)){
 const path=env.KOHI_ACCOUNT_ENTRY_REVIEW_FILE;if(!path)return null;
 if(!origin(sourceOrigin)||typeof path!=='string'||path.length>4096||!date(today))throw Error('invalid account entry review context');
 let r;try{r=JSON.parse(readFileSync(path,'utf8'))}catch{throw Error('account entry review not readable')}
 if(!exact(r,['schemaVersion','mode','sourceOrigin','portalOrigin','reviewId','validFrom','validTo'])||r.schemaVersion!==1||r.sourceOrigin!==sourceOrigin||!origin(r.portalOrigin)||r.portalOrigin===sourceOrigin||typeof r.reviewId!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(r.reviewId)||!date(r.validFrom)||!date(r.validTo)||r.validFrom>today||r.validTo<today)throw Error('invalid or expired account entry review');
 if(r.mode!=='reviewed_account_navigation'&&!(r.mode==='local_test'&&env.KOHI_ACCOUNT_ENTRY_ALLOW_TEST==='1'&&env.KOHI_RELEASE!=='production'))throw Error('unapproved account entry mode');
 return r.portalOrigin+'/portal/';
}
