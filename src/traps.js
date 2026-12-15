import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { textPlane } from './fx.js';

const V = () => new THREE.Vector3();
const tmp = V(), tmp2 = V();
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

export class Trap {
  constructor(g, o) { this.g = g; this.o = o; this.s = o.s ?? 0; this.t = 0; this.state = 'idle'; this.objs = []; }
  add(o) { this.g.scene.add(o); this.objs.push(o); return o; }
  get P() { return this.g.player; }
  pc() { return tmp.copy(this.g.player.pos).setY(this.g.player.pos.y + 0.6); }
  alive() { return this.g.player.mode === 'play' || this.g.player.mode === 'ragdoll' || this.g.player.mode === 'getup'; }
  reset() { }
  update(dt) { }
  tree(name, p, yaw = 0, scale = 1) {
    const pivot = new THREE.Group(); pivot.position.copy(p); pivot.rotation.y = yaw;
    const m = this.g.assets.make(name); m.scale.multiplyScalar(scale); pivot.add(m);
    this.add(pivot); return pivot;
  }
}

// helpers -----------------------------------------------------------------
function treeFor(g, s) { return g.palette(s).trap; }
function shake(o, amt, t) { o.rotation.x = Math.sin(t * 61) * amt; o.rotation.z = Math.cos(t * 53) * amt; }

// 1. A tree beside the trail bends over and slaps you across it.
// It starts its wind-up when you come within `reach` metres (along the trail) and
// swings `windup` seconds later. The swing only covers `band` metres either side of
// the trunk, so walking or running straight in gets you hit, and stopping when it
// creaks makes it miss. After a miss it needs a few seconds to stand back up.
export class Puncher extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    const w = g.width(o.s) / 2;
    this.base = g.at(o.s, this.side * (w + 1.4));
    this.root = this.tree(o.tree || treeFor(g, o.s), this.base, Math.random() * 6, o.scale || 1);
    const tp = g.at(o.s); this.tp = tp; this.dirx = tp.x - this.base.x; this.dirz = tp.z - this.base.z; const l = Math.hypot(this.dirx, this.dirz); this.dirx /= l; this.dirz /= l;
    this.axis = new THREE.Vector3(this.dirz, 0, -this.dirx); // swing toward trail
    this.q0 = this.root.quaternion.clone();
    this.power = o.power ?? 13; this.cool = 0;
    this.reach = o.reach ?? 4.5; this.band = o.band ?? 2.0; this.windup = o.windup ?? 0.6;
  }
  reset() { this.state = 'idle'; this.t = 0; this.root.quaternion.copy(this.q0); this.cool = 0; this.second = false; }
  near(lim) {
    const p = this.g.player.pos;
    return Math.abs(this.g.playerS - this.s) < lim && Math.hypot(p.x - this.tp.x, p.z - this.tp.z) < lim + 2 && Math.abs(p.y - this.tp.y) < 2.5 + Math.abs(this.g.playerS - this.s) * 0.5 && this.alive();
  }
  bend(a) { this.root.quaternion.copy(this.q0).premultiply(new THREE.Quaternion().setFromAxisAngle(this.axis, a)); }
  update(dt) {
    this.t += dt; if (this.cool > 0) this.cool -= dt;
    if (this.state === 'idle') {
      if (this.cool <= 0 && this.near(this.reach)) { this.state = 'wind'; this.t = 0; this.second = false; this.g.sfx('creak', this.base, { vol: 0.9 }); this.g.fx.burst(tmp2.copy(this.base).setY(this.base.y + 5), this.g.palette(this.s).leaf, 10, 2); }
    } else if (this.state === 'wind') {
      const wu = this.second ? 0.2 : this.windup;
      const e = this.second ? 1 : ease(this.t / wu); this.bend(-0.22 * e + Math.sin(this.t * 55) * 0.025 * e);
      if (this.t > wu) { this.state = 'swing'; this.t = 0; this.g.sfx('whoosh', this.base); this.hit = false; }
    } else if (this.state === 'swing') {
      this.bend(-0.22 + 1.29 * ease(this.t / 0.16));
      if (!this.hit && this.t > 0.05 && this.t < 0.2 && this.near(this.band)) {
        this.hit = true;
        const pw = this.power;
        this.g.knock(this.dirx * pw, pw * 0.55, this.dirz * pw, 0.9, 'Punched by a tree.');
        this.g.sfx('punch', this.g.player.pos, { vol: 1 }); this.g.cam.shake(0.5);
        this.g.fx.burst(this.g.player.center, this.g.palette(this.s).leaf, 14, 5);
      }
      if (this.t > 0.45) {
        // a double-swinger comes back for whoever walked in after the first miss
        if (this.o.double && !this.second) { this.state = 'reswing'; this.t = 0; }
        else { this.state = 'back'; this.t = 0; }
      }
    } else if (this.state === 'reswing') {
      this.bend(1.07 - 1.29 * ease(this.t / 0.3));
      if (this.t > 0.3) { this.state = 'wind'; this.t = 0; this.second = true; this.g.sfx('creak', this.base, { vol: 0.9, rate: 1.4 }); }
    } else if (this.state === 'back') {
      this.bend(1.07 * (1 - ease(this.t / 0.9)));
      if (this.t > 0.9) { this.state = 'idle'; this.cool = this.o.cooldown ?? 1.6; }
    }
  }
}

// 2. A tree falls across the trail. Afterwards it lies there as a log to hop over.
export class Faller extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    const w = g.width(o.s) / 2;
    this.base = g.at(o.s, this.side * (w + 1.0));
    const tp = g.at(o.s, -this.side * (w + 1)); this.dx = tp.x - this.base.x; this.dz = tp.z - this.base.z; const l = Math.hypot(this.dx, this.dz); this.dx /= l; this.dz /= l;
    this.root = this.tree(o.tree || treeFor(g, o.s), this.base, 0, o.scale || 1.05);
    this.axis = new THREE.Vector3(this.dz, 0, -this.dx);
    this.trigger = o.trigger ?? -7; this.len = 7.5 * (o.scale || 1.05);
    this.log = null;
  }
  reset() { this.state = 'idle'; this.t = 0; this.ang = 0; this.av = 0; this.root.quaternion.identity(); if (this.log) { this.g.phys.remove(this.log); this.log = null; } }
  update(dt) {
    const ps = this.g.playerS;
    this.t += dt;
    if (this.state === 'idle') {
      if (ps > this.s + this.trigger && ps < this.s + 4 && this.alive()) { this.state = 'creak'; this.t = 0; this.g.sfx('crack', this.base, { vol: 1 }); this.ang = 0; this.av = 0; }
    } else if (this.state === 'creak') {
      shake(this.root, 0.03, this.t);
      if (this.o.dud) { if (this.t > 1.6) { this.state = 'spent'; this.root.rotation.set(0, 0, 0); } return; }
      if (this.t > (this.o.delay ?? 0.35)) { this.state = 'fall'; this.t = 0; this.root.rotation.set(0, 0, 0); this.g.sfx('woodfall', this.base); }
    } else if (this.state === 'fall') {
      this.av += 3.6 * Math.sin(this.ang + 0.25) * dt * 3; this.ang += this.av * dt;
      if (this.ang >= Math.PI / 2 - 0.08) {
        this.ang = Math.PI / 2 - 0.08; this.state = 'down';
        this.g.sfx('thud', this.base, { vol: 1 }); this.g.sfx('woodslam', this.base); this.g.cam.shake(0.6);
        const mid = tmp2.set(this.base.x + this.dx * this.len * 0.45, 0, this.base.z + this.dz * this.len * 0.45);
        mid.y = heightAt(this.g.T, mid.x, mid.z);
        this.g.fx.burst(mid.clone().setY(mid.y + 0.4), [0x9c8466, 0xb9a585], 24, 4, { spread: 4 });
        // squash check: player within the trunk's footprint
        const p = this.g.player.pos;
        const rx = p.x - this.base.x, rz = p.z - this.base.z;
        const along = rx * this.dx + rz * this.dz, across = Math.abs(-rx * this.dz + rz * this.dx);
        if (along > 0.5 && along < this.len && across < 1.3 && Math.abs(p.y - mid.y) < 2.5) this.g.kill('Flattened by a tree.', 'crush');
        this.log = this.g.phys.addBox({ x: mid.x, y: mid.y + 0.35, z: mid.z, hx: this.len * 0.5, hy: 0.4, hz: 0.45, yaw: -Math.atan2(this.dz, this.dx), dynamic: true });
      }
      this.root.quaternion.setFromAxisAngle(this.axis, this.ang);
    }
  }
}

