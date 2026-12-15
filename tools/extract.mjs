// node extract.mjs src.glb out.glb [nodeName ...]  -> keeps only named subtrees (world transform baked into wrapper)
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune,dedup,textureCompress,unpartition} from '@gltf-transform/functions';
import sharp from 'sharp';
const [src,out,...names]=process.argv.slice(2);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc=await io.read(src);
const root=doc.getRoot();
if(names.length){
  const sc=doc.createScene('S');
  for(const n of names){
    const node=root.listNodes().find(x=>x.getName()===n);
    if(!node){console.error('missing',n);continue}
    const parent=node.getParentNode();
    const w=doc.createNode(n);
    if(parent){w.setMatrix(parent.getWorldMatrix());parent.removeChild(node);} 
    else {for(const s of root.listScenes()) s.removeChild(node);}
    w.addChild(node);sc.addChild(w);
  }
  for(const s of root.listScenes()) if(s!==sc) s.dispose();
  root.setDefaultScene(sc);
}
await doc.transform(prune(),dedup(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[512,512]}),unpartition());
await io.write(out,doc);
console.log(out, (await import('fs')).statSync(out).size);
