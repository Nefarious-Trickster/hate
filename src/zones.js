// Content for the twelve zones. Positions are trail distances relative to each zone's start.
import * as THREE from 'three';
import * as TR from './traps.js';
import { heightAt } from './terrain.js';
import { textPlane } from './fx.js';

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

// A narrow mossy log laid across a hole.
export class LogBridge extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    const s0 = o.s0, s1 = o.s1, mid = (s0 + s1) / 2, len = s1 - s0 + 2.6;
    const c = g.at(mid), side = o.side ?? 0;
    const p = g.at(mid, side);
    const m = g.assets.make('fallenLog', 'Object_25', 1);
    const sz = m.userData.size;
    const long = Math.max(sz.x, sz.z);
    const grp = new THREE.Group(); grp.add(m);
    if (sz.z > sz.x) m.rotation.y = Math.PI / 2;
    grp.scale.set(len / long, 0.9 / sz.y, 0.95 / Math.min(sz.x, sz.z));
    grp.position.set(p.x, c.y - 0.62, p.z); grp.rotation.y = -c.h + Math.PI / 2;
    this.add(grp);
    g.phys.addBox({ x: p.x, y: c.y - 0.2, z: p.z, hx: len / 2, hy: 0.2, hz: o.hz ?? 0.42, yaw: -c.h + Math.PI / 2 });
  }
}

// A plank walkway (static) across a hole.
export class Planks extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    const s0 = o.s0, s1 = o.s1, mid = (s0 + s1) / 2, len = s1 - s0 + 1.6;
    const c = g.at(mid), w = o.w ?? g.width(mid);
    const yaw = -c.h + Math.PI / 2, n = Math.ceil(len / 1.1);
    for (let i = 0; i < n; i++) {
      const off = -len / 2 + (i + 0.5) * (len / n);
      const m = g.assets.make('plank'); m.scale.set(1.5, 1.4, (w + 0.5) / 2.1);
      const grp = new THREE.Group(); grp.add(m); m.rotation.y = Math.PI / 2;
      grp.position.set(c.x + Math.sin(c.h) * off, c.y - 0.06, c.z - Math.cos(c.h) * off); grp.rotation.y = yaw;
      this.add(grp);
    }
    g.phys.addBox({ x: c.x, y: c.y - 0.2, z: c.z, hx: len / 2, hy: 0.2, hz: w / 2 + 0.2, yaw });
  }
}

// A hat lying somewhere off the trail.
export class Pickup extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    this.p = g.at(o.s, o.side, 0); this.p.y = heightAt(g.T, this.p.x, this.p.z) + (o.up ?? 0) + 0.45;
    const map = { cowboy: 'hatCowboy', knit: 'hatKnit', top: 'hatTop', party: 'hatParty' };
    this.m = g.assets.make(map[o.hat]); this.m.scale.multiplyScalar(1.4); this.m.position.copy(this.p); this.add(this.m);
    this.hat = o.hat; this.taken = g.hasHat(o.hat); this.m.visible = !this.taken;
  }
  update(dt) {
    if (this.taken) return;
    this.m.rotation.y += dt * 1.5; this.m.position.y = this.p.y + Math.sin(this.g.time * 2.2) * 0.12;
    if (Math.random() < dt * 4) this.g.fx.burst(this.p, [0xfff2a8, 0xffffff], 1, 0.8, { grav: -0.1, life: 1 });
    if (this.g.player.pos.distanceTo(this.p) < 1.3 && this.alive()) { this.taken = true; this.m.visible = false; this.g.gotHat(this.hat); }
  }
}

