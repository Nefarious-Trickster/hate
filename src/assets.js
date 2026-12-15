import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const BASE = './assets/';
const FILES = ['nature', 'platformer', 'village', 'palms', 'picnic', 'fruits', 'fallen', 'winter', 'signs',
  'hat_cowboy', 'hat_knit', 'hat_top', 'hat_party', 'lily', 'hero'];

// name: [file, node (null = whole scene), scale | {h: targetHeight}, opts]
const N = 5.7; // nature pack scale (Tree_01 -> ~7m)
const DEFS = {
  pine1: ['nature', 'Tree_01', N], pine2: ['nature', 'Tree_02', N], pine3: ['nature', 'Tree_03', N],
  pine1b: ['nature', 'Tree_011', N], pine2b: ['nature', 'Tree_021', N], pine3b: ['nature', 'Tree_031', N],
  broad: ['nature', 'Tree_04', N], broadO: ['nature', 'Tree_041', N], broadR: ['nature', 'Tree_042', N],
  poplar: ['nature', 'Tree_05', N], poplarO: ['nature', 'Tree_051', N], poplarR: ['nature', 'Tree_052', N], appleTree: ['nature', 'Tree_053', N],
  dead1: ['nature', 'Tree_044', N], dead2: ['nature', 'Tree_043', N],
  spine1: ['nature', 'Tree_01_snow', N], spine2: ['nature', 'Tree_02_snow', N], spine3: ['nature', 'Tree_03_snow', N],
  sbroad: ['nature', 'Tree_04_snow', N], sbroadR: ['nature', 'Tree_041_snow', N], spoplar: ['nature', 'Tree_05_snow', N], spoplarR: ['nature', 'Tree_051_snow', N],
  round: ['nature', 'Bush_01', N], round2: ['nature', 'Bush_011', N], roundO: ['nature', 'Bush_012', N], roundR: ['nature', 'Bush_013', N],
  sround: ['nature', 'Bush_01_snow', N], sround2: ['nature', 'Bush_011_snow', N],
  bush: ['nature', 'Bush_02', N * 0.8], bush2: ['nature', 'Bush_021', N * 0.8], bushO: ['nature', 'Bush_022', N * 0.8], bushR: ['nature', 'Bush_023', N * 0.8],
  grass: ['nature', 'Grass_01', N * 0.6], grass2: ['nature', 'Grass_02', N * 0.7], grassO: ['nature', 'Grass_011', N * 0.6], grassO2: ['nature', 'Grass_022', N * 0.7],
  mush1: ['nature', 'Mushroom_01', N], mush2: ['nature', 'Mushroom_02', N], mush3: ['nature', 'Mushroom_021', N], mush4: ['nature', 'Mushroom_022', N], mush5: ['nature', 'Mushroom_011', N],
  amanita: ['nature', 'Mushroom_03', N], amanita2: ['nature', 'Mushroom_03_1', N], amanita3: ['nature', 'Mushroom_03_1001', N],
  flower1: ['nature', 'Flover_01', N * 0.45], flower2: ['nature', 'Flover_012', N * 0.45], flower3: ['nature', 'Flover_014', N * 0.45], flower4: ['nature', 'Flover_013', N * 0.45],
  flower5: ['nature', 'Flover_02', N * 0.5], flower6: ['nature', 'Flover_0201', N * 0.5], flower7: ['nature', 'Flover_03', N * 0.5], flower8: ['nature', 'Flover_033', N * 0.5],
  stone1: ['nature', 'Stone_01', N * 0.6], stone2: ['nature', 'Stone_02', N * 0.6], stone3: ['nature', 'Stone_03', N * 0.6], stone4: ['nature', 'Stone_04', N * 0.6],
  plank: ['nature', 'Bridge', N],
  // platformer pack
  signArrow: ['platformer', 'Arrow_Side', { h: 1.7 }], signUp: ['platformer', 'Arrow_Up001', { h: 1.9 }],
  fence: ['platformer', 'Fince_Middle', { h: 1.0 }], bridgeArc: ['platformer', 'Bridge_Small', { h: 1.6 }],
  cannon: ['platformer', 'Cannon', { h: 1.1 }], spikeball: ['platformer', 'SpikyBall', { h: 0.9 }], coin: ['platformer', 'Coin003', { h: 0.8 }],
  fruitTree: ['platformer', 'Tree_Fruit', { h: 6.0 }], fruitBush: ['platformer', 'Bush_Fruit', { h: 1.5 }],
  rockA: ['platformer', 'Rock_1', { h: 1.0 }], rockB: ['platformer', 'Rock_3', { h: 2.2 }], crate: ['platformer', 'Cube_Crate', { h: 1.0 }],
  cloud1: ['platformer', 'Cloud_1', { h: 8 }], cloud2: ['platformer', 'Cloud_2', { h: 7 }], cloud3: ['platformer', 'Cloud_3', { h: 9 }],
  ladder: ['platformer', 'Stairs', { h: 2.4 }], leafPlant: ['platformer', 'Plant_Large', { h: 0.5 }], leafy: ['platformer', 'Grass_3', { h: 0.5 }],
  star: ['platformer', 'Star001', { h: 0.8 }], key: ['platformer', 'Key', { h: 0.5 }], rockPillar: ['platformer', 'RockPlatform_Tall001', { h: 3.2 }], rockShelf: ['platformer', 'RockPlatforms_2001', { h: 2.8 }],
  // village
  crossbow: ['village', 'Crossbow001_40', { h: 0.9 }], fakeHouse: ['village', 'house_01_51', { h: 7.5 }], farmHouse: ['village', 'farmHouse_47', { h: 8 }],
  windmill: ['village', 'fan_48', { h: 6 }], roundTree: ['village', 'Tree1_162', { h: 6 }], waterWheel: ['village', 'Cylinder_167', { h: 4 }],
  // others
  palm: ['palms', null, null],
  picnicSet: ['picnic', null, 0.012], fruits: ['fruits', null, null],
  fallenLog: ['fallen', null, { h: 1.6 }], winter: ['winter', null, null], signs: ['signs', null, null],
  hatCowboy: ['hat_cowboy', null, { w: 0.62 }], hatKnit: ['hat_knit', null, { w: 0.5 }], hatTop: ['hat_top', null, { w: 0.5 }], hatParty: ['hat_party', null, { h: 0.45 }],
  lily: ['lily', null, null], animals: ['animals', null, null], guns: ['guns', null, null],
};

