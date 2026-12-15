import * as THREE from 'three';

// Pooled low-poly particles: leaves, dust, splashes, snow.
export class FX {
  constructor(scene, cap = 700) {
    const geo = new THREE.TetrahedronGeometry(0.09);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false;
    this.cap = cap; this.p = [];
    for (let i = 0; i < cap; i++) { this.p.push({ life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), size: 1, drag: 1, grav: 1 }); this.mesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
    this.next = 0; scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.col = new THREE.Color();
  }
  burst(pos, color, n = 20, speed = 4, opts = {}) {
    const cols = Array.isArray(color) ? color : [color];
    for (let k = 0; k < n; k++) {
      const p = this.p[this.next]; this.next = (this.next + 1) % this.cap;
      p.life = (opts.life ?? 1.2) * (0.6 + Math.random() * 0.8); p.max = p.life;
      p.pos.copy(pos); if (opts.spread) p.pos.add(new THREE.Vector3((Math.random() - 0.5) * opts.spread, (Math.random() - 0.5) * opts.spread * 0.5, (Math.random() - 0.5) * opts.spread));
      const a = Math.random() * Math.PI * 2, e = (opts.up ?? 0.6) + Math.random() * 0.6;
      p.vel.set(Math.cos(a) * speed * (0.3 + Math.random()), e * speed, Math.sin(a) * speed * (0.3 + Math.random()));
      if (opts.dir) p.vel.addScaledVector(opts.dir, 1);
      p.spin.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
      p.size = (opts.size ?? 1) * (0.6 + Math.random() * 0.9); p.drag = opts.drag ?? 1.5; p.grav = opts.grav ?? 1;
      const i = this.p.indexOf(p);
      this.mesh.setColorAt(i, this.col.set(cols[k % cols.length]));
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    for (let i = 0; i < this.cap; i++) {
      const p = this.p[i];
      if (p.life <= 0) { this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); continue; }
      p.life -= dt;
      p.vel.y -= 9 * p.grav * dt; p.vel.multiplyScalar(Math.exp(-p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.spin.x * dt; p.rot.y += p.spin.y * dt; p.rot.z += p.spin.z * dt;
      const s = p.size * Math.min(1, p.life / p.max * 3);
      this.q.setFromEuler(p.rot); this.m.compose(p.pos, this.q, this.s.set(s, s, s));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// Text on a canvas, for signs
export function textPlane(lines, w = 1.2, h = 0.6, opts = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0)'; x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = opts.color || '#3b2412'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const n = lines.length; const fs = Math.min(c.height / (n + 0.6), opts.size || 110);
  x.font = `700 ${fs}px Fredoka, "Trebuchet MS", sans-serif`;
  lines.forEach((l, i) => x.fillText(l, c.width / 2, c.height / 2 + (i - (n - 1) / 2) * fs * 1.05, c.width * 0.92));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  return m;
}