// 3. A shrub falls out of the sky.
export class Meteor extends Trap {
  constructor(g, o) {
    super(g, o);
    this.n = o.n ?? 1; this.items = [];
    const geo = new THREE.CircleGeometry(1.5, 20); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < this.n; i++) {
      const m = this.add(g.assets.make(o.model || g.palette(o.s).shrub)); m.visible = false; m.scale.multiplyScalar(o.size ?? 1.2);
      const sh = this.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false })));
      sh.visible = false;
      this.items.push({ m, sh, t: -1, x: 0, z: 0, y: 0 });
    }
  }
  reset() { this.state = 'idle'; this.still = 0; for (const it of this.items) { it.m.visible = false; it.sh.visible = false; it.t = -1; } }
  update(dt) {
    const ps = this.g.playerS, pl = this.g.player;
    let go;
    if (this.o.idle) {
      const near = Math.abs(ps - this.s) < (this.o.zone ?? 5);
      this.still = near && pl.onGround && Math.hypot(pl.vel.x, pl.vel.z) < 0.8 ? (this.still || 0) + dt : 0;
      go = this.still > this.o.idle;
    } else go = ps > this.s - (this.o.lead ?? 3) && ps < this.s + 6;
    if (this.state === 'idle' && go && this.alive()) {
      this.state = 'go';
      this.items.forEach((it, i) => {
        const p = this.g.player.pos, v = this.g.player.vel;
        const T = (this.o.fall ?? (this.o.idle ? 0.75 : 1.0)) + i * 0.5;
        let x, z;
        if (this.o.aim !== false) { x = p.x + v.x * T * 0.9; z = p.z + v.z * T * 0.9; }
        else { const q = this.g.at(this.s + i * 3); x = q.x; z = q.z; }
        it.x = x + (i ? (Math.random() - 0.5) * 3 : 0); it.z = z + (i ? (Math.random() - 0.5) * 3 : 0);
        it.y = heightAt(this.g.T, it.x, it.z); it.t = -i * 0.5; it.T = T - i * 0.5; it.done = false;
      });
      this.g.sfx('whooshlong', this.g.player.pos, { vol: 0.8 });
    }
    if (this.state !== 'go') return;
    let all = true;
    for (const it of this.items) {
      it.t += dt; if (it.t < 0) { all = false; continue; }
      const k = Math.min(1, it.t / it.T);
      if (!it.done) all = false;
      it.sh.visible = !it.done; it.sh.position.set(it.x, it.y + 0.05, it.z); it.sh.material.opacity = 0.15 + 0.35 * k; it.sh.scale.setScalar(0.4 + k);
      it.m.visible = true; it.m.position.set(it.x, it.y + 45 * (1 - k * k), it.z); it.m.rotation.y += dt * 3;
      if (k >= 1 && !it.done) {
        it.done = true; it.sh.visible = false;
        this.g.sfx('thud', it.m.position, { vol: 1 }); this.g.sfx('stones', it.m.position);
        this.g.fx.burst(tmp2.set(it.x, it.y + 0.4, it.z), this.g.palette(this.s).leaf, 26, 6);
        this.g.cam.shake(0.45);
        const p = this.g.player.pos;
        if (Math.hypot(p.x - it.x, p.z - it.z) < (this.o.radius ?? 1.7) && Math.abs(p.y - it.y) < 2.5) this.g.kill(this.o.cause || 'Hit by a falling shrub.', 'crush');
      }
    }
  }
}

// 4. Palm tree lobbing coconuts at you.
export class Coconut extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    this.base = g.at(o.s, this.side * (g.width(o.s) / 2 + (o.off ?? 3)));
    const palm = g.assets.make('palm', 'PalmTreeSet_LP027', { h: 9 });
    this.root = new THREE.Group(); this.root.position.copy(this.base); this.root.add(palm); this.add(this.root);
    this.top = this.base.clone().setY(this.base.y + 8);
    this.cool = 1 + Math.random(); this.range = o.range ?? 16;
  }
  reset() { this.cool = 1.2; }
  update(dt) {
    const p = this.g.player.pos; const d = p.distanceTo(this.base);
    this.cool -= dt;
    if (this.cool <= 0 && d < this.range && this.alive()) {
      this.cool = this.o.rate ?? 2.2;
      const T = 0.9 + d * 0.025;
      const tgt = tmp2.copy(p).addScaledVector(this.g.player.vel, T * 0.5); tgt.y += 0.6;
      const v = new THREE.Vector3((tgt.x - this.top.x) / T, (tgt.y - this.top.y + 0.5 * 18 * T * T) / T, (tgt.z - this.top.z) / T);
      this.g.shoot({ model: 'coconut', pos: this.top.clone(), vel: v, grav: 18, r: 0.55, life: 4, kind: o => this.g.knock(o.vel.x * 0.35, 5, o.vel.z * 0.35, 0.5, 'Coconut.'), sfx: 'plop', hitSfx: 'woodhit' });
      this.g.sfx('whoosh', this.top, { vol: 0.5 });
      shake(this.root, 0.02, 1);
    }
  }
}

// 5. A crossbow pops out of a tree's canopy.
export class Crossbow extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    this.base = g.at(o.s, this.side * (g.width(o.s) / 2 + (o.off ?? 4)));
    this.root = this.tree(o.tree || treeFor(g, o.s), this.base, Math.random() * 6, 1.1);
    this.gun = g.assets.make('crossbow'); this.gun.scale.multiplyScalar(1.3);
    this.mount = new THREE.Group(); this.mount.add(this.gun); this.gun.rotation.y = Math.PI / 2;
    this.mount.position.copy(this.base).setY(this.base.y + (o.h ?? 3.6));
    this.add(this.mount); this.mount.scale.setScalar(0.01);
    this.range = o.range ?? 14; this.cool = 0;
  }
  reset() { this.state = 'idle'; this.t = 0; this.mount.scale.setScalar(0.01); this.cool = 0; }
  update(dt) {
    const p = this.g.player.pos; const d = p.distanceTo(this.mount.position);
    this.t += dt; this.cool -= dt;
    const aim = () => { const c = this.pc(); this.mount.lookAt(c); };
    if (this.state === 'idle') {
      if (d < this.range && this.alive() && this.cool <= 0) { this.state = 'pop'; this.t = 0; this.g.sfx('cloth', this.mount.position); this.g.fx.burst(this.mount.position, this.g.palette(this.s).leaf, 10, 3); }
    } else if (this.state === 'pop') {
      this.mount.scale.setScalar(Math.max(0.01, ease(this.t / 0.25))); aim();
      if (this.t > 0.25) { this.state = 'aim'; this.t = 0; this.g.sfx('crack', this.mount.position, { rate: 2 }); }
    } else if (this.state === 'aim') {
      aim();
      if (this.t > (this.o.aimTime ?? 0.7)) {
        this.state = 'fired'; this.t = 0;
        const c = this.pc().clone(); const from = this.mount.position.clone();
        const dir = c.sub(from).normalize();
        this.g.shoot({ model: 'bolt', pos: from.addScaledVector(dir, 0.6), vel: dir.multiplyScalar(this.o.speed ?? 20), grav: 0, r: 0.45, life: 2, kind: () => this.g.kill('Shot by a tree.', 'shot') });
        this.g.sfx('shot', this.mount.position, { vol: 0.9, rate: 1.3 });
      }
      if (d > this.range * 1.3 || !this.alive()) { this.state = 'hide'; this.t = 0; }
    } else if (this.state === 'fired') {
      if (this.t > (this.o.reload ?? 1.4)) { this.state = d < this.range && this.alive() ? 'aim' : 'hide'; this.t = 0; }
    } else if (this.state === 'hide') {
      this.mount.scale.setScalar(Math.max(0.01, 1 - ease(this.t / 0.3)));
      if (this.t > 0.3) { this.state = 'idle'; this.cool = 0.8; }
    }
  }
}

