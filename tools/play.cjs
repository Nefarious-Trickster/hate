// usage: node tools/play.cjs URL OUTDIR script.json
const {chromium}=require('playwright'); const fs=require('fs');
(async()=>{
  const [url,out,scr]=process.argv.slice(2); fs.mkdirSync(out,{recursive:true});
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
  const p=await b.newPage({viewport:{width:1280,height:760}});
  p.on('pageerror',e=>console.log('PAGEERR',e.message));
  p.on('console',m=>{ if(['error','warning'].includes(m.type())) console.log('CONSOLE',m.type(),m.text().slice(0,300)); });
  const t0=Date.now();
  await p.goto(url);
  await p.waitForFunction('window.game && window.game.state==="title"',null,{timeout:180000});
  console.log('loaded in',(Date.now()-t0)/1000,'s');
  const steps=JSON.parse(fs.readFileSync(scr,'utf8'));
  let n=0;
  for(const s of steps){
    if(s.eval){ const r=await p.evaluate(s.eval); if(r!==undefined) console.log('EVAL',JSON.stringify(r)); }
    if(s.click) await p.click(s.click);
    if(s.keys){ for(const k of s.keys) await p.keyboard.down(k); }
    if(s.wait) await p.waitForTimeout(s.wait);
    if(s.up){ for(const k of s.up) await p.keyboard.up(k); }
    if(s.shot){ await p.screenshot({path:`${out}/${String(n++).padStart(2,'0')}_${s.shot}.png`}); }
  }
  await b.close();
})();
