const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+(process.argv[4]||1600),height:+(process.argv[5]||1000)}});
p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.goto(process.argv[2]);try{await p.waitForFunction('window.DONE',null,{timeout:120000})}catch(e){console.log('timeout')}
if(process.env.INFO)console.log((await p.evaluate('window.INFO')).join('\n'));
await p.screenshot({path:process.argv[3]});await b.close()})();