// 6. Roots burst out of the path and throw you.
export class Roots extends Trap {
  constructor(g, o) {
    super(g, o);
    this.p = g.at(o.s, o.side ?? 0);
    const geo = new THREE.CircleGeometry(1.2, 9); geo.rotateX(-Math.PI / 2);
    this.patch = this.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: g.palette(o.s).pathDark, transparent: true, opacity: 0.35 })));
    this.patch.position.copy(this.p).setY(this.p.y + 0.03);
    this.spikes = [];
    for (let i = 0; i < 5; i++) {
      const r = g.assets.make('dead1'); r.scale.setScalar(0.28); const a = i / 5 * Math.PI * 2;
      r.position.set(this.p.x + Math.cos(a) * 0.7, this.p.y - 2, this.p.z + Math.sin(a) * 0.7); r.rotation.set(Math.cos(a) * 0.5, a, Math.sin(a) * 0.5);
      this.add(r); this.spikes.push(r);
    }
  }
  reset() { this.state = 'idle'; this.t = 0; for (const r of this.spikes) r.position.y = this.p.y - 2; }
  update(dt) {
    const p = this.g.player.pos; this.t += dt;
    if (this.state === 'idle') {
      if (Math.hypot(p.x - this.p.x, p.z - this.p.z) < (this.o.r ?? 0.95) && this.g.player.onGround && Math.abs(p.y - this.p.y) < 1.2 && this.g.player.mode === 'play') { this.state = 'pop'; this.t = 0; this.g.sfx('crack', this.p, { vol: 1, rate: 0.8 }); }
    } else if (this.state === 'pop') {
      if (this.t > (this.o.delay ?? 0.12)) {
        this.state = 'up'; this.t = 0;
        let dx = this.o.dx ?? 0, dz = this.o.dz ?? 0;
        if (this.o.toward != null) { const q = this.g.at(this.o.toward); dx = q.x - this.p.x; dz = q.z - this.p.z; const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
        else if (this.o.lateral) { const side = this.o.lateral; const q = this.g.at(this.s, side * 5); dx = q.x - this.p.x; dz = q.z - this.p.z; const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
        const hp = this.o.h ?? 4;
        if (Math.hypot(p.x - this.p.x, p.z - this.p.z) < (this.o.r ?? 0.95) + 0.35 && p.y - heightAt(this.g.T, p.x, p.z) < 0.6) {
          this.g.knock(dx * hp, this.o.up ?? 15, dz * hp, 0.6, null);
          this.g.sfx('boinglong', this.p, { vol: 0.6, rate: 0.7 });
        }
        this.g.sfx('woodbreak', this.p); this.g.fx.burst(this.p.clone().setY(this.p.y + 0.3), [0x6b4a2b, 0x8a6a42], 20, 5);
      }
    } else if (this.state === 'up') {
      for (const r of this.spikes) r.position.y = this.p.y - 2 + 2.1 * ease(this.t / 0.15);
      if (this.t > 1.6) { this.state = 'down'; this.t = 0; }
    } else if (this.state === 'down') {
      for (const r of this.spikes) r.position.y = this.p.y + 0.1 - 2.1 * ease(this.t / 0.8);
      if (this.t > 1.2) { this.state = this.o.once ? 'spent' : 'idle'; }
    }
  }
}

// 7. A bush with a cannon in it.
export class Bazooka extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    this.base = g.at(o.s, this.side * (g.width(o.s) / 2 + (o.off ?? 5)));
    const bush = g.assets.make(g.palette(o.s).bigBush); bush.scale.multiplyScalar(1.8); bush.position.copy(this.base); this.add(bush);
    this.gun = g.assets.make('cannon'); this.mount = new THREE.Group(); this.mount.add(this.gun); this.gun.rotation.y = Math.PI;
    this.mount.position.copy(this.base).setY(this.base.y + 1.0); this.add(this.mount);
    this.cool = 1.5; this.range = o.range ?? 22;
  }
  reset() { this.cool = 1.5; }
  update(dt) {
    const p = this.g.player.pos, d = p.distanceTo(this.base);
    const c = this.pc(); this.mount.lookAt(c.x, this.mount.position.y + 0.5, c.z);
    this.cool -= dt;
    if (this.cool <= 0 && d < this.range && d > 4 && this.alive()) {
      this.cool = this.o.rate ?? 2.6;
      const T = 1.1 + d * 0.035, from = this.mount.position.clone().setY(this.mount.position.y + 0.4);
      const tgt = tmp2.copy(p).addScaledVector(this.g.player.vel, T * 0.4);
      const v = new THREE.Vector3((tgt.x - from.x) / T, (tgt.y - from.y + 0.5 * 14 * T * T) / T, (tgt.z - from.z) / T);
      this.g.shoot({ model: 'spikeball', pos: from, vel: v, grav: 14, r: 0.6, life: 5, explode: 2.8, cause: 'Shelled by a bush.', sfx: null });
      this.g.sfx('explosion', from, { vol: 0.5, rate: 1.6 }); this.g.fx.burst(from, [0x777777, 0xaaaaaa], 10, 2, { grav: -0.2 });
    }
  }
}

