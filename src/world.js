import * as THREE from 'three';
import { BIOMES, ZONES } from './layout.js';
import { vnoise, heightAt } from './terrain.js';
import { Instancer } from './assets.js';

const CH = 64;

export function zoneBiome(z) { return BIOMES[ZONES[Math.max(0, Math.min(ZONES.length - 1, z))].id]; }

export function buildTerrainMesh(T, scene) {
  const L = T.L;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const group = new THREE.Group(); group.name = 'terrain';
  const col = new THREE.Color(), c2 = new THREE.Color(), c3 = new THREE.Color();
  const biomeCols = ZONES.map(z => { const b = BIOMES[z.id]; return { grass: new THREE.Color(b.grass), grass2: new THREE.Color(b.grass2), path: new THREE.Color(b.path), rock: new THREE.Color(b.rock) }; });
  const blendZone = (i, key, out) => {
    const s = L.s[i], z = L.zone[i];
    const s0 = L.zoneStarts[z], s1 = L.zoneStarts[z + 1];
    out.copy(biomeCols[z][key]);
    const B = 22;
    if (z > 0 && s - s0 < B) out.lerp(biomeCols[z - 1][key], 0.5 * (1 - (s - s0) / B));
    else if (z < ZONES.length - 1 && s1 - s < B) out.lerp(biomeCols[z + 1][key], 0.5 * (1 - (s1 - s) / B));
    return out;
  };
  const sand = new THREE.Color(0xe6d29c), bed = new THREE.Color(0x6b5a3a), pit = new THREE.Color(0x2a2118), lagBed = new THREE.Color(0xcfc08a);
  for (let cz0 = 0; cz0 < T.H - 1; cz0 += CH) for (let cx0 = 0; cx0 < T.W - 1; cx0 += CH) {
    const w = Math.min(CH, T.W - 1 - cx0) + 1, hgt = Math.min(CH, T.H - 1 - cz0) + 1;
    const pos = new Float32Array(w * hgt * 3), cols = new Float32Array(w * hgt * 3);
    let k = 0;
    for (let z = 0; z < hgt; z++) for (let x = 0; x < w; x++) {
      const cx = cx0 + x, cz = cz0 + z, c = cz * T.W + cx;
      const wx = cx + T.x0, wz = cz + T.z0;
      pos[k] = wx; pos[k + 1] = T.h[c]; pos[k + 2] = wz;
      const i = T.near[c];
      const d = T.dist[c], hw = L.w[i] / 2;
      // slope
      const hx = T.h[Math.min(c + 1, T.h.length - 1)] - T.h[Math.max(c - 1, 0)], hz = T.h[Math.min(c + T.W, T.h.length - 1)] - T.h[Math.max(c - T.W, 0)];
      const slope = Math.hypot(hx, hz) / 2;
      blendZone(i, 'grass', col);
      blendZone(i, 'grass2', c2);
      const n = vnoise(wx * 0.07, wz * 0.07) * 0.5 + 0.5;
      col.lerp(c2, n);
      const kind = T.kind[c];
      if (kind === 3) col.lerp(sand, 0.85);
      if (kind === 4) col.copy(L.zone[i] === 6 ? lagBed : bed);
      if (kind === 5) col.copy(pit);
      // path
      if (kind !== 4 && kind !== 5) {
        const t = kind === 7 ? 0 : (L.flags[i] & 24) ? Math.min(1, Math.max(0, (hw + 0.2 - d) / 0.5)) : Math.min(1, Math.max(0, (hw + 0.9 - d) / 1.4));
        if (t > 0) { blendZone(i, 'path', c3); col.lerp(c3, t * (0.85 + 0.15 * vnoise(wx * 0.5, wz * 0.5))); }
      }
      // rock on steep ground
      const sg = Math.min(1, Math.max(0, (slope - 0.7) / 0.4));
      if (sg > 0 && kind !== 1) col.multiplyScalar(1 - 0.22 * sg);
      const r = Math.min(1, Math.max(0, (slope - 1.35) / 0.6)) * (0.55 + 0.45 * Math.max(0, vnoise(wx * 0.05, wz * 0.05)));
      if (r > 0 && kind !== 1) { blendZone(i, 'rock', c3); c3.offsetHSL(0, 0, vnoise(wx * 0.3, T.h[c] * 0.25) * 0.06); col.lerp(c3, r); }
      if (kind === 7) { blendZone(i, 'rock', c3); col.lerp(c3, 0.7).multiplyScalar(Math.max(0.45, 1 - (L.y[i] - T.h[c]) * 0.05)); }
      const j = 1 + (hashf(cx, cz) - 0.5) * 0.07;
      cols[k] = col.r * j; cols[k + 1] = col.g * j; cols[k + 2] = col.b * j;
      if (!T.vcol) T.vcol = new Float32Array(T.W * T.H * 3);
      T.vcol[c * 3] = cols[k]; T.vcol[c * 3 + 1] = cols[k + 1]; T.vcol[c * 3 + 2] = cols[k + 2];
      k += 3;
    }
    const idx = [];
    for (let z = 0; z < hgt - 1; z++) for (let x = 0; x < w - 1; x++) {
      const a = z * w + x, b = a + 1, d = a + w, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false;
    group.add(m);
  }
  scene.add(group);
  return group;
}

function hashf(x, z) { let n = x * 374761393 + z * 668265263; n = (n ^ (n >> 13)) * 1274126177; return ((n ^ (n >> 16)) & 0xffff) / 0xffff; }

export function buildWater(T, scene) {
  const out = [];
  for (const p of T.L.pads) {
    if (p.kind !== 'water') continue;
    const zid = ZONES[p.zone].id;
    const color = zid === 'lagoon' ? 0x3fc7d9 : 0x5b7d5e;
    const geo = new THREE.PlaneGeometry(p.l + 16, p.w + 16, 24, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshPhongMaterial({ color, transparent: true, opacity: zid === 'lagoon' ? 0.78 : 0.82, shininess: zid === 'lagoon' ? 90 : 120, specular: zid === 'lagoon' ? 0x667777 : 0x8a9a7a, flatShading: true });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(p.cx, p.surface, p.cz);
    m.rotation.y = -p.ang + Math.PI / 2;
    m.receiveShadow = true;
    m.userData.base = geo.attributes.position.array.slice();
    scene.add(m);
    out.push(m);
  }
  return out;
}

export function animateWater(list, t) {
  for (const m of list) {
    const a = m.geometry.attributes.position, b = m.userData.base;
    for (let i = 0; i < a.count; i++) {
      const x = b[i * 3], z = b[i * 3 + 2];
      a.array[i * 3 + 1] = Math.sin(x * 0.35 + t * 1.3) * 0.06 + Math.cos(z * 0.4 + t * 1.1) * 0.06;
    }
    a.needsUpdate = true;
  }
}

export class Sky {
  constructor(scene) {
    const geo = new THREE.SphereGeometry(900, 32, 16);
    this.uni = { top: { value: new THREE.Color(0x6fb6e8) }, bot: { value: new THREE.Color(0xd9f0fb) }, sunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bot; uniform vec3 sunDir; varying vec3 vP;
        void main(){ float h = clamp(vP.y*1.6+0.12,0.0,1.0); vec3 c = mix(bot, top, pow(h,0.8));
          float s = max(dot(vP, sunDir),0.0); c += vec3(1.0,0.92,0.7)*pow(s,350.0)*1.4 + vec3(1.0,0.85,0.6)*pow(s,8.0)*0.18;
          gl_FragColor = vec4(c,1.0); }`,
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.renderOrder = -1; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
}

// Atmosphere per zone, blended smoothly
export class Atmosphere {
  constructor(scene, sky, hemi, sun) {
    this.scene = scene; this.sky = sky; this.hemi = hemi; this.sun = sun;
    this.cur = { fog: new THREE.Color(0xbfe3f2), top: new THREE.Color(0x6fb6e8), bot: new THREE.Color(0xd9f0fb), sun: 1 };
    scene.fog = new THREE.Fog(this.cur.fog.getHex(), 70, 340);
  }
  update(zone, dt) {
    const b = zoneBiome(zone), k = 1 - Math.exp(-dt * 0.8);
    this.cur.fog.lerp(new THREE.Color(b.fog), k);
    this.cur.top.lerp(new THREE.Color(b.sky[0]), k);
    this.cur.bot.lerp(new THREE.Color(b.sky[1]), k);
    this.cur.sun += (b.sun - this.cur.sun) * k;
    this.scene.fog.color.copy(this.cur.fog);
    const near = ZONES[zone].id === 'watch' ? 25 : ZONES[zone].id === 'swamp' ? 35 : 70;
    const far = ZONES[zone].id === 'watch' ? 150 : ZONES[zone].id === 'swamp' ? 190 : 360;
    this.scene.fog.near += (near - this.scene.fog.near) * k; this.scene.fog.far += (far - this.scene.fog.far) * k;
    this.sky.uni.top.value.copy(this.cur.top); this.sky.uni.bot.value.copy(this.cur.fog).lerp(this.cur.bot, 0.5);
    this.sun.intensity = 2.3 * this.cur.sun;
    this.hemi.intensity = 1.15 * (0.55 + 0.45 * this.cur.sun);
    this.hemi.color.copy(this.cur.top).lerp(new THREE.Color(0xffffff), 0.5);
  }
}

// ---------- decoration ----------
const PALETTES = {
  meadow: { trees: ['broad', 'round', 'round2', 'poplar', 'pine1'], small: ['flower1', 'flower5', 'grass', 'grass2', 'grass', 'bush', 'stone2'], treeDensity: 0.55, smallDensity: 1.8 },
  pine: { trees: ['pine1', 'pine2', 'pine3', 'pine1b', 'pine2b', 'pine3b'], small: ['grass', 'bush2', 'mush2', 'stone1', 'stone3', 'grass2'], treeDensity: 1.3, smallDensity: 1.2 },
  cliff: { trees: ['pine1', 'pine2', 'poplar', 'round'], small: ['stone1', 'stone2', 'grass', 'bush', 'flower7'], treeDensity: 0.45, smallDensity: 1.0 },
  mush: { trees: ['round', 'round2', 'mush1', 'mush5', 'amanita', 'broad'], small: ['mush2', 'mush3', 'amanita2', 'amanita', 'grass2', 'grass'], treeDensity: 0.9, smallDensity: 1.6 },
  swamp: { trees: ['dead1', 'dead2', 'pine3b', 'round2'], small: ['grass', 'grass2', 'mush4', 'stone4', 'bush2'], treeDensity: 0.6, smallDensity: 1.2 },
  orchard: { trees: ['appleTree', 'fruitTree', 'appleTree', 'round', 'poplar'], small: ['flower5', 'fruitBush', 'grass', 'grass2', 'grass'], treeDensity: 0.8, smallDensity: 1.5 },
  lagoon: { trees: ['palm', 'palm', 'round', 'bush'], small: ['grass', 'leafPlant', 'stone2', 'flower8'], treeDensity: 0.45, smallDensity: 1.0 },
  autumn: { trees: ['broadO', 'broadR', 'poplarO', 'poplarR', 'roundO', 'roundR'], small: ['grassO', 'grassO2', 'bushO', 'bushR', 'mush2', 'stone1'], treeDensity: 1.1, smallDensity: 1.6 },
  dead: { trees: ['dead1', 'dead2', 'dead1', 'pine3b'], small: ['grassO2', 'stone3', 'stone4', 'mush4'], treeDensity: 0.9, smallDensity: 0.9 },
  watch: { trees: ['pine1b', 'pine2b', 'poplar', 'pine3b', 'dead1'], small: ['grass2', 'stone3', 'mush1', 'bush2'], treeDensity: 1.4, smallDensity: 0.8 },
  snow: { trees: ['spine1', 'spine2', 'spine3', 'spoplar', 'sbroad'], small: ['sround', 'stone3', 'sround2'], treeDensity: 1.0, smallDensity: 0.6 },
  summit: { trees: ['spine1', 'spine2', 'spine3', 'spoplarR', 'sbroadR'], small: ['sround', 'stone1', 'sround2'], treeDensity: 0.7, smallDensity: 0.6 },
};
const PALMS = ['PalmTreeSet_LP011', 'PalmTreeSet_LP020', 'PalmTreeSet_LP024', 'PalmTreeSet_LP026', 'PalmTreeSet_LP027', 'PalmTreeSet_LP028'];

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function decorate(T, assets, scene, physics, exclusions) {
  const L = T.L, R = rng(1234);
  // instancers per (chunk, kind, prefab): lets the frustum and a distance check drop whole chunks
  const CHK = 96;
  const inst = {}, chunks = {};
  let curX = 0, curZ = 0;
  const get = (z, name, sub, cap, shadows, small) => {
    const cx = Math.floor(curX / CHK), cz = Math.floor(curZ / CHK);
    const ck = cx + ',' + cz + (small ? 's' : 't');
    if (!chunks[ck]) { const g = new THREE.Group(); g.userData.c = new THREE.Vector3((cx + 0.5) * CHK, 0, (cz + 0.5) * CHK); g.userData.small = small; chunks[ck] = { g, keys: [] }; }
    const key = ck + '|' + name + '|' + (sub || '') + '|' + (shadows ? 1 : 0);
    if (!inst[key]) {
      const tpl = name === 'palm' ? assets.prefab('palm', sub, { h: 8 + (PALMS.indexOf(sub) % 3) }) : assets.prefab(name);
      inst[key] = new Instancer(tpl, cap, { shadows }); inst[key].chunk = ck;
    }
    return inst[key];
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const excluded = (x, z) => { for (const e of exclusions) { const dx = x - e.x, dz = z - e.z; if (dx * dx + dz * dz < e.r * e.r) return true; } return false; };
  const okCell = (x, z, minD) => {
    const cx = Math.round(x - T.x0), cz = Math.round(z - T.z0);
    if (cx < 1 || cz < 1 || cx >= T.W - 1 || cz >= T.H - 1) return null;
    const c = cz * T.W + cx;
    const i = T.near[c];
    if (T.dist[c] < L.w[i] / 2 + minD) return null;
    if (T.kind[c] === 4 || T.kind[c] === 5) return null;
    const sl = Math.hypot(T.h[c + 1] - T.h[c - 1], T.h[c + T.W] - T.h[c - T.W]) / 2;
    return { c, i, sl };
  };
  for (let i = 0; i < L.n; i += 3) {
    const z = L.zone[i], pal = PALETTES[ZONES[z].id];
    const h = L.h[i], rx = Math.cos(h), rz = Math.sin(h);
    for (const side of [-1, 1]) {
      // trees: a few near, more far
      const nT = pal.treeDensity * 0.75;
      for (let k = 0; k < 5; k++) {
        if (R() > nT / 3 * 1.6) continue;
        const dist = L.w[i] / 2 + 2.2 + Math.pow(R(), 1.1) * (k < 3 ? 30 : 60);
        const x = L.x[i] + rx * side * dist + (R() - 0.5) * 3, zz = L.z[i] + rz * side * dist + (R() - 0.5) * 3;
        const info = okCell(x, zz, 2.0); if (!info || info.sl > 2.2) continue;
        if (excluded(x, zz)) continue;
        const zone2 = L.zone[info.i];
        const p2 = PALETTES[ZONES[zone2].id];
        let name = p2.trees[Math.floor(R() * p2.trees.length)];
        let sub = null; if (name === 'palm') sub = PALMS[Math.floor(R() * PALMS.length)];
        const y = heightAt(T, x, zz) - 0.15 - info.sl * 0.7;
        const s = 0.8 + R() * 0.45;
        q.setFromAxisAngle(up, R() * Math.PI * 2);
        m.compose(pv.set(x, y, zz), q, sv.set(s, s * (0.9 + R() * 0.25), s));
        curX = x; curZ = zz; get(zone2, name, sub, 400, T.dist[info.c] - L.w[info.i] / 2 < 26, false).add(m);
        if (T.dist[info.c] - L.w[info.i] / 2 < 9 && physics) physics.addCyl({ x, z: zz, r: name.startsWith('round') || name.startsWith('mush') || name === 'amanita' ? 0.6 * s : 0.32 * s, y0: y, y1: y + 6, tag: 'tree' });
      }
      // small things
      const nS = pal.smallDensity;
      for (let k = 0; k < 4; k++) {
        if (R() > nS / 4 * 1.2) continue;
        const dist = L.w[i] / 2 + 0.6 + Math.pow(R(), 1.6) * 20;
        const x = L.x[i] + rx * side * dist + (R() - 0.5) * 2, zz = L.z[i] + rz * side * dist + (R() - 0.5) * 2;
        const info = okCell(x, zz, 0.4); if (!info || info.sl > 1.5) continue;
        if (excluded(x, zz)) continue;
        const zone2 = L.zone[info.i];
        const p2 = PALETTES[ZONES[zone2].id];
        let name = info.sl > 0.95 ? (ZONES[zone2].id === 'snow' || ZONES[zone2].id === 'summit' ? 'stone3' : 'stone' + (1 + Math.floor(R() * 4))) : p2.small[Math.floor(R() * p2.small.length)];
        const y = heightAt(T, x, zz) - 0.05;
        const s = (0.7 + R() * 0.6) * (name.startsWith('stone') ? 0.42 : 1);
        q.setFromAxisAngle(up, R() * Math.PI * 2);
        m.compose(pv.set(x, y, zz), q, sv.set(s, s, s));
        curX = x; curZ = zz; get(zone2, name, null, 400, false, true).add(m);
      }
    }
  }
  const g = new THREE.Group(); g.name = 'deco';
  for (const k in inst) inst[k].finish(chunks[inst[k].chunk].g);
  const list = [];
  for (const k in chunks) { g.add(chunks[k].g); list.push(chunks[k].g); }
  scene.add(g);
  g.userData.chunks = list;
  return g;
}

export function buildClouds(T, assets, scene) {
  const R = rng(99), g = new THREE.Group();
  const L = T.L;
  for (let k = 0; k < 40; k++) {
    const i = Math.floor(R() * L.n);
    const c = assets.make(['cloud1', 'cloud2', 'cloud3'][k % 3]);
    c.position.set(L.x[i] + (R() - 0.5) * 300, L.y[i] + 55 + R() * 60, L.z[i] + (R() - 0.5) * 300);
    c.scale.setScalar(1.5 + R() * 2.5);
    c.rotation.y = R() * 6;
    c.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.material = o.material.clone(); o.material.fog = false; o.material.emissive = new THREE.Color(0x555555); } });
    c.userData.v = 0.6 + R();
    g.add(c);
  }
  scene.add(g);
  return g;
}