// Models are stored as glTF JSON with the geometry inlined as base64. Rebuild a binary glTF
// in memory so the loader never has to fetch a data: URL (some page sandboxes forbid that).
async function fetchModel(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' ' + res.status);
  const json = await res.json();
  const parts = []; let len = 0; const offs = [];
  for (const b of json.buffers || []) {
    const m = /^data:[^,]*;base64,(.*)$/.exec(b.uri || '');
    if (!m) throw new Error('unexpected buffer in ' + url);
    const bin = atob(m[1]); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    len = (len + 3) & ~3; offs.push(len); parts.push([len, u]); len += u.length;
  }
  for (const v of json.bufferViews || []) { v.byteOffset = (v.byteOffset || 0) + offs[v.buffer || 0]; v.buffer = 0; }
  json.buffers = len ? [{ byteLength: len }] : [];
  const enc = new TextEncoder().encode(JSON.stringify(json));
  const jl = (enc.length + 3) & ~3, bl = (len + 3) & ~3;
  const out = new Uint8Array(12 + 8 + jl + (len ? 8 + bl : 0));
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true);
  out.set(enc, 20); out.fill(0x20, 20 + enc.length, 20 + jl);
  if (len) {
    const o = 20 + jl; dv.setUint32(o, bl, true); dv.setUint32(o + 4, 0x004E4942, true);
    for (const [at, u] of parts) out.set(u, o + 8 + at);
  }
  return out.buffer;
}