// 8. Checkpoint flags (real or not).
export class Flag extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? 0;
    this.home = g.at(o.s, this.side);
    this.root = new THREE.Group(); this.add(this.root);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), new THREE.MeshLambertMaterial({ color: 0x8b6a45 }));
    pole.position.y = 1.3; pole.castShadow = true; this.root.add(pole);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe0c050 })); knob.position.y = 2.62; this.root.add(knob);
    const geo = new THREE.PlaneGeometry(1.1, 0.7, 8, 3); geo.translate(0.55, 0, 0);
    this.cloth = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xd94b3d, side: THREE.DoubleSide }));
    this.cloth.position.y = 2.2; this.cloth.castShadow = true; this.root.add(this.cloth);
    this.clothBase = geo.attributes.position.array.slice();
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.18, 8), new THREE.MeshLambertMaterial({ color: 0x8a8d8f })); st.position.y = 0.09; this.root.add(st);
    this.kind = o.kind || 'real'; this.hops = o.hops ?? 3; this.idx = o.idx;
    this.reset();
  }
  setLit(on) { this.lit = on; this.cloth.material.color.set(on ? 0x4fbf5a : 0xd94b3d); }
  reset() {
    this.state = 'idle'; this.t = 0; this.hopN = 0; this.cur = this.home.clone(); this.root.position.copy(this.home); this.root.rotation.set(0, 0, 0); this.root.visible = true;
    if (this.kind === 'bait') this.setLit(false);
    if (this.kind === 'run' && this.o.leap && this.g.flagHopsDone && this.g.flagHopsDone[this.idx]) { this.state = 'gone'; this.root.visible = false; return; }
    if (this.kind === 'run' && this.g.flagHopsDone && this.g.flagHopsDone[this.idx]) { this.hopN = this.hops; this.cur = this.g.at(this.s + this.hops * (this.o.hopLen ?? 14), this.side); this.root.position.copy(this.cur); }
  }
  update(dt) {
    this.t += dt;
    const a = this.cloth.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) { const x = this.clothBase[i * 3]; a.array[i * 3 + 2] = Math.sin(x * 4 - this.g.time * 6) * 0.08 * x; }
    a.needsUpdate = true;
    const p = this.g.player.pos, d = Math.hypot(p.x - this.root.position.x, p.z - this.root.position.z);
    if (this.state === 'idle') {
      if (d < 1.6 && Math.abs(p.y - this.root.position.y) < 2 && this.g.player.mode === 'play') {
        if (this.kind === 'run' && this.hopN < this.hops) { this.state = 'hop'; this.t = 0; this.from = this.root.position.clone(); this.hopN++; this.to = this.g.at(this.s + this.hopN * (this.o.hopLen ?? 14), this.side); if (this.o.leap && this.hopN >= this.hops) { this.to = this.g.at(this.s + (this.hopN - 0.5) * (this.o.hopLen ?? 14), this.g.downhillSide(this.s) * 9); this.to.y -= 14; this.leaping = true; } this.g.sfx('boing', this.from, { rate: 1.4 }); if (this.hopN >= this.hops) { this.g.flagHopsDone = this.g.flagHopsDone || {}; this.g.flagHopsDone[this.idx] = true; } }
        else if (this.kind === 'slap') { this.state = 'slap'; this.t = 0; }
        else if (this.kind === 'bait') { if (!this.lit) { this.setLit(true); this.g.sfx('bell', this.root.position, { vol: 0.8 }); this.g.toast('Checkpoint'); } }
        else if (this.kind === 'run' && this.o.leap) { }
        else if (!this.lit) { this.g.checkpoint(this); }
      } else if (this.kind === 'run' && this.hopN < this.hops && d < 4.5) { shake(this.root, 0.05, this.g.time); }
    } else if (this.state === 'hop') {
      const k = Math.min(1, this.t / 0.9);
      this.root.position.lerpVectors(this.from, this.to, k); this.root.position.y += Math.sin(k * Math.PI) * 3.5;
      this.root.rotation.y = k * Math.PI * 2;
      if (k >= 1) {
        if (this.leaping) { this.leaping = false; this.state = 'gone'; this.root.visible = false; return; }
        this.state = 'idle'; this.root.rotation.set(0, 0, 0); this.g.sfx('thud', this.to, { vol: 0.5 }); this.g.fx.burst(this.to, [0xb48c5a, 0x9c7a4a], 10, 2);
      }
    } else if (this.state === 'slap') {
      const k = this.t / 0.2; this.root.rotation.z = -Math.sin(Math.min(1, k) * Math.PI) * 1.2;
      if (this.t > 0.08 && !this.hit) {
        this.hit = true; const dx = p.x - this.root.position.x, dz = p.z - this.root.position.z, l = Math.hypot(dx, dz) || 1;
        this.g.knock(dx / l * 11, 7, dz / l * 11, 0.8, null); this.g.sfx('woodhit', p); this.g.cam.shake(0.4);
      }
      if (this.t > 0.5) { this.state = 'idle'; this.root.rotation.z = 0; this.hit = false; this.kind = 'real'; }
    }
  }
}

// 9. A branch steals your hat and puts it somewhere annoying.
export class HatThief extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    this.base = g.at(o.s, this.side * (g.width(o.s) / 2 + 1.8));
    this.root = this.tree(o.tree || treeFor(g, o.s), this.base, 0, 1.1);
    this.dest = o.dest ? g.at(o.dest[0], o.dest[1], o.dest[2] ?? 0) : g.at(o.s + 12, this.side * 9);
    this.dest.y = heightAt(g.T, this.dest.x, this.dest.z) + (o.dest?.[2] ?? 0) + 0.05;
    this.hat = null;
  }
  reset() { if (this.state === 'flying') this.state = 'stolen'; }
  update(dt) {
    const p = this.g.player.pos; this.t += dt;
    if (this.state === 'idle') {
      if (Math.hypot(p.x - this.base.x, p.z - this.base.z) < 3.2 && this.g.player.mode === 'play' && !this.g.player.hatOff) {
        this.state = 'flying'; this.t = 0; this.g.player.loseHat();
        this.hat = this.g.makeHatCopy(); this.add(this.hat);
        this.from = this.g.player.pos.clone().setY(this.g.player.pos.y + 1.15);
        this.g.sfx('cloth', p); this.g.fx.burst(this.from, this.g.palette(this.s).leaf, 10, 3);
        shake(this.root, 0.05, 1);
      }
    } else if (this.state === 'flying') {
      const k = Math.min(1, this.t / 1.4);
      this.hat.position.lerpVectors(this.from, this.dest, k); this.hat.position.y += Math.sin(k * Math.PI) * 6;
      this.hat.rotation.y += dt * 8;
      if (k >= 1) this.state = 'stolen';
    } else if (this.state === 'stolen') {
      this.hat.position.copy(this.dest); this.hat.rotation.y += dt;
      this.hat.position.y = this.dest.y + 0.3 + Math.sin(this.g.time * 2) * 0.08;
      if (p.distanceTo(this.dest) < 1.3) { this.state = 'done'; this.hat.visible = false; this.g.player.restoreHat(); this.g.sfx('coins', p); this.g.toast('Got your hat back.'); }
    }
  }
}

// 10. Fake floor over a gap (collapses), or a real plank bridge that collapses late.
export class Lid extends Trap {
  constructor(g, o) {
    super(g, o);
    this.mode = o.mode || 'fake';
    const s0 = o.s0, s1 = o.s1, mid = (s0 + s1) / 2, len = s1 - s0 + (this.mode === 'fake' ? 1.2 : 2.6);
    const c = g.at(mid), w = g.width(mid);
    this.yaw = -c.h + Math.PI / 2; // local x along trail
    this.pieces = [];
    const n = this.mode === 'fake' ? 1 : Math.ceil(len / 1.1);
    for (let i = 0; i < n; i++) {
      let m;
      if (this.mode === 'fake') {
        // painted to match the path right before the hole, so it reads as more path
        const q = g.at(s0 - 0.8), T = g.T, cc = Math.round(q.z - T.z0) * T.W + Math.round(q.x - T.x0);
        const col = T.vcol ? new THREE.Color().setRGB(T.vcol[cc * 3], T.vcol[cc * 3 + 1], T.vcol[cc * 3 + 2], THREE.LinearSRGBColorSpace) : new THREE.Color(g.palette(mid).path);
        m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, w + 0.9), new THREE.MeshLambertMaterial({ color: col, flatShading: true }));
      } else {
        m = g.assets.make('plank'); m.scale.set(1.5, 1.4, (w + 0.5) / 2.1);
        const grp = new THREE.Group(); grp.add(m); m.rotation.y = Math.PI / 2; m = grp;
      }
      const off = this.mode === 'fake' ? 0 : -len / 2 + (i + 0.5) * (len / n);
      const pos = g.at(mid); pos.y = c.y - (this.mode === 'fake' ? 0.055 : 0.06);
      pos.x += Math.sin(c.h) * off; pos.z += -Math.cos(c.h) * off;
      m.position.copy(pos); m.rotation.y = this.yaw; m.receiveShadow = true; m.castShadow = true;
      this.add(m);
      const col = g.phys.addBox({ x: pos.x, y: c.y - 0.2, z: pos.z, hx: this.mode === 'fake' ? len / 2 : len / n / 2, hy: 0.2, hz: w / 2 + 0.2, yaw: this.yaw, dynamic: true });
      const piece = { m, col, home: pos.clone(), fall: 0, t: -1, vy: 0 };
      col.onStand = () => { if (piece.t < 0 && this.armed) piece.t = 0; };
      this.pieces.push(piece);
    }
    this.armed = true;
  }
  reset() {
    this.uses = (this.uses || 0);
    for (const p of this.pieces) { p.t = -1; p.vy = 0; p.m.position.copy(p.home); p.m.rotation.set(0, this.yaw, 0); p.col.active = true; if (!this.g.phys.dynamic.includes(p.col)) this.g.phys.dynamic.push(p.col); p.m.visible = true; }
    // a fake floor only fools you once; next time it holds
    this.armed = !(this.mode === 'fake' && this.fooled);
  }
  update(dt) {
    for (const p of this.pieces) {
      if (p.t < 0) continue;
      p.t += dt;
      const delay = this.mode === 'fake' ? 0.12 : (this.o.delay ?? 0.55);
      if (p.t > delay && p.col.active) {
        p.col.active = false; this.fooled = true;
        this.g.sfx(this.mode === 'fake' ? 'cloth' : 'woodbreak', p.home, { vol: 1 });
        this.g.fx.burst(p.home, this.g.palette(this.s).leaf, this.mode === 'fake' ? 30 : 6, 2, { spread: 2 });
        if (this.mode === 'fake') { this.g.fx.burst(p.home, [this.g.palette(this.s).path], 25, 1.5, { spread: 3 }); }
      }
      if (!p.col.active) {
        p.vy -= 20 * dt; p.m.position.y += p.vy * dt; p.m.rotation.z += dt * 1.5;
        if (p.m.position.y < p.home.y - 25) p.m.visible = false;
      } else if (p.t > 0) { p.m.position.y = p.home.y + Math.sin(p.t * 60) * 0.02; }
    }
  }
}