// Somebody else's house with a HOME sign. The credits start, then the door kicks you out.
export class FakeHome extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    const side = o.side ?? -1, w = g.width(o.s) / 2;
    this.side = side;
    const hp = g.at(o.s + 2, side * 12.5); hp.y = g.at(o.s).y - 0.2;
    const house = g.assets.make('fakeHouse'); house.position.copy(hp); this.add(house);
    const look = g.at(o.s + 2); house.lookAt(look.x, hp.y, look.z);
    house.rotation.y += o.houseYaw ?? 0;
    g.phys.addCyl({ x: hp.x, z: hp.z, r: 3.6, y0: hp.y, y1: hp.y + 7 });
    const mb = g.at(o.s - 2.5, side * (w + 0.8)); mb.y = heightAt(g.T, mb.x, mb.z);
    const box = g.assets.make('winter', 'Cube.035', { h: 1.25 }); box.position.copy(mb); box.lookAt(g.at(o.s - 2.5).x, mb.y, g.at(o.s - 2.5).z); this.add(box);
    const lbl = textPlane(['HOME'], 0.7, 0.25, { color: '#ffffff' }); lbl.position.set(0, 1.0, 0.34); box.add(lbl);
    g.phys.addCyl({ x: mb.x, z: mb.z, r: 0.3, y0: mb.y, y1: mb.y + 1.3 });
    this.door = g.at(o.s + 2, side * 8.4);
    this.home = hp;
  }
  reset() { if (this.state === 'credits') this.state = 'idle'; }
  update(dt) {
    const g = this.g, p = g.player.pos; this.t += dt;
    if (this.state === 'idle') {
      if (!g.save.fakeDone && p.distanceTo(this.door) < 2.4 && g.player.mode === 'play') { this.state = 'credits'; this.t = 0; g.fakeEnding(true); }
    } else if (this.state === 'credits') {
      if (this.t > 5.2) {
        this.state = 'kick'; this.t = 0; g.fakeEnding(false);
        const q = g.at(g.playerS, -this.side * 6); const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
        g.knock(dx / l * 14, 8, dz / l * 14, 1.0, null); g.sfx('slam', p, { vol: 1 }); g.cam.shake(0.6);
        g.save.fakeDone = true; g.persist();
      }
    }
  }
}

// The real cabin, past the end of the path.
export class Home extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    const e = g.L.marks.end, fx = Math.sin(e.h * Math.PI / 180), fz = -Math.cos(e.h * Math.PI / 180), rx = -fz, rz = fx;
    const P = (f, r) => new THREE.Vector3(e.x + fx * f + rx * r, e.y, e.z + fz * f + rz * r);
    const p = P(10, 0);
    const cab = g.assets.make('winter', 'Cylinder.008', { h: 6.5 }); cab.position.copy(p); cab.rotation.y = Math.atan2(-fx, -fz) + (o.yaw ?? -Math.PI / 2) + Math.PI / 2; this.add(cab);
    const sz = cab.userData.size;
    g.phys.addBox({ x: p.x, y: p.y + 3, z: p.z, hx: sz.x / 2 * 0.85, hy: 3, hz: sz.z / 2 * 0.85, yaw: cab.rotation.y });
    const car = g.assets.make('winter', 'Cylinder_Cylinder.009', { h: 1.6 }); car.position.copy(P(6, 8)); car.rotation.y = 0.4; this.add(car);
    const sm = g.assets.make('winter', 'Plane.002', { h: 1.7 }); sm.position.copy(P(1, -7)); sm.rotation.y = -1.2; this.add(sm);
    this.p = p; this.sz = sz;
    this.trigger = P(1, 0);
  }
  update(dt) {
    const p = this.g.player.pos;
    if (this.state === 'idle' && Math.hypot(p.x - this.trigger.x, p.z - this.trigger.z) < 3.2 && Math.abs(p.y - this.trigger.y) < 2 && this.g.player.mode === 'play') { this.state = 'done'; this.g.finish(); }
  }
}

// Fences along a stretch (decorative + collision), e.g. to stop the meadow being a free-for-all.
export class Fence extends TR.Trap {
  constructor(g, o) {
    super(g, o);
    for (let s = o.s0; s < o.s1; s += 2.0) {
      const a = g.at(s, o.side * (g.width(s) / 2 + 0.4)), b = g.at(s + 2, o.side * (g.width(s + 2) / 2 + 0.4));
      const m = g.assets.make('fence'); const grp = new THREE.Group(); grp.add(m);
      const len = Math.hypot(b.x - a.x, b.z - a.z), sz = m.userData.size;
      grp.scale.set(len / Math.max(sz.x, 0.01), 1, 1);
      grp.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); grp.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      this.add(grp);
      g.phys.addBox({ x: grp.position.x, y: grp.position.y + 0.5, z: grp.position.z, hx: len / 2, hy: 0.5, hz: 0.08, yaw: grp.rotation.y });
    }
  }
}

