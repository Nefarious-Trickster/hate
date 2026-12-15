// Convert public/assets/models/*.glb to glTF JSON (.json) with the binary buffer
// inlined as a data URI and textures written beside it as image files.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'fs'; import path from 'path';
const dir = process.argv[2] || 'public/assets/models';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.glb'))) {
  const name = f.slice(0, -4);
  const doc = await io.read(path.join(dir, f));
  const root = doc.getRoot();
  root.listBuffers().forEach((b, i) => b.setURI(name + (i ? '_' + i : '') + '.bin'));
  root.listTextures().forEach((t, i) => {
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[t.getMimeType()] || 'png';
    t.setURI(`${name}_tex${i}.${ext}`);
  });
  const { json, resources } = await io.writeJSON(doc);
  for (const b of json.buffers || []) {
    const data = resources[b.uri];
    b.uri = 'data:application/octet-stream;base64,' + Buffer.from(data).toString('base64');
  }
  for (const im of json.images || []) {
    if (im.uri && resources[im.uri]) fs.writeFileSync(path.join(dir, im.uri), resources[im.uri]);
  }
  fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(json));
  console.log(name, (json.images || []).map(i => i.uri).join(' '));
}