// 11. Thorns spring up from the ground.
export class Thorns extends Trap {
  constructor(g, o) {
    super(g, o);
    this.items = [];
    const mat = new THREE.MeshLambertMaterial({ color: 0x4a3423, flatShading: true });
    const geo = new THREE.ConeGeometry(0.12, 1.0, 5); geo.translate(0, 0.5, 0);
    const len = o.len ?? 3, w = g.width(o.s);
    for (let i = 0; i < len * 5; i++) {
      const ss = o.s - len / 2 + Math.random() * len, side = (Math.random() - 0.5) * w;
      const p = g.at(ss, side); p.y = heightAt(g.T, p.x, p.z);
      const m = new THREE.Mesh(geo, mat); m.position.copy(p).setY(p.y - 1.1); m.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5); m.scale.y = 0.7 + Math.random() * 0.6;
      this.add(m); this.items.push({ m, y: p.y });
    }
    this.c = g.at(o.s); this.len = len; this.w = w;
  }
  reset() { this.state = 'idle'; this.t = 0; for (const it of this.items) it.m.position.y = it.y - 1.1; }
  update(dt) {
    this.t += dt; const ps = this.g.playerS, p = this.g.player.pos;
    const inside = Math.abs(ps - this.s) < this.len / 2 + 0.2 && p.distanceTo(this.c) < this.len / 2 + this.w;
    if (this.state === 'idle' && Math.abs(ps - this.s) < this.len / 2 + (this.o.reach ?? 3.0) && p.distanceTo(this.c) < this.len + this.w && this.alive()) { this.state = 'up'; this.t = 0; this.g.sfx('crack', this.c, { rate: 1.6 }); }
    if (this.state === 'up') {
      const k = ease(this.t / 0.1);
      for (const it of this.items) it.m.position.y = it.y - 1.1 + k * 1.1;
      if (this.t > 0.08 && inside && Math.abs(p.y - this.c.y) < 1.2) this.g.kill('Thorns.', 'spike');
      if (this.t > 1.4) { this.state = 'down'; this.t = 0; }
    } else if (this.state === 'down') {
      for (const it of this.items) it.m.position.y = it.y - 1.1 * ease(this.t / 0.6);
      if (this.t > 1.2) this.state = 'idle';
    }
  }
}

// 12. Trail sign. Some are honest.
export class Sign extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? -g.uphillSide(o.s) * -1;
    const p = g.at(o.s, (o.side ?? 1) * (g.width(o.s) / 2 + 0.7)); p.y = heightAt(g.T, p.x, p.z);
    this.root = new THREE.Group(); this.root.position.copy(p); this.add(this.root);
    const sign = g.assets.make('signs', o.arrow ? 'sign3' : 'sign1', { h: 2.0 }); this.root.add(sign);
    const txt = textPlane(o.text, 1.15, 0.6, { color: '#2b1a0c' }); txt.position.set(0, 1.42, 0.09); this.root.add(txt);
    const txt2 = txt.clone(); txt2.rotation.y = Math.PI; txt2.position.z = -0.09; this.root.add(txt2);
    const to = g.at(o.s + (o.face ?? -4)); this.root.lookAt(to.x, p.y, to.z);
    if (o.yaw != null) this.root.rotation.y += o.yaw;
    this.base = p; this.kind = o.kind || 'normal';
    g.phys.addCyl({ x: p.x, z: p.z, r: 0.12, y0: p.y, y1: p.y + 2 });
  }
  reset() { this.state = 'idle'; this.t = 0; this.root.rotation.z = 0; }
  update(dt) {
    if (this.kind !== 'slap') return;
    const p = this.g.player.pos; this.t += dt;
    if (this.state === 'idle' && p.distanceTo(this.base) < 2.3 && this.g.player.mode === 'play') { this.state = 'spin'; this.t = 0; this.hit = false; this.g.sfx('squeak', this.base); }
    if (this.state === 'spin') {
      this.root.rotation.y += dt * 25;
      if (!this.hit && this.t > 0.15) { this.hit = true; const dx = p.x - this.base.x, dz = p.z - this.base.z, l = Math.hypot(dx, dz) || 1; this.g.knock(dx / l * 9, 6, dz / l * 9, 0.7, null); this.g.sfx('woodhit', p, { vol: 1 }); this.g.cam.shake(0.3); }
      if (this.t > 0.6) { this.state = 'spent'; }
    }
  }
}

// 13. Logs rolling down the trail toward you.
export class LogRoll extends Trap {
  constructor(g, o) {
    super(g, o);
    this.s0 = o.s0; this.s1 = o.s1; this.s = (o.s0 + o.s1) / 2; this.logs = [];
    for (let i = 0; i < (o.n ?? 3); i++) {
      const m = g.assets.make('fallenLog', 'Object_25', 1); const sz = m.userData.size;
      m.scale.set((g.width(o.s1) + 0.6) / sz.x, 0.8 / sz.y, 0.8 / sz.z); m.position.y = -0.4;
      const piv = new THREE.Group(); const inner = new THREE.Group(); inner.add(m);
      piv.add(inner); this.add(piv); piv.visible = false;
      this.logs.push({ piv, inner, s: -1, v: 0 });
    }
    this.cool = 0;
  }
  reset() { for (const l of this.logs) { l.s = -1; l.piv.visible = false; } this.cool = 0.5; }
  update(dt) {
    const ps = this.g.playerS; this.cool -= dt;
    const arm = this.o.chase ? ps > this.s0 + 4 && ps < this.s0 + 10 : ps > this.s0 - 5 && ps < this.s1 - 6;
    if (arm && this.cool <= 0 && this.alive()) {
      const l = this.logs.find(l => l.s < 0);
      if (l) { l.s = this.o.chase ? this.s0 : this.s1; l.v = this.o.chase ? 3 : 0; l.piv.visible = true; this.cool = this.o.rate ?? 2.6; this.g.sfx('stones', this.g.at(this.s1), { vol: 0.8, range: 60 }); }
    }
    const p = this.g.player.pos;
    for (const l of this.logs) {
      if (l.s < 0) continue;
      l.v = Math.min(this.o.speed ?? 6, l.v + 9 * dt); l.s += (this.o.chase ? 1 : -1) * l.v * dt;
      const q = this.g.at(l.s); const r = 0.4;
      l.piv.position.set(q.x, q.y + r, q.z); l.piv.rotation.y = -q.h; l.inner.rotation.x -= l.v * dt / r;
      if (Math.abs(this.g.playerS - l.s) < 0.7 && p.y - q.y < 0.55 && p.y - q.y > -1 && Math.hypot(p.x - q.x, p.z - q.z) < this.g.width(l.s)) {
        const side = this.g.downhillSide(l.s);
        const dir = this.g.at(l.s, side * 3); const dx = dir.x - q.x, dz = dir.z - q.z, ll = Math.hypot(dx, dz);
        this.g.knock(dx / ll * 7 - Math.sin(q.h) * 6, 8, dz / ll * 7 + Math.cos(q.h) * 6, 0.9, 'Rolled over.');
        this.g.sfx('woodhit', p, { vol: 1 }); this.g.cam.shake(0.5);
      }
      if (this.o.chase ? l.s > this.s1 : l.s < this.s0 - 8) { l.s = -1; l.piv.visible = false; this.g.sfx('thud', q, { vol: 0.4 }); }
    }
  }
}

