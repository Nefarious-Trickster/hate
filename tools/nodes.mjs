import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
for (const n of doc.getRoot().listNodes()) { const m=n.getMesh(); if(!m) continue; let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]; for(const p of m.listPrimitives()){const a=p.getAttribute('POSITION'); const lo=a.getMinNormalized? a.getMin([]):[]; const hi=a.getMax([]); for(let i=0;i<3;i++){mn[i]=Math.min(mn[i],lo[i]);mx[i]=Math.max(mx[i],hi[i]);}} const mats=m.listPrimitives().map(p=>p.getMaterial()?.getName()).join(','); console.log(n.getName(), n.getTranslation().map(v=>v.toFixed(2)).join(','), mx.map((v,i)=>(v-mn[i]).toFixed(2)).join('x'), mats); }
