// usage: node shot.js url out.png [w h]
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+(process.argv[4]||1400),height:+(process.argv[5]||600)}});
p.on('console',m=>{if(m.type()=='error'||m.type()=='warning')console.log('CONSOLE',m.type(),m.text().slice(0,300))});p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.goto(process.argv[2]);try{await p.waitForFunction('window.DONE',null,{timeout:+(process.env.TO||60000)})}catch(e){console.log('timeout')}
await p.screenshot({path:process.argv[3]});await b.close()})();