// Everything, per zone. kind -> class
const K = {
  punch: TR.Puncher, fall: TR.Faller, meteor: TR.Meteor, coco: TR.Coconut, xbow: TR.Crossbow, roots: TR.Roots, bazooka: TR.Bazooka,
  flag: TR.Flag, thief: TR.HatThief, lid: TR.Lid, thorns: TR.Thorns, sign: TR.Sign, logs: TR.LogRoll, watcher: TR.Watcher,
  catapult: TR.Catapult, pads: TR.Pads, fruit: TR.FruitRain, gust: TR.Gust, bounce: TR.Bouncer, spores: TR.Spores,
  clap: TR.Clapper, sniper: TR.Sniper, ice: TR.Ice, block: TR.Blocker, bonk: TR.Bonk,
  logbridge: LogBridge, planks: Planks, hat: Pickup, fakehome: FakeHome, home: Home, fence: Fence,
};

// Trap options used here beyond each trap's own:
//   gap: name of a hole in the layout (sets s0/s1, or s for single-point traps)
//   until: n  works only until you have died n times in this zone
//   after: n  works only once you have died n times in this zone
export function zoneContent(L) {
  const Z = L.zoneStarts;
  const list = [];
  let flagIdx = 0;
  const add = (k, kind, o = {}) => {
    const r = { ...o, kind };
    if (r.gap) {
      const G = L.gaps[r.gap];
      if (['lid', 'pads', 'logbridge', 'planks'].includes(kind)) { r.s0 = G.s0; r.s1 = G.s1; }
      else r.s = (G.s0 + G.s1) / 2 - Z[k] + (o.ds ?? 0);
      if (kind === 'bonk') r.r = (G.s1 - G.s0) / 2 + 1.4;
    }
    for (const key of ['s', 'land', 'toward']) if (r[key] != null) r[key] += Z[k];
    if (!r.gap) for (const key of ['s0', 's1']) if (r[key] != null) r[key] += Z[k];
    if (r.alt && r.alt.toward != null) r.alt = { ...r.alt, toward: r.alt.toward + Z[k] };
    if (r.dest) r.dest = [r.dest[0] + Z[k], r.dest[1], r.dest[2] ?? 0];
    if (r.s == null && r.s0 != null) r.s = (r.s0 + r.s1) / 2;
    if (kind === 'flag') { r.idx = flagIdx++; r.flagKind = o.fk; }
    r.zone = k;
    list.push(r);
  };
  const real = (k, s = 1.5) => add(k, 'flag', { s, side: 0 });

  // 0. Picnic Meadow (eastbound; uphill is left)
  let U = -1;
  add(0, 'flag', { s: 0.5, side: -1.1 });
  add(0, 'hat', { s: -6, side: -12, hat: 'party' });
  add(0, 'sign', { s: 4, text: ['HOME', '→'], arrow: true, side: U, face: -6 });
  add(0, 'sign', { s: 17, text: ['Safe', 'ground'], side: U });
  add(0, 'lid', { gap: 'm1', mode: 'fake' });
  add(0, 'punch', { s: 31 });
  add(0, 'thorns', { s: 37, len: 2 });
  add(0, 'meteor', { s: 42, idle: 1.2 });
  add(0, 'meteor', { s: 47, lead: 4 });
  add(0, 'punch', { s: 53, until: 1 });
  add(0, 'punch', { s: 55, after: 1, windup: 0.12 });
  add(0, 'sign', { s: 57.5, text: ['Jump'], side: U });
  add(0, 'bonk', { gap: 'm2', until: 1 });
  add(0, 'punch', { s: 66, after: 1, power: 11 });
  add(0, 'clap', { s: 69.5, period: 2.4 });

  // 1. Pine Wood, then the first hairpin
  add(1, 'flag', { s: 3, fk: 'run', hops: 2, hopLen: 7, leap: true });
  add(1, 'logs', { s0: 12, s1: 34, n: 3, rate: 2.0 });
  add(1, 'lid', { gap: 'p1', mode: 'bridge', delay: 0.4 });
  add(1, 'xbow', { s: 44 });
  add(1, 'fall', { s: 50 });
  add(1, 'fall', { s: 56.5, dud: true, trigger: -3 });
  add(1, 'meteor', { s: 55, idle: 0.9, zone: 3 });
  add(1, 'punch', { s: 61 });
  add(1, 'clap', { s: 68, period: 2.2 });
  add(1, 'punch', { s: 76 });
  add(1, 'meteor', { s: 83 });

  // 2. The Ledge (westbound; uphill is right)
  U = 1;
  add(2, 'flag', { gap: 'l0', fk: 'bait', side: 0 });
  add(2, 'lid', { gap: 'l0', mode: 'fake' });
  add(2, 'gust', { s: 10, phase: 0.5 });
  add(2, 'gust', { s: 18, phase: 2.4 });
  add(2, 'sign', { s: 22, text: ['Hold on'], side: U });
  add(2, 'sniper', { s: 27 });
  add(2, 'punch', { s: 33 });
  add(2, 'lid', { gap: 'l1', mode: 'bridge', delay: 0.4 });
  add(2, 'punch', { s: 44, after: 1 });
  add(2, 'gust', { s: 49, phase: 1 });
  add(2, 'roots', { s: 54, lateral: -1, h: 6, up: 9 });
  add(2, 'meteor', { s: 60 });
  add(2, 'thorns', { s: 66, len: 2 });
  add(2, 'clap', { s: 72, period: 2.6 });

  // 3. Mushroom Hollow: holes you can only bounce over
  real(3);
  add(3, 'spores', { s: 9, until: 1 });
  add(3, 'bounce', { s: 17.5, toward: 29, fwd: 10, up: 12 });
  add(3, 'meteor', { s: 31, lead: 3, model: 'amanita', size: 2.4, cause: 'Hit by a falling mushroom.' });
  add(3, 'bounce', { s: 37.5, toward: 28, fwd: 6, up: 10, fake: 'once', alt: { toward: 50, fwd: 10, up: 12 } });
  add(3, 'punch', { s: 49.5, after: 1 });
  add(3, 'thorns', { s: 52, len: 1.6 });
  add(3, 'bounce', { s: 54.5, toward: 61, fwd: 5.2, up: 17.5 });
  add(3, 'clap', { s: 63, period: 2.4 });
  add(3, 'sign', { s: 66, text: ['Mushrooms are', 'not food'], side: U });
  add(3, 'meteor', { s: 75 });
  add(3, 'punch', { s: 82 });
  add(3, 'roots', { s: 88, toward: 80, h: 4, up: 11 });

  // 4. Sumpwater: a causeway with swamp on both sides
  add(4, 'flag', { s: 3, fk: 'slap' });
  add(4, 'sign', { s: 8, text: ['Do not feed', 'the lily pads'], side: 1 });
  add(4, 'meteor', { s: 14 });
  add(4, 'pads', { gap: 's1', n: 3 });
  add(4, 'roots', { s: 28, lateral: 1, h: 6, up: 9 });
  add(4, 'meteor', { s: 33, idle: 1.0 });
  add(4, 'pads', { gap: 's2', n: 4, sink: [2], zig: true });
  add(4, 'thief', { s: 50, dest: [65, 0, 0] });
  add(4, 'logbridge', { gap: 's3' });
  add(4, 'xbow', { s: 66, off: 4 });

  // 5. The Orchard, and somebody else's house
  U = -1;
  add(5, 'flag', { s: 3, fk: 'run', hops: 3, hopLen: 7, leap: true });
  add(5, 'fruit', { s0: 9, s1: 30, rate: 0.3 });
  add(5, 'punch', { s: 14, tree: 'appleTree' });
  add(5, 'punch', { s: 22, tree: 'appleTree', after: 1 });
  add(5, 'sign', { s: 31, text: ['HOME', '→'], arrow: true, side: U });
  add(5, 'fakehome', { s: L.marks.fakeHome.s - Z[5] });
  add(5, 'fall', { s: 41, tree: 'appleTree' });
  add(5, 'lid', { gap: 'o1', mode: 'fake', after: 1 });
  add(5, 'punch', { s: 52, tree: 'appleTree' });
  add(5, 'clap', { s: 58, period: 2.2 });
  add(5, 'xbow', { s: 64 });
  add(5, 'meteor', { s: 80 });
  add(5, 'punch', { s: 88 });
  add(5, 'thorns', { s: 94, len: 2 });

  // 6. Crater Lagoon: water below the ledge
  U = 1;
  real(6);
  add(6, 'coco', { s: 8, side: U });
  add(6, 'coco', { s: 18, side: U });
  add(6, 'sign', { s: 26, text: ['Shortcut', '→'], side: U });
  add(6, 'catapult', { s: 33, land: -150, landSide: 0, flight: 5.5 });
  add(6, 'hat', { s: 33, side: 0, hat: 'cowboy' });
  add(6, 'coco', { s: 40, side: U });
  add(6, 'bazooka', { s: 46, side: U });
  add(6, 'lid', { gap: 'g1', mode: 'bridge', delay: 0.4 });
  add(6, 'coco', { s: 58, side: U });
  add(6, 'meteor', { s: 64 });
  add(6, 'thorns', { s: 69, len: 2 });

  // 7. Rustle Glade
  add(7, 'flag', { gap: 'a0', fk: 'bait', side: 0 });
  add(7, 'lid', { gap: 'a0', mode: 'fake' });
  add(7, 'logs', { s0: 7, s1: 21, n: 2, rate: 2.0 });
  add(7, 'punch', { s: 28, after: 1 });
  add(7, 'logs', { s0: 30, s1: 62, n: 1, chase: true, speed: 5.4 });
  add(7, 'fall', { s: 38 });
  add(7, 'xbow', { s: 44 });
  add(7, 'fall', { s: 50.5, dud: true, trigger: -3 });
  add(7, 'meteor', { s: 49, idle: 0.9, zone: 3 });
  add(7, 'clap', { s: 56, period: 2.2 });
  add(7, 'punch', { s: 62 });
  add(7, 'punch', { s: 67, after: 1 });
  add(7, 'clap', { s: 78, period: 2.4 });
  add(7, 'meteor', { s: 86 });
  add(7, 'roots', { s: 93, toward: 85, h: 4, up: 11 });

  // 8. Deadwood: holes
  U = -1;
  add(8, 'flag', { s: 3, fk: 'slap' });
  add(8, 'sign', { s: 9, text: ['Bridge', 'ahead'], side: U });
  add(8, 'logbridge', { gap: 'd1' });
  add(8, 'xbow', { s: 17, off: 6 });
  add(8, 'thorns', { s: 25, len: 2 });
  add(8, 'sniper', { s: 30 });
  add(8, 'sign', { s: 34, text: ['Solid', 'ground'], side: U });
  add(8, 'lid', { gap: 'd2', mode: 'fake' });
  add(8, 'punch', { s: 47 });
  add(8, 'clap', { s: 52, period: 2.4 });
  add(8, 'bonk', { gap: 'd3', until: 1 });
  add(8, 'meteor', { s: 64 });
  add(8, 'punch', { s: 69 });

  // 9. The Watching Wood: the trees move when you don't look. Pausing counts as not looking.
  real(9);
  add(9, 'sign', { s: 6, text: ['Keep an eye', 'on them'], side: U });
  [14, 22, 30, 38, 46, 54, 62].forEach(s => add(9, 'watcher', { s, side: U, speed: 3.6, off: 3.2 }));
  add(9, 'hat', { s: 40, side: 0, hat: 'top' });
  add(9, 'meteor', { s: 50, idle: 1.0 });
  add(9, 'punch', { s: 76 });
  add(9, 'clap', { s: 84, period: 2.4 });
  add(9, 'meteor', { s: 92 });

  // 10. Snowline: ice, and wind off the ledge
  U = 1;
  add(10, 'flag', { s: 3, fk: 'run', hops: 2, hopLen: 7, leap: true });
  add(10, 'ice', { s0: 10, s1: 38 });
  add(10, 'gust', { s: 24, phase: 1.5, force: 16, side: U });
  add(10, 'hat', { s: 30, side: 0, hat: 'knit' });
  add(10, 'punch', { s: 48, after: 1 });
  add(10, 'meteor', { s: 52, model: 'sround', cause: 'Hit by a snowball.' });
  add(10, 'logs', { s0: 55, s1: 70, n: 2, rate: 2.2 });
  add(10, 'sniper', { s: 64 });

  // 11. Home
  add(11, 'meteor', { s: 6, n: 3, model: 'sround', cause: 'Hit by a snowball.' });
  add(11, 'lid', { gap: 'h1', mode: 'fake', after: 1 });
  add(11, 'xbow', { s: 24 });
  add(11, 'punch', { s: 30 });
  add(11, 'punch', { s: 34, after: 1 });
  add(11, 'clap', { s: 40, period: 2.2 });
  add(11, 'thorns', { s: 45, len: 2 });
  add(11, 'sign', { s: 50, text: ['Home', 'Wipe your feet'], side: U });
  add(11, 'meteor', { s: 56, idle: 1.0 });
  add(11, 'home', { s: 60 });
  return list;
}

export function instantiate(g, list) {
  const traps = [];
  for (const o of list) {
    const C = K[o.kind]; if (!C) { console.warn('no trap', o.kind); continue; }
    const oo = { ...o };
    if (o.kind === 'flag') oo.kind = o.flagKind || 'real';
    try { const t = new C(g, oo); t.zone = o.zone; t.kind0 = o.kind; t.o0 = t.o; traps.push(t); }
    catch (e) { console.error('trap failed', o, e); }
  }
  return traps;
}