// 14. Trees that move only while you're not looking at them.
export class Watcher extends Trap {
  constructor(g, o) {
    super(g, o);
    this.home = g.at(o.s, o.side * (g.width(o.s) / 2 + (o.off ?? 5)));
    this.home.y = heightAt(g.T, this.home.x, this.home.z);
    this.root = this.tree(o.tree || treeFor(g, o.s), this.home, Math.random() * 6, 1.05);
    this.pos = this.home.clone(); this.cool = 0;
  }
  reset() { this.pos.copy(this.home); this.root.position.copy(this.home); this.cool = 0; this.t = 0; }
  update(dt) {
    const p = this.g.player.pos; this.t += dt; this.cool -= dt;
    const cam = this.g.camera.position, fwd = this.g.camDir;
    const tx = this.pos.x - cam.x, tz = this.pos.z - cam.z, tl = Math.hypot(tx, tz);
    const seen = (tx * fwd.x + tz * fwd.z) / tl > 0.62 && !this.g.paused;
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
    // only while you're passing its stretch of trail, and it doesn't wander far from home
    if (!this.alive() || d > 25 || Math.abs(this.g.playerS - this.s) > 12) return;
    if (!seen && d > 1.2 && Math.hypot(this.pos.x + dx / d * 0.1 - this.home.x, this.pos.z + dz / d * 0.1 - this.home.z) < 7) {
      const sp = (this.o.speed ?? 5.5) * dt;
      this.pos.x += dx / d * sp; this.pos.z += dz / d * sp; this.pos.y = heightAt(this.g.T, this.pos.x, this.pos.z);
      this.root.position.copy(this.pos); this.root.rotation.x = 0; this.moved = true;
      if (Math.random() < dt * 3) this.g.sfx('step_stone', this.pos, { vol: 0.5, rate: 0.6 });
    } else if (seen && this.moved) { shake(this.root, 0.008, this.t); }
    if (d < 1.4 && this.cool <= 0 && Math.abs(p.y - this.pos.y) < 2) {
      this.cool = 2; const side = this.g.downhillSide(this.g.playerS);
      const q = this.g.at(this.g.playerS, side * 4); const ex = q.x - p.x, ez = q.z - p.z, el = Math.hypot(ex, ez) || 1;
      this.g.knock(ex / el * 10 + dx / d * 3, 7, ez / el * 10 + dz / d * 3, 0.8, null);
      this.g.sfx('woodhit', p, { vol: 1 }); this.g.cam.shake(0.4);
    }
  }
}

// 15. A bent palm. Step on its leaves and it flings you a long way back.
export class Catapult extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    this.base = g.at(o.s, this.side * (g.width(o.s) / 2 + 2.6));
    this.pad = g.at(o.s, 0);
    this.root = new THREE.Group(); this.root.position.copy(this.base); this.add(this.root);
    const palm = g.assets.make('palm', 'PalmTreeSet_LP025', { h: 6 }); this.root.add(palm);
    this.root.lookAt(this.pad.x, this.base.y, this.pad.z); palm.rotation.y = -Math.PI / 2;
    this.leaf = g.assets.make('leafPlant'); this.leaf.scale.multiplyScalar(2.6); this.leaf.position.copy(this.pad).setY(this.pad.y + 0.02); this.add(this.leaf);
    this.target = g.at(o.land, o.landSide ?? 0); this.target.y = heightAt(g.T, this.target.x, this.target.z);
  }
  reset() { this.state = 'idle'; this.t = 0; this.root.rotation.x = 0; }
  update(dt) {
    const p = this.g.player.pos; this.t += dt;
    if (this.state === 'idle' && Math.hypot(p.x - this.pad.x, p.z - this.pad.z) < (this.o.r ?? 0.9) && Math.abs(p.y - this.pad.y) < 0.4 && this.g.player.mode === 'play') {
      this.state = 'load'; this.t = 0; this.g.sfx('creak', this.base, { vol: 1, rate: 0.7 });
    } else if (this.state === 'load' && this.t > 0.3) {
      this.state = 'fling'; this.t = 0;
      if (Math.hypot(p.x - this.pad.x, p.z - this.pad.z) < (this.o.r ?? 0.9) + 0.6) {
        const T = this.o.flight ?? 5.5, G = 24;
        const vx = (this.target.x - p.x) / T, vz = (this.target.z - p.z) / T, vy = (this.target.y - p.y + 0.5 * G * T * T) / T;
        this.g.knock(vx, vy, vz, T * 0.9, null);
        this.g.sfx('boinglong', p, { vol: 1, rate: 0.6 }); this.g.sfx('whooshlong', p);
        this.g.fx.burst(this.pad, this.g.palette(this.s).leaf, 20, 6);
        this.g.onCatapult && this.g.onCatapult();
      }
    } else if (this.state === 'fling') {
      this.leaf.position.y = this.pad.y + Math.sin(Math.min(1, this.t / 0.3) * Math.PI) * 2;
      if (this.t > 1) { this.state = 'idle'; this.leaf.position.y = this.pad.y + 0.02; }
    }
  }
}

// 16. Lily pads across water; some sink under you.
export class Pads extends Trap {
  constructor(g, o) {
    super(g, o);
    this.pads = [];
    const s0 = o.s0 - 1.7, s1 = o.s1 + 1.7, n = o.n ?? 3;
    const surf = g.at(s0).y - 0.4;
    for (let i = 0; i < n; i++) {
      const s = s0 + (i + 0.5) * (s1 - s0) / n;
      const p = g.at(s, (o.zig ? (i % 2 ? 0.9 : -0.9) : 0)); p.y = surf + 0.12;
      const m = g.assets.make('lily', i % 3 === 2 ? 'LillyRotted' : 'Lilly', { w: Math.max(1.9, (s1 - s0) / n + 0.2) }); m.position.copy(p); m.rotation.y = Math.random() * 6; this.add(m);
      const sinks = o.sink ? o.sink.includes(i) : false;
      const hs = Math.max(0.85, (s1 - s0) / n / 2 + 0.05);
      const col = g.phys.addBox({ x: p.x, y: p.y - 0.1, z: p.z, hx: hs, hy: 0.12, hz: hs, yaw: -g.at(s).h, dynamic: true, floor: true, solid: false });
      const pad = { m, col, home: p.clone(), sinks, t: -1 };
      col.onStand = () => { if (pad.t < 0) { pad.t = 0; this.g.sfx('step_wet', p, { vol: 0.8 }); } };
      this.pads.push(pad);
    }
  }
  reset() { for (const p of this.pads) { p.t = -1; p.m.position.copy(p.home); p.col.y = p.home.y - 0.1; p.col.active = true; if (!this.g.phys.dynamic.includes(p.col)) this.g.phys.dynamic.push(p.col); } }
  update(dt) {
    for (const p of this.pads) {
      if (p.t < 0) continue; p.t += dt;
      if (p.sinks && p.t > 0.35) {
        const dy = Math.min(1.6, (p.t - 0.35) * 1.2);
        p.m.position.y = p.home.y - dy; p.col.y = p.home.y - 0.1 - dy; p.col.vy = -1.2;
        if (p.t > 0.35 && p.t < 0.4) this.g.sfx('splash', p.home, { vol: 0.5 });
      } else { p.m.position.y = p.home.y - 0.05 * Math.exp(-p.t * 4) * Math.sin(p.t * 20); }
    }
  }
}

