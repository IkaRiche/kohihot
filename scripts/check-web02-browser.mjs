import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,mkdir,readFile,stat,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,extname,sep} from 'node:path';

if(process.argv.length!==4)throw Error('Usage: node --experimental-websocket scripts/check-web02-browser.mjs preview-dir screenshots-dir');
const root=resolve(process.argv[2]),screens=resolve(process.argv[3]);
await mkdir(screens,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'kohihot-web02-qa-'));
const chrome=spawn('google-chrome',['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const requests=[];
const server=createServer(async(req,res)=>{
  requests.push({method:req.method,url:req.url});
  try{
    const url=new URL(req.url,'http://localhost');
    const path=decodeURIComponent(url.pathname);
    let file=resolve(root,'.'+path);
    if(file!==root&&!file.startsWith(root+sep))throw Error('outside root');
    if((await stat(file).catch(()=>null))?.isDirectory())file=join(file,'index.html');
    if(!extname(file))file+='.html';
    const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2'};
    res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');
    res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
    res.end(await readFile(file));
  }catch{res.statusCode=404;res.end('Not found');}
});
let ws;
try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  let port;
  for(let i=0;i<80;i++){
    try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}
    catch{await sleep(100)}
  }
  assert(port,'Chrome CDP not ready');
  const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
  let seq=0;const awaiting=new Map();const events=[];
  ws.onmessage=e=>{const message=JSON.parse(e.data);if(message.id&&awaiting.has(message.id)){const {ok,fail}=awaiting.get(message.id);awaiting.delete(message.id);message.error?fail(Error(JSON.stringify(message.error))):ok(message.result);}else if(message.method)events.push(message)};
  const cdp=(method,params={})=>new Promise((ok,fail)=>{const id=++seq;awaiting.set(id,{ok,fail});ws.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(awaiting.delete(id))fail(Error('CDP timeout '+method))},15000).unref();});
  const evaluate=async(expression)=>(await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  const routes=['/','/en/','/pl/','/ru/',...['','en/','pl/','ru/'].flatMap(x=>['/'+x+'impressum/','/'+x+'datenschutz/'])];
  let passed=0;
  for(const width of [320,390,768,1024,1440]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:width<=390?844:1024,deviceScaleFactor:1,mobile:false});
    for(const path of routes){
      events.length=0;
      await cdp('Page.navigate',{url:`http://127.0.0.1:${server.address().port}${path}`});
      let state;
      for(let i=0;i<80;i++){
        state=await evaluate(`(()=>({path:location.pathname,ready:document.readyState,viewport:innerWidth,scroll:document.documentElement.scrollWidth,h1:document.querySelector('h1')?.textContent?.trim(),images:[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.src),skip:!!document.querySelector('a[href="#main"]'),main:!!document.querySelector('main')}))()`);
        if(state?.ready==='complete'&&state.path===path)break;
        await sleep(100);
      }
      assert(state?.ready==='complete'&&state.h1,`Page load ${width} ${path}`);
      if(state.scroll>state.viewport+1){
        const offenders=await evaluate(`(()=>[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,cls:typeof e.className==='string'?e.className.slice(0,100):'',text:e.textContent?.trim().slice(0,45),right:Math.round(e.getBoundingClientRect().right),left:Math.round(e.getBoundingClientRect().left)})).filter(e=>e.right>innerWidth+1||e.left< -2).slice(0,12))()`);
        console.error('Overflow candidates',width,path,JSON.stringify(offenders));
        const nodes=await evaluate(`(()=>({html:[document.documentElement.clientWidth,document.documentElement.scrollWidth],body:[document.body.clientWidth,document.body.scrollWidth],over:[...document.querySelectorAll('body *')].filter(e=>e.scrollWidth>e.clientWidth+4).map(e=>({tag:e.tagName,cls:typeof e.className==='string'?e.className.slice(0,70):'',scroll:e.scrollWidth,client:e.clientWidth,rect:e.getBoundingClientRect().width})).slice(0,15)}))()`);
        console.error('Overflow nodes',JSON.stringify(nodes));
      }
      assert(state.scroll<=state.viewport+1,`Horizontal overflow ${width} ${path}: ${state.scroll}`);
      assert.equal(state.images.length,0,`Broken images ${width} ${path}: ${state.images}`);
      assert(state.main&&(!routes.slice(0,4).includes(path)||state.skip),`No skip navigation ${width} ${path}`);
      assert.equal(events.filter(x=>x.method==='Runtime.exceptionThrown').length,0,`JS exceptions ${width} ${path}`);
      if(routes.slice(0,4).includes(path)){
        if(width<=1024){
          const nav=await evaluate(`(async()=>{const b=document.getElementById('nav-toggle'),n=document.getElementById('mobile-nav');b.click();await new Promise(r=>setTimeout(r,350));if(b.getAttribute('aria-expanded')!=='true'||n.inert)return false;document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await new Promise(r=>setTimeout(r,350));return b.getAttribute('aria-expanded')==='false'&&n.inert})()`);
          assert(nav,'mobile menu '+width+' '+path);
        }
        const form=await evaluate(`(async()=>{
          const t=document.querySelector('#lead-tab-site'),b=document.querySelector('#lead-tab-booking');
          t.click();t.focus();t.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));
          if(b.getAttribute('aria-selected')!=='true'||document.activeElement!==b)return false;
          const f=document.getElementById('booking-form'),c=f.elements.checkin,o=f.elements.checkout;
          c.value='2099-01-01';o.value='2099-01-03';c.dispatchEvent(new Event('change'));o.dispatchEvent(new Event('change'));
          f.elements.roomType.value='single';f.elements.roomType.dispatchEvent(new Event('change'));
          if(f.elements.guests.value!=='1'||!document.querySelector('#booking-submit').disabled)return false;
          t.click();const lead=document.querySelector('#lead-panel-site');lead.elements.name.value='Synthetic QA';lead.elements.email.value='qa@example.invalid';
          lead.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
          await new Promise(r=>setTimeout(r,50));
          return !!lead.querySelector('.booking-note').textContent&&lead.elements.name.value==='Synthetic QA';
        })()`);
        assert(form,'review form isolation / keyboard '+width+' '+path);
        if([390,1440].includes(width)){
          await evaluate('window.scrollTo(0,0)');
          const png=await cdp('Page.captureScreenshot',{format:'png'});
          await writeFile(join(screens,'kohihot-'+(path==='/'?'de':path.slice(1,-1))+'-'+width+'.png'),Buffer.from(png.data,'base64'));
        }
      }
      passed++;
      console.log('PASS',width,path,state.h1.slice(0,72));
    }
  }
  assert.equal(requests.filter(x=>x.method!=='GET').length,0,'Form tried to send data to server');
  console.log(`PASS browser QA: ${passed} routes/viewport cases, review form isolation at five sizes, no HTTP submission`);
}finally{
  ws?.close();server.close();chrome.kill();
  await new Promise(ok=>{if(chrome.exitCode!==null)ok();else chrome.once('exit',ok)});
  await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200});
}
