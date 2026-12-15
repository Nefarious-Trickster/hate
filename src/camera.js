import * as THREE from 'three';
import { heightAt } from './terrain.js';

export class OrbitCam {
  constructor(camera, T) {
    this.cam = camera; this.T = T;
    this.yaw = Math.PI; this.pitch = 0.32; this.dist = 7.5; this.targetDist = 7.5;
    this.target = new THREE.Vector3(); this.cur = new THREE.Vector3(); this.shakeT = 0; this.shakeA = 0;
    this.override = null; // {pos, look, t}
    this.sens = 1;
  }
  rotate(dx, dy) { this.yaw -= dx * 0.0032 * this.sens; this.pitch = Math.max(-0.35, Math.min(1.3, this.pitch + dy * 0.0028 * this.sens)); }
  zoom(d) { this.targetDist = Math.max(3.5, Math.min(16, this.targetDist * (1 + d * 0.001))); }
  shake(a, t = 0.35) { this.shakeA = Math.max(this.shakeA, a); this.shakeT = Math.max(this.shakeT, t); }
  snap(p) { this.target.copy(p); this.cur.copy(p); }
  update(dt, focus, opts = {}) {
    const k = 1 - Math.exp(-dt * (opts.fast ? 14 : 9));
    this.target.copy(focus);
    this.cur.lerp(this.target, k);
    if (Math.abs(this.cur.y - this.target.y) > 6) this.cur.y += (this.target.y - this.cur.y) * 0.2;
    this.dist += (this.targetDist - this.dist) * Math.min(1, dt * 6);
    if (this.override) {
      const o = this.override;
      this.cam.position.lerp(o.pos, Math.min(1, dt * (o.speed || 3)));
      this.cam.lookAt(o.look);
      return;
    }
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const look = this.cur.clone().add(new THREE.Vector3(0, 0.9, 0));
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp);
    // pull in if terrain blocks
    let d = this.dist;
    for (let t = 0.6; t <= this.dist; t += 0.4) {
      const p = look.clone().addScaledVector(dir, t);
      if (p.y < heightAt(this.T, p.x, p.z) + 0.35) { d = Math.max(1.2, t - 0.4); break; }
    }
    const pos = look.clone().addScaledVector(dir, d);
    const gh = heightAt(this.T, pos.x, pos.z) + 0.45; if (pos.y < gh) pos.y = gh;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeA * Math.max(0, this.shakeT) * 2;
      pos.x += (Math.random() - 0.5) * a; pos.y += (Math.random() - 0.5) * a; pos.z += (Math.random() - 0.5) * a;
      if (this.shakeT <= 0) this.shakeA = 0;
    }
    this.cam.position.copy(pos);
    this.cam.lookAt(look);
  }
  forward() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
}