// 17. Fruit dropping from the canopy.
export class FruitRain extends Trap {
  constructor(g, o) { super(g, o); this.s0 = o.s0; this.s1 = o.s1; this.s = (o.s0 + o.s1) / 2; this.cool = 0; }
  update(dt) {
    const ps = this.g.playerS; this.cool -= dt;
    if (ps > this.s0 && ps < this.s1 && this.cool <= 0 && this.alive()) {
      this.cool = this.o.rate ?? 0.5;
      const p = this.g.player.pos, v = this.g.player.vel;
      const x = p.x + v.x * 0.9 + (Math.random() - 0.5) * 5, z = p.z + v.z * 0.9 + (Math.random() - 0.5) * 5;
      const y = heightAt(this.g.T, x, z) + 9;
      this.g.shoot({ model: 'apple', pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(0, -2, 0), grav: 18, r: 0.5, life: 3, kind: o => { const pl = this.g.player; if (pl.mode === 'play') { pl.vel.y = Math.max(pl.vel.y, 3.5); pl.onGround = false; this.g.cam.shake(0.15); } }, hitSfx: 'plop' });
    }
  }
}

// 18. A tree breathes out a gale that shoves you sideways.
export class Gust extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    this.base = g.at(o.s, this.side * (g.width(o.s) / 2 + 3));
    this.root = this.tree(o.tree || treeFor(g, o.s), this.base, 0, 1.25);
    const tp = g.at(o.s); this.dx = tp.x - this.base.x; this.dz = tp.z - this.base.z; const l = Math.hypot(this.dx, this.dz); this.dx /= l; this.dz /= l;
    this.cool = o.phase ?? 1; this.period = o.period ?? 4.2;
  }
  reset() { this.state = 'idle'; this.t = 0; this.cool = this.o.phase ?? 1; this.root.scale.setScalar(1); }
  update(dt) {
    const p = this.g.player.pos; const d = Math.hypot(p.x - this.base.x, p.z - this.base.z);
    this.t += dt; this.cool -= dt;
    if (this.state === 'idle' && this.cool <= 0 && d < 22) { this.state = 'inhale'; this.t = 0; this.g.sfx('creak', this.base, { rate: 0.6 }); }
    else if (this.state === 'inhale') { this.root.scale.setScalar(1 + 0.12 * ease(this.t / 0.8)); if (this.t > 0.8) { this.state = 'blow'; this.t = 0; this.g.sfx('whooshlong', this.base, { vol: 1 }); } }
    else if (this.state === 'blow') {
      this.root.scale.setScalar(1.12 - 0.12 * ease(this.t / 1.8));
      const along = (p.x - this.base.x) * this.dx + (p.z - this.base.z) * this.dz, across = Math.abs(-(p.x - this.base.x) * this.dz + (p.z - this.base.z) * this.dx);
      const inCone = along > 0 && along < 16 && across < 3 + along * 0.4;
      const f = inCone ? (this.o.force ?? 20) : 0;
      this.g.player.windX += this.dx * f; this.g.player.windZ += this.dz * f;
      if (Math.random() < 0.6) this.g.fx.burst(tmp2.copy(this.base).setY(this.base.y + 2.5 + Math.random() * 2), this.g.palette(this.s).leaf, 2, 1, { dir: new THREE.Vector3(this.dx * 14, 0, this.dz * 14), grav: 0.05, drag: 0.3, life: 1.6 });
      if (this.t > 1.8) { this.state = 'idle'; this.cool = this.period; }
    }
  }
}

// 19. Bouncy mushroom (sometimes bouncy in the wrong direction).
export class Bouncer extends Trap {
  constructor(g, o) {
    super(g, o);
    this.p = g.at(o.s, o.side ?? 0); this.p.y = heightAt(g.T, this.p.x, this.p.z);
    const W = o.size ?? 2.4;
    this.m = g.assets.make('amanita', null, { h: 1.0 }); this.m.scale.set(W, 0.95, W); this.m.position.copy(this.p); this.add(this.m);
    this.sx = W;
    const top = this.p.y + 0.9;
    this.col = g.phys.addBox({ x: this.p.x, y: top - 0.2, z: this.p.z, hx: 0.46 * W, hy: 0.2, hz: 0.46 * W, dynamic: true, floor: true, solid: false });
    g.phys.addCyl({ x: this.p.x, z: this.p.z, r: 0.3, y0: this.p.y, y1: top - 0.1 });
    this.col.onStand = () => this.bounce();
    this.top = top; this.t = 9;
  }
  bounce() {
    const pl = this.g.player;
    if (this.t < 0.3 || pl.vel.y > 1) return; // passing up through the cap doesn't count
    this.t = 0;
    let dx = 0, dz = 0;
    if (this.o.toward != null) { const tw = this.o.toward + (this.o.alt && this.o.fake !== 'once' ? 0 : 0); const q = this.g.at(tw, this.o.towardSide ?? 0); dx = q.x - this.p.x; dz = q.z - this.p.z; const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
    const f = this.o.fwd ?? 3;
    if (this.o.fake) {
      pl.knock(dx * f, this.o.up ?? 16, dz * f, 0.8, null);
      if (this.o.fake === 'once' && this.o.alt) this.o = { ...this.o, ...this.o.alt, fake: false };
      this.g.sfx('boing', this.p, { vol: 1, rate: 0.7 }); return;
    }
    else { pl.vel.set(dx * f, this.o.up ?? 15.5, dz * f); pl.onGround = false; pl.pos.y += 0.05; pl.play('Jump', 0.05, 1.2); }
    this.g.sfx('boing', this.p, { vol: 1 });
  }
  update(dt) { this.t += dt; const k = Math.max(0, 1 - this.t * 4); this.m.scale.y = 0.95 * (1 - 0.3 * Math.sin(k * Math.PI)); }
}

// 20. Puffball that scrambles your legs.
export class Spores extends Trap {
  constructor(g, o) {
    super(g, o);
    this.p = g.at(o.s, o.side ?? 0); this.p.y = heightAt(g.T, this.p.x, this.p.z);
    this.m = g.assets.make('mush1', null, { h: 0.9 }); this.m.position.copy(this.p); this.add(this.m);
    this.m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(0xc9a0ff)); } });
  }
  reset() { this.state = 'idle'; this.m.visible = true; }
  update(dt) {
    const p = this.g.player.pos;
    if (this.state === 'idle' && p.distanceTo(this.p) < (this.o.r ?? 2.2) && this.alive()) {
      this.state = 'popped'; this.m.visible = false;
      this.g.fx.burst(this.p.clone().setY(this.p.y + 0.5), [0xb887ff, 0xe0c8ff, 0x9a5cf0], 50, 3, { grav: -0.05, drag: 1.2, life: 2.5, spread: 1.5 });
      this.g.sfx('plop', this.p, { rate: 0.6, vol: 1 }); this.g.player.invert = this.o.time ?? 7;
    }
  }
}

