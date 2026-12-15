import {buildLayout} from '../src/layout.js';
import {buildTerrain} from '../src/terrain.js';
import sharp from 'sharp';
const t0=Date.now();
const L=buildLayout();
const T=buildTerrain(L);
console.log('layout',L.n,'len',L.length.toFixed(0),'grid',T.W,T.H,'ms',Date.now()-t0);
console.log('zones',L.zoneStarts.map(s=>s.toFixed(0)).join(' '), 'maxY', Math.max(...L.y).toFixed(1));
const {W,H,h}=T;const img=Buffer.alloc(W*H*3);
const zc=[[255,80,80],[255,170,60],[240,240,60],[120,230,80],[60,200,200],[80,120,255],[180,90,255],[255,90,200],[200,200,200],[120,80,40],[255,255,255],[0,0,0]];
let shortcuts=0;
for(let z=0;z<H;z++)for(let x=0;x<W;x++){const c=z*W+x;const i=T.near[c];
 const gx=(h[Math.min(c+1,W*H-1)]-h[Math.max(c-1,0)])/2, gz=(h[Math.min(c+W,W*H-1)]-h[Math.max(c-W,0)])/2;const sl=Math.hypot(gx,gz);
 let r,g,b; const sh=Math.max(0,Math.min(1,0.5+ (gx*0.6-gz*0.6)*0.3));
 const lum=60+ (h[c]%20)/20*30 + sh*120;
 if(T.kind[c]===1){[r,g,b]=zc[L.zone[i]];}
 else if(T.kind[c]===5){r=g=b=0;}
 else if(T.kind[c]===4){r=40;g=80;b=200;}
 else if(T.kind[c]===2){r=150;g=220;b=150;}
 else { r=g=b=lum; if(sl<0.58 && T.dist[c]>L.w[i]/2+3 && T.dist[c]<85){ g=Math.min(255,lum+60); b=lum*0.6; r=lum*0.6; shortcuts++; } }
 const o=c*3;img[o]=r;img[o+1]=g;img[o+2]=b;}
console.log('walkable free cells',shortcuts);
await sharp(img,{raw:{width:W,height:H,channels:3}}).png().toFile(process.argv[2]||'/tmp/plan.png');
for(let z=0;z<L.zoneStarts.length-1;z++){const i=Math.round(L.zoneStarts[z]/L.step);console.log(z+1,'start',L.x[i].toFixed(0),L.z[i].toFixed(0),'y',L.y[i].toFixed(1),'len',(L.zoneStarts[z+1]-L.zoneStarts[z]).toFixed(0));}
