// Pilot (2026-10-28): screenshots of Google Photorealistic 3D Tiles from the game camera, one per view in views.json.
//   cd ~/Projects && python3 -m http.server 8841 --bind 127.0.0.1 &   node dinostaden/tools/pilot/google_shots.cjs [view,view,...]
// (always --bind 127.0.0.1: the server exposes all of ~/Projects, .env files included)
// Writes dinostaden/blender/cache/pilot_<view>_google.png (1280x720) and pilot_google_log.json.
// One page load = one Cesium ion session for every view (the free quota is shared with the Wipeout games).
// Uses the Playwright that ships with playwright-cli, headless Chrome on the Metal GPU. Run it alone, never in parallel.
const PW=process.env.PW||'/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const {chromium}=require(PW); const path=require('path'); const fs=require('fs');
const OUT=path.join(__dirname,'../../blender/cache');
const ALL=JSON.parse(fs.readFileSync(path.join(__dirname,'views.json'),'utf8')).views.map(v=>v.name);
const VIEWS=process.argv[2]?process.argv[2].split(','):ALL;
(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu']});
  const p=await b.newPage({viewport:{width:1280,height:720}});
  let ionCalls=0;
  p.on('request',r=>{ if(/api\.cesium\.com\/v1\/assets\/\d+\/endpoint/.test(r.url())) ionCalls++; });
  p.on('pageerror',e=>console.log('pageerror',e.message)); p.on('console',m=>{ if(m.type()==='error') console.log('console',m.text()); });
  await p.goto(`http://localhost:${process.env.PORT||8841}/dinostaden/tools/pilot/google_view.html`);
  await p.waitForFunction(()=>window.__pilot&&window.__pilot.phase==='ready',null,{timeout:120000});
  const log=[];
  for(const v of VIEWS){
    const t0=Date.now();
    const r=await p.evaluate(n=>window.__pilot.shoot(n),v);
    await p.screenshot({path:path.join(OUT,`pilot_${v}_google.png`)});
    r.seconds=Math.round((Date.now()-t0)/1000); log.push(r);
    console.log(JSON.stringify(r));
  }
  fs.writeFileSync(path.join(OUT,'pilot_google_log.json'),JSON.stringify({ionEndpointCalls:ionCalls,views:log},null,1));
  console.log('ion endpoint calls (sessions):',ionCalls);
  await b.close();
})();