export class Assets {
  constructor() { this.gltf = {}; this.prefabs = {}; this.audio = {}; this.loader = new GLTFLoader(); }

  async load(onProgress) {
    const total = FILES.length; let done = 0;
    await Promise.all(FILES.map(async f => {
      this.gltf[f] = await this.loader.parseAsync(await fetchModel(BASE + 'models/' + f + '.json'), BASE + 'models/');
      done++; onProgress && onProgress(done / total, f);
    }));
    this.gltf.hero.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  }

  // find a sub-object of a gltf scene by sanitized name
  node(file, name) {
    const sc = this.gltf[file].scene;
    if (!name) return sc;
    const clean = name.replace(/[\s]/g, '_').replace(/[\[\].:\/]/g, '');
    let o = sc.getObjectByName(clean) || sc.getObjectByName(name);
    if (!o) { sc.traverse(x => { if (!o && x.name.replace(/[\s]/g, '_').replace(/[\[\].:\/]/g, '') === clean) o = x; }); }
    if (!o) { console.warn('missing node', file, name); return new THREE.Object3D(); }
    return o;
  }

  // a normalized template: base center at origin, scaled
  prefab(name, sub, scaleOverride) {
    const key = (sub ? name + '/' + sub : name) + (scaleOverride ? JSON.stringify(scaleOverride) : '');
    if (this.prefabs[key]) return this.prefabs[key];
    const d = DEFS[name]; if (!d) throw new Error('no prefab ' + name);
    let src = sub ? this.node(d[0], sub) : this.node(d[0], d[1]);
    src.updateWorldMatrix(true, true);
    const root = new THREE.Group(); root.name = key;
    const c = src.clone(true);
    // bake the source's world matrix (packs carry odd root transforms)
    c.matrixAutoUpdate = true;
    c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1);
    c.applyMatrix4(src.matrixWorld);
    root.add(c);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    let s = 1;
    const sc = scaleOverride || d[2];
    if (typeof sc === 'number') s = sc;
    else if (sc && sc.h) s = sc.h / size.y;
    else if (sc && sc.w) s = sc.w / Math.max(size.x, size.z);
    c.position.sub(new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2));
    const g = new THREE.Group(); g.add(root); root.scale.setScalar(s);
    g.userData.size = size.clone().multiplyScalar(s);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) o.material.side = THREE.FrontSide; } });
    this.prefabs[key] = g;
    return g;
  }

  make(name, sub, sc) { return this.prefab(name, sub, sc).clone(true); }

  hero() {
    const g = this.gltf.hero;
    const m = SkeletonUtils.clone(g.scene);
    return { model: m, clips: g.animations };
  }
}

// Instancing helper: one InstancedMesh per sub-mesh of a template, per chunk.
export class Instancer {
  constructor(template, capacity, { shadows = true } = {}) {
    this.parts = [];
    template.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(template.matrixWorld).invert();
    template.traverse(o => {
      if (!o.isMesh) return;
      const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const im = new THREE.InstancedMesh(o.geometry, o.material, capacity);
      im.count = 0; im.castShadow = shadows; im.receiveShadow = true;
      this.parts.push({ im, local });
    });
    this.count = 0; this.capacity = capacity;
  }
  add(matrix) {
    if (this.count >= this.capacity) return;
    const m = new THREE.Matrix4();
    for (const p of this.parts) { m.multiplyMatrices(matrix, p.local); p.im.setMatrixAt(this.count, m); }
    this.count++;
    for (const p of this.parts) p.im.count = this.count;
  }
  finish(parent) {
    for (const p of this.parts) { if (!this.count) continue; p.im.instanceMatrix.needsUpdate = true; p.im.computeBoundingSphere(); parent.add(p.im); }
  }
}