// 21. Two trees clap together across the trail.
export class Clapper extends Trap {
  constructor(g, o) {
    super(g, o);
    const w = g.width(o.s) / 2 + 0.8;
    this.a = g.at(o.s, -w); this.b = g.at(o.s, w); this.c = g.at(o.s);
    // on the cliff side the ground drops away; keep the trunk at the path's lip, not down the cliff
    for (const q of [this.a, this.b]) q.y = Math.max(heightAt(g.T, q.x, q.z), this.c.y - 0.25);
    this.ra = this.tree(o.tree || treeFor(g, o.s), this.a, 0, 1); this.rb = this.tree(o.tree || treeFor(g, o.s), this.b, 0, 1);
    this.axA = new THREE.Vector3(this.b.z - this.a.z, 0, -(this.b.x - this.a.x)).normalize();
    this.period = o.period ?? 2.4; this.phase = o.phase ?? 0; this.wasShut = false;
  }
  update(dt) {
    const tt = (this.g.time + this.phase) % this.period / this.period;
    // closed for a short window
    const k = tt < 0.55 ? 0 : tt < 0.7 ? ease((tt - 0.55) / 0.15) : tt < 0.8 ? 1 : 1 - ease((tt - 0.8) / 0.2);
    const ang = 0.62 * k;
    this.ra.quaternion.setFromAxisAngle(this.axA, ang); this.rb.quaternion.setFromAxisAngle(this.axA, -ang);
    const shut = k > 0.95;
    if (shut && !this.wasShut) {
      this.g.sfx('woodslam', this.c, { vol: 1, range: 35 }); this.g.fx.burst(this.c.clone().setY(this.c.y + 4), this.g.palette(this.s).leaf, 10, 3);
      const p = this.g.player.pos;
      if (Math.abs(this.g.playerS - this.s) < 1.3 && Math.abs(p.y - this.c.y) < 3 && p.distanceTo(this.c) < 3) this.g.kill('Clapped.', 'crush');
    }
    this.wasShut = shut;
  }
}

// 22. Laser-sighted pine.
export class Sniper extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    this.base = g.at(o.s, this.side * (o.off ?? 16)); this.base.y = heightAt(g.T, this.base.x, this.base.z);
    this.root = this.tree(o.tree || treeFor(g, o.s), this.base, 0, 1.4);
    this.muzzle = this.base.clone().setY(this.base.y + 6);
    const geo = new THREE.CylinderGeometry(0.02, 0.02, 1, 4); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);
    this.laser = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.8 })); this.add(this.laser); this.laser.visible = false;
    this.aim = this.muzzle.clone(); this.range = o.range ?? 26;
  }
  reset() { this.state = 'idle'; this.t = 0; this.laser.visible = false; }
  update(dt) {
    const c = this.pc(); const d = c.distanceTo(this.muzzle); this.t += dt;
    if (this.state === 'idle') { if (d < this.range && this.alive()) { this.state = 'track'; this.t = 0; this.aim.copy(c).add(new THREE.Vector3(3, 2, 3)); } return; }
    const lock = this.o.lock ?? 1.7;
    if (this.t < lock - 0.55) this.aim.lerp(c, 1 - Math.exp(-dt * (this.o.track ?? 2.2)));
    this.laser.visible = true; this.laser.position.copy(this.muzzle); this.laser.lookAt(this.aim);
    this.laser.scale.set(1, 1, this.muzzle.distanceTo(this.aim) + 1);
    this.laser.material.opacity = 0.4 + 0.4 * Math.sin(this.t * (this.t > lock - 0.55 ? 40 : 10));
    if (d > this.range * 1.2 || !this.alive()) { this.reset(); return; }
    if (this.t > lock) {
      this.g.sfx('shot', this.muzzle, { vol: 1, range: 80, rate: 0.8 });
      if (this.aim.distanceTo(c) < 0.75) this.g.kill('Sniped by a pine.', 'shot');
      else this.g.fx.burst(this.aim, [0x9c8466, 0xcccccc], 8, 3);
      this.state = 'idle'; this.t = 0; this.laser.visible = false; this.cooldown = 1;
    }
  }
}

// 23. Ice patch.
export class Ice extends Trap {
  constructor(g, o) {
    super(g, o); this.s0 = o.s0; this.s1 = o.s1; this.s = (o.s0 + o.s1) / 2;
    const pos = [], idx = [];
    for (let s = o.s0, k = 0; s <= o.s1 + 0.01; s += 1, k++) {
      const w = g.width(s) / 2 + 0.25, a = g.at(s, -w), b = g.at(s, w), c = g.at(s);
      const j = () => (Math.random() - 0.5) * 0.25;
      pos.push(a.x, c.y + 0.05, a.z + j(), b.x, c.y + 0.05, b.z + j());
      if (k) { const i = k * 2; idx.push(i - 2, i, i - 1, i - 1, i, i + 1); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.7, shininess: 140, specular: 0xffffff, side: THREE.DoubleSide, flatShading: true }));
    m.receiveShadow = true; this.add(m);
  }
  update(dt) { const ps = this.g.playerS; if (ps > this.s0 && ps < this.s1) this.g.player.ice = 1; }
}

// 24. A tree that steps into your way when it hears you coming, then shoves.
export class Blocker extends Trap {
  constructor(g, o) {
    super(g, o);
    this.side = o.side ?? g.uphillSide(o.s);
    this.home = g.at(o.s, this.side * (g.width(o.s) / 2 + 3)); this.home.y = heightAt(g.T, this.home.x, this.home.z);
    this.dest = g.at(o.s, 0);
    this.root = this.tree(o.tree || treeFor(g, o.s), this.home, 0, 1);
    this.col = g.phys.addCyl({ x: this.home.x, z: this.home.z, r: 0.5, y0: this.home.y, y1: this.home.y + 6, dynamic: true });
  }
  reset() { this.state = 'idle'; this.t = 0; this.root.position.copy(this.home); this.col.x = this.home.x; this.col.z = this.home.z; }
  update(dt) {
    const ps = this.g.playerS; this.t += dt;
    if (this.state === 'idle' && ps > this.s - (this.o.trigger ?? 9) && ps < this.s && this.alive()) { this.state = 'step'; this.t = 0; this.g.sfx('stones', this.home, { rate: 0.6 }); }
    if (this.state === 'step') {
      const k = ease(this.t / 0.5);
      this.root.position.lerpVectors(this.home, this.dest, k); this.root.position.y += Math.abs(Math.sin(k * Math.PI * 3)) * 0.4;
      this.col.x = this.root.position.x; this.col.z = this.root.position.z;
      if (k >= 1) { this.state = 'stand'; this.g.sfx('thud', this.dest); this.g.cam.shake(0.25); }
    }
  }
}

// 25. An invisible branch over a gap. Jump and you hit your head on it.
export class Bonk extends Trap {
  constructor(g, o) {
    super(g, o);
    this.c = g.at(o.s);
    const m = g.assets.make('fallenLog', 'Object_25', 1); const sz = m.userData.size;
    m.scale.set(3.4 / sz.x, 0.45 / sz.y, 0.45 / sz.z);
    this.m = new THREE.Group(); this.m.add(m); this.m.visible = false; this.add(this.m);
  }
  reset() { this.state = 'idle'; this.m.visible = false; }
  update(dt) {
    const pl = this.g.player, p = pl.pos;
    if (this.state !== 'idle') return;
    if (pl.mode === 'play' && !pl.onGround && pl.vel.y > 0.5 && Math.abs(this.g.playerS - this.s) < (this.o.r ?? 2.8) && p.y > this.c.y + 0.15) {
      this.state = 'hit';
      this.m.visible = true; this.m.position.set(p.x, p.y + 1.45, p.z); this.m.rotation.y = -this.c.h;
      pl.vel.set(pl.vel.x * 0.15, -3, pl.vel.z * 0.15);
      this.g.sfx('woodhit', p, { vol: 1 }); this.g.cam.shake(0.35);
      this.g.fx.burst(this.m.position, this.g.palette(this.s).leaf, 12, 3);
    }
  }
}
