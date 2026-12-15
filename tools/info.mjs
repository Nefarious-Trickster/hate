import {buildLayout, FLAG_GAP} from '../src/layout.js';
const L=buildLayout();
const zs=L.zoneStarts;
const z=i=>L.zone[i];
let out={};
for(let k=0;k<12;k++) out[k]={len:(zs[k+1]-zs[k]).toFixed(0),gaps:[],steps:[],turns:[]};
let g0=-1;
for(let i=0;i<L.n;i++){const gap=L.flags[i]&FLAG_GAP; if(gap&&g0<0)g0=i; if(!gap&&g0>=0){out[z(g0)].gaps.push([(L.s[g0]-zs[z(g0)]).toFixed(1),(L.s[i-1]-zs[z(g0)]).toFixed(1)]);g0=-1;}}
for(let i=1;i<L.n;i++){const dy=(L.y[i]-L.y[i-1])/(L.s[i]-L.s[i-1]); if(dy>1){const r=(L.s[i]-zs[z(i)]).toFixed(0); const a=out[z(i)].steps; if(!a.length||Math.abs(+a[a.length-1]-r)>3)a.push(r);}}
// hairpins: heading change over 15m > 150deg
for(let i=0;i<L.n-30;i+=4){let d=L.h[i+30]-L.h[i]; if(Math.abs(d)>2.6){const r=(L.s[i+15]-zs[z(i)]).toFixed(0);const a=out[z(i)].turns;if(!a.length||Math.abs(+a[a.length-1]-r)>10)a.push(r+(d>0?'R':'L'));}}
for(const k in out) console.log(+k+1, JSON.stringify(out[k]));
